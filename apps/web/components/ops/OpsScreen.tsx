"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DriverAvailabilityRequest, DriverName, OpsOrderEvent, Order, ShopSnapshot } from "@/lib/types";
import { fetchSnapshot, postDriverAvailability, postOrderEvent, postRetry } from "./api";
import { CompanyPanel } from "./CompanyPanel";
import { DriverPanel } from "./DriverPanel";
import { EventLog } from "./EventLog";
import { formatWhen, statusLabel, type StatusHold } from "./format";
import styles from "./ops.module.css";

const POLL_MS = 2000;

type Mode = "company" | "driver";

export function OpsScreen() {
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("company");
  const [selectedDriver, setSelectedDriver] = useState<DriverName>("Dez");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [holds, setHolds] = useState<Record<string, StatusHold>>({});
  const requestRef = useRef(0);
  const ignoreRef = useRef(false);

  const refresh = useCallback(async () => {
    const requestId = ++requestRef.current;
    try {
      const data = await fetchSnapshot();
      if (ignoreRef.current || requestId !== requestRef.current) return;
      setSnapshot(data);
      setLoadedAt(new Date().toISOString());
      setLoadError(null);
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

  async function sendAvailability(driverId: DriverName, available: boolean) {
    const key = `driver:${driverId}`;
    const body: DriverAvailabilityRequest = { driverId, available };
    setBusyKey(key);
    setActionError(null);
    try {
      await postDriverAvailability(body);
      if (ignoreRef.current) return;
      await refresh();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not update availability.");
    } finally {
      setBusyKey((current) => (current === key ? null : current));
    }
  }

  return (
    <main className={styles.page} aria-busy={snapshot === null}>
      <h1>Ops</h1>
      <p>Company and driver views. No sign-in.</p>
      <p>
        <Link href="/">Customer page</Link>
      </p>
      <div className={styles.switch} role="group" aria-label="Ops view">
        <button
          type="button"
          className={`${styles.switchButton} ${mode === "company" ? styles.switchOn : ""}`}
          aria-pressed={mode === "company"}
          onClick={() => setMode("company")}
        >
          Company
        </button>
        <button
          type="button"
          className={`${styles.switchButton} ${mode === "driver" ? styles.switchOn : ""}`}
          aria-pressed={mode === "driver"}
          onClick={() => setMode("driver")}
        >
          Driver
        </button>
      </div>
      {loadedAt ? <p className={styles.meta}>Last snapshot {formatWhen(loadedAt)}</p> : null}
      {actionError ? (
        <p className={styles.error} role="alert">
          {actionError}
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
              busyKey={busyKey}
              holds={holds}
              onEvent={(order, event) => void sendEvent(order, event)}
              onRetry={(order) => void sendRetry(order)}
              onAvailability={(driverId, available) => void sendAvailability(driverId, available)}
            />
          ) : (
            <DriverPanel
              orders={snapshot.orders}
              drivers={snapshot.drivers}
              events={snapshot.events}
              selectedDriver={selectedDriver}
              busyKey={busyKey}
              holds={holds}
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
