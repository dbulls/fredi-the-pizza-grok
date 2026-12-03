"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DayShift, ScheduleView } from "@/lib/schedule";
import type { DriverName, OpsOrderEvent, Order, ShopSnapshot } from "@/lib/types";
import { OpsAuthError, fetchSchedule, fetchSnapshot, postOrderEvent, postRetry, postSchedule } from "./api";
import { statusLabel, type StatusHold } from "./format";

const POLL_MS = 2000;
const HIGHLIGHT_MS = 25000;

export function useShopBoard(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [schedule, setSchedule] = useState<ScheduleView | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<DriverName>("Dez");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [holds, setHolds] = useState<Record<string, StatusHold>>({});
  const [changedAt, setChangedAt] = useState<Record<string, number>>({});
  const requestRef = useRef(0);
  const ignoreRef = useRef(false);
  const seenRef = useRef<Map<string, string> | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestRef.current;
    try {
      const [data, weekResult] = await Promise.all([
        fetchSnapshot(),
        fetchSchedule().then(
          (week) => ({ ok: true as const, week }),
          (error: unknown) => ({ ok: false as const, error }),
        ),
      ]);
      if (ignoreRef.current || requestId !== requestRef.current) return;
      noteChanges(data.orders, seenRef, setChangedAt);
      setSnapshot(data);
      setLoadedAt(new Date().toISOString());
      setLoadError(null);
      if (weekResult.ok) {
        setSchedule(weekResult.week);
        setScheduleError(null);
      } else if (weekResult.error instanceof OpsAuthError) {
        setUnauthorized(true);
        setSnapshot(null);
        setSchedule(null);
        return;
      } else {
        setScheduleError(
          weekResult.error instanceof Error ? weekResult.error.message : "Could not load weekly hours.",
        );
      }
    } catch (error) {
      if (ignoreRef.current || requestId !== requestRef.current) return;
      if (error instanceof OpsAuthError) {
        setUnauthorized(true);
        setSnapshot(null);
        setSchedule(null);
        return;
      }
      setLoadError(error instanceof Error ? error.message : "Could not load the shop.");
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setSnapshot(null);
      setSchedule(null);
      setLoadedAt(null);
      return;
    }
    ignoreRef.current = false;
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, POLL_MS);
    return () => {
      ignoreRef.current = true;
      window.clearInterval(timer);
    };
  }, [enabled, refresh]);

  async function sendEvent(order: Order, event: OpsOrderEvent) {
    const key = `event:${order.id}:${event.action}`;
    setBusyKey(key);
    setActionError(null);
    try {
      const updated = await postOrderEvent(order.id, event);
      if (ignoreRef.current) return;
      if (updated) {
        // Apply the response immediately so Accept / Picked up / Delivered
        // advance the board on one click without waiting on poll/Fredi.
        setSnapshot((current) =>
          current
            ? {
                ...current,
                orders: current.orders.map((row) => (row.id === updated.id ? updated : row)),
              }
            : current,
        );
        setHolds((current) => {
          if (!(order.id in current)) return current;
          const next = { ...current };
          delete next[order.id];
          return next;
        });
      } else if (event.action === "reassign") {
        setHolds((current) => ({
          ...current,
          [order.id]: {
            status: order.status,
            driverId: order.driverId,
            callbackIds: callbackIds(snapshot, order.id),
            text: holdForEvent(order, event),
          },
        }));
      }
      await refresh();
    } catch (error) {
      if (error instanceof OpsAuthError) {
        setUnauthorized(true);
        setSnapshot(null);
        return;
      }
      setActionError(error instanceof Error ? error.message : "Could not send that.");
    } finally {
      setBusyKey((current) => (current === key ? null : current));
    }
  }

  async function sendRetry(order: Order) {
    const key = `retry:${order.id}`;
    setBusyKey(key);
    setActionError(null);
    try {
      await postRetry(order.id);
      if (ignoreRef.current) return;
      setHolds((current) => ({
        ...current,
        [order.id]: {
          status: order.status,
          driverId: order.driverId,
          callbackIds: callbackIds(snapshot, order.id),
          text: `Retry was sent. Status remains ${statusLabel(order.status)} until Fredi answers.`,
        },
      }));
      await refresh();
    } catch (error) {
      if (error instanceof OpsAuthError) {
        setUnauthorized(true);
        setSnapshot(null);
        return;
      }
      setActionError(error instanceof Error ? error.message : "Could not retry that order.");
    } finally {
      setBusyKey((current) => (current === key ? null : current));
    }
  }

  async function sendSchedule(driverId: DriverName, shifts: DayShift[]): Promise<boolean> {
    const key = `schedule:${driverId}`;
    setBusyKey(key);
    setActionError(null);
    try {
      await postSchedule(driverId, shifts);
      if (!ignoreRef.current) await refresh();
      return true;
    } catch (error) {
      if (error instanceof OpsAuthError) {
        setUnauthorized(true);
        setSnapshot(null);
        return false;
      }
      setActionError(error instanceof Error ? error.message : "Could not save those hours.");
      return false;
    } finally {
      setBusyKey((current) => (current === key ? null : current));
    }
  }

  return {
    snapshot,
    schedule,
    loadedAt,
    loadError,
    scheduleError,
    actionError,
    unauthorized,
    selectedDriver,
    setSelectedDriver,
    busyKey,
    holds,
    changedAt,
    sendEvent,
    sendRetry,
    sendSchedule,
  };
}

function noteChanges(
  orders: Order[],
  seenRef: { current: Map<string, string> | null },
  setChangedAt: (value: Record<string, number> | ((current: Record<string, number>) => Record<string, number>)) => void,
) {
  const next = new Map(orders.map((order) => [order.id, `${order.status}|${order.driverId ?? ""}`]));
  const prev = seenRef.current;
  seenRef.current = next;
  if (!prev) return;
  const now = Date.now();
  setChangedAt((current) => {
    let changed = false;
    const updated: Record<string, number> = {};
    for (const [id, at] of Object.entries(current)) {
      if (now - at < HIGHLIGHT_MS) updated[id] = at;
      else changed = true;
    }
    for (const [id, signature] of next) {
      const before = prev.get(id);
      if (before !== undefined && before !== signature) {
        updated[id] = now;
        changed = true;
      }
    }
    return changed ? updated : current;
  });
}

function callbackIds(snapshot: ShopSnapshot | null, orderId: string): string[] {
  if (!snapshot) return [];
  return snapshot.events
    .filter((event) => event.kind === "callback" && event.orderId === orderId)
    .map((event) => event.id);
}

function holdForEvent(order: Order, event: OpsOrderEvent): string {
  if (event.action === "reassign") {
    const driver = order.driverId ?? "No driver";
    return `Asked Fredi to reassign. Driver remains ${driver} until Fredi answers.`;
  }
  const label =
    event.action === "accept" ? "Accept" : event.action === "picked_up" ? "Picked up" : "Delivered";
  return `${label} was sent. Status remains ${statusLabel(order.status)} until Fredi answers.`;
}
