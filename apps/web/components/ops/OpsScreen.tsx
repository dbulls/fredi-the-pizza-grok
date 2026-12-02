"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DayShift, ScheduleView } from "@/lib/schedule";
import type { DriverName, OpsOrderEvent, Order, ShopSnapshot } from "@/lib/types";
import { fetchSchedule, fetchSnapshot, postOrderEvent, postRetry, postSchedule } from "./api";
import { CompanyPanel } from "./CompanyPanel";
import { DriverPanel } from "./DriverPanel";
import { EventLog } from "./EventLog";
import { deliveryStepCount, formatWhen, needsPerson, retryCount, statusLabel, type StatusHold } from "./format";
import styles from "./ops.module.css";

const POLL_MS = 2000;
const HIGHLIGHT_MS = 25000;

type Mode = "company" | "driver";

export function OpsScreen() {
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [schedule, setSchedule] = useState<ScheduleView | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("driver");
  const [selectedDriver, setSelectedDriver] = useState<DriverName>("Dez");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [holds, setHolds] = useState<Record<string, StatusHold>>({});
  const [changedAt, setChangedAt] = useState<Record<string, number>>({});
  const requestRef = useRef(0);
  const ignoreRef = useRef(false);
  const seenRef = useRef<Map<string, string> | null>(null);

  const refresh = useCallback(async () => {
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
      } else {
        setScheduleError(
          weekResult.error instanceof Error ? weekResult.error.message : "Could not load weekly hours.",
        );
      }
    } catch (error) {
      if (ignoreRef.current || requestId !== requestRef.current) return;
      setLoadError(error instanceof Error ? error.message : "Could not load the shop.");
    }
  }, []);

  useEffect(() => {
    ignoreRef.current = false;
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, POLL_MS);
    return () => {
      ignoreRef.current = true;
      window.clearInterval(timer);
    };
  }, [refresh]);

  async function sendEvent(order: Order, event: OpsOrderEvent) {
    const key = `event:${order.id}:${event.action}`;
    setBusyKey(key);
    setActionError(null);
    try {
      await postOrderEvent(order.id, event);
      if (ignoreRef.current) return;
      setHolds((current) => ({
        ...current,
        [order.id]: {
          status: order.status,
          driverId: order.driverId,
          callbackIds: callbackIds(snapshot, order.id),
          text: holdForEvent(order, event),
        },
      }));
      await refresh();
    } catch (error) {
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
      setActionError(error instanceof Error ? error.message : "Could not save those hours.");
      return false;
    } finally {
      setBusyKey((current) => (current === key ? null : current));
    }
  }

  const orders = snapshot?.orders ?? [];
  const people = orders.filter(needsPerson).length;
  const companyNeeds = retryCount(orders);
  const driverNeeds = deliveryStepCount(orders);

  return (
    <main className={styles.page} aria-busy={snapshot === null}>
      <h1>Ops</h1>
      <p>
        No sign-in. Drivers work the orders Fredi assigned to them. Company sets weekly hours and
        retries a wake Fredi did not finish.
      </p>
      <p>
        <Link href="/">Customer page</Link>
      </p>
      <div className={styles.switch} role="group" aria-label="Ops view">
        <button
          type="button"
          className={`${styles.switchButton} ${mode === "driver" ? styles.switchOn : ""}`}
          aria-pressed={mode === "driver"}
          onClick={() => setMode("driver")}
        >
          Driver · {driverNeeds}
        </button>
        <button
          type="button"
          className={`${styles.switchButton} ${mode === "company" ? styles.switchOn : ""}`}
          aria-pressed={mode === "company"}
          onClick={() => setMode("company")}
        >
          Company · {companyNeeds}
        </button>
      </div>
      {snapshot ? (
        <p aria-live="polite">
          {people === 1 ? "1 order needs a person." : `${people} orders need a person.`}
        </p>
      ) : null}
      {loadedAt ? <p className={styles.meta}>Last snapshot {formatWhen(loadedAt)}</p> : null}
      {actionError ? (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      ) : null}
      {scheduleError ? (
        <p className={styles.error} role="alert">
          {scheduleError}
        </p>
      ) : null}
      {loadError ? (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      ) : null}
      {snapshot ? (
        <>
          {mode === "company" ? (
            <CompanyPanel
              orders={snapshot.orders}
              drivers={snapshot.drivers}
              events={snapshot.events}
              schedule={schedule}
              busyKey={busyKey}
              holds={holds}
              changedAt={changedAt}
              onEvent={(order, event) => void sendEvent(order, event)}
              onRetry={(order) => void sendRetry(order)}
              onSaveSchedule={sendSchedule}
            />
          ) : (
            <DriverPanel
              orders={snapshot.orders}
              drivers={snapshot.drivers}
              events={snapshot.events}
              schedule={schedule}
              selectedDriver={selectedDriver}
              busyKey={busyKey}
              holds={holds}
              changedAt={changedAt}
              onSelect={setSelectedDriver}
              onEvent={(order, event) => void sendEvent(order, event)}
            />
          )}
          <EventLog events={snapshot.events} />
        </>
      ) : loadError ? null : (
        <p>Loading the shop...</p>
      )}
    </main>
  );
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
    const driver = order.driverId ?? "Unassigned";
    return `Asked Fredi to reassign. Driver remains ${driver} until Fredi answers.`;
  }
  const label =
    event.action === "accept" ? "Accept" : event.action === "picked_up" ? "Picked up" : "Delivered";
  return `${label} was sent. Status remains ${statusLabel(order.status)} until Fredi answers.`;
}
