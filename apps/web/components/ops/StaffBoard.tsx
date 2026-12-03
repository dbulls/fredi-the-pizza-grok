"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  DRIVER_NAMES,
  type AvailableDriver,
  type DriverName,
  type EventLogEntry,
  type Order,
  type OpsOrderEvent,
} from "@/lib/types";
import type { ScheduleView } from "@/lib/schedule";
import { OrderCard } from "./OrderCard";
import {
  canReassign,
  canRetry,
  driverClockLine,
  guidance,
  nextDeliveryAction,
  visibleHold,
  type DeliveryAction,
  type StatusHold,
} from "./format";
import styles from "./ops.module.css";

const HIGHLIGHT_MS = 25000;

const DELIVERY_BUTTONS: { action: DeliveryAction; label: string; readyStatus: string }[] = [
  { action: "accept", label: "Accept", readyStatus: "Assigned" },
  { action: "picked_up", label: "Picked up", readyStatus: "Accepted" },
  { action: "delivered", label: "Delivered", readyStatus: "Picked up" },
];

export function StaffBoard({
  orders,
  drivers,
  events,
  schedule,
  selectedDriver,
  busyKey,
  holds,
  changedAt,
  onSelect,
  onEvent,
  onRetry,
}: {
  orders: Order[];
  drivers: AvailableDriver[];
  events: EventLogEntry[];
  schedule: ScheduleView | null;
  selectedDriver: DriverName;
  busyKey: string | null;
  holds: Record<string, StatusHold>;
  changedAt: Record<string, number>;
  onSelect: (driver: DriverName) => void;
  onEvent: (order: Order, event: OpsOrderEvent) => void;
  onRetry: (order: Order) => void;
}) {
  const driver = drivers.find((candidate) => candidate.id === selectedDriver) ?? null;
  const open = openOrders(orders);
  const assigned = open.filter((order) => order.driverId === selectedDriver);
  const running = open.filter((order) => order.driverId === null);

  return (
    <>
      <section className={styles.boardSection} aria-labelledby="ops-driver">
        <h2 id="ops-driver" className={styles.sectionTitle}>
          Driver
        </h2>
        <div className={styles.switch} role="group" aria-label="Driver">
          {DRIVER_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              className={`${styles.switchButton} ${name === selectedDriver ? styles.switchOn : ""}`}
              aria-pressed={name === selectedDriver}
              onClick={() => onSelect(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <p className={styles.clockLine}>
          {driver
            ? driverClockLine(driver.name, driver.available, schedule)
            : `${selectedDriver} is missing from the latest snapshot.`}
        </p>
      </section>
      <section className={styles.boardSection} aria-labelledby="ops-assigned">
        <h2 id="ops-assigned" className={styles.sectionTitle}>
          {`${selectedDriver}'s orders`}
        </h2>
        <OrderGrid
          orders={assigned}
          emptyLabel={`No open orders for ${selectedDriver}.`}
          events={events}
          holds={holds}
          changedAt={changedAt}
          selectedDriver={selectedDriver}
          busyKey={busyKey}
          onEvent={onEvent}
          onRetry={onRetry}
        />
      </section>
      <section className={styles.boardSection} aria-labelledby="ops-running">
        <h2 id="ops-running" className={styles.sectionTitle}>
          Running orders
        </h2>
        <p className={styles.meta}>Orders with no driver yet.</p>
        <OrderGrid
          orders={running}
          emptyLabel="No running orders."
          events={events}
          holds={holds}
          changedAt={changedAt}
          selectedDriver={selectedDriver}
          busyKey={busyKey}
          onEvent={onEvent}
          onRetry={onRetry}
        />
      </section>
    </>
  );
}

function OrderGrid({
  orders,
  emptyLabel,
  events,
  holds,
  changedAt,
  selectedDriver,
  busyKey,
  onEvent,
  onRetry,
}: {
  orders: Order[];
  emptyLabel: string;
  events: EventLogEntry[];
  holds: Record<string, StatusHold>;
  changedAt: Record<string, number>;
  selectedDriver: DriverName;
  busyKey: string | null;
  onEvent: (order: Order, event: OpsOrderEvent) => void;
  onRetry: (order: Order) => void;
}) {
  const reduceMotion = useReducedMotion();
  if (orders.length === 0) return <p className={styles.emptyState}>{emptyLabel}</p>;
  return (
    <div className={styles.orderGrid}>
      {orders.map((order, index) => {
        const at = changedAt[order.id];
        const changed = at !== undefined && Date.now() - at < HIGHLIGHT_MS;
        const mine = order.driverId === selectedDriver;
        return (
          <motion.div
            key={order.id}
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.06, ease: [0.22, 1.15, 0.36, 1] }}
          >
            <OrderCard
              order={order}
              guidance={guidance(order, mine ? "driver" : "company")}
              changed={changed}
              note={visibleHold(order, events, holds[order.id])}
              className={mine ? styles.cardMine : undefined}
            >
              <OrderActions
                order={order}
                mine={mine}
                busyKey={busyKey}
                onEvent={onEvent}
                onRetry={onRetry}
              />
            </OrderCard>
          </motion.div>
        );
      })}
    </div>
  );
}

function OrderActions({
  order,
  mine,
  busyKey,
  onEvent,
  onRetry,
}: {
  order: Order;
  mine: boolean;
  busyKey: string | null;
  onEvent: (order: Order, event: OpsOrderEvent) => void;
  onRetry: (order: Order) => void;
}) {
  const next = mine ? nextDeliveryAction(order) : null;
  const retry = canRetry(order);
  const reassign = canReassign(order);
  if (!next && !retry && !reassign) return null;
  const busy = orderBusy(busyKey, order.id);
  return (
    <div className={styles.actions}>
      {next
        ? DELIVERY_BUTTONS.map((button) => (
            <button
              key={button.action}
              type="button"
              className={next === button.action ? `${styles.button} ${styles.primary}` : styles.button}
              disabled={busy || next !== button.action}
              title={
                next === button.action
                  ? `Send ${button.label.toLowerCase()}`
                  : `Enabled when the snapshot status is ${button.readyStatus}`
              }
              onClick={() => onEvent(order, { action: button.action })}
            >
              {button.label}
            </button>
          ))
        : null}
      {retry ? (
        <button type="button" className={styles.button} disabled={busy} onClick={() => onRetry(order)}>
          Retry
        </button>
      ) : null}
      {reassign ? (
        <button
          type="button"
          className={styles.button}
          disabled={busy}
          onClick={() => onEvent(order, { action: "reassign" })}
        >
          Ask Fredi to reassign
        </button>
      ) : null}
    </div>
  );
}

function openOrders(orders: Order[]): Order[] {
  return orders
    .filter((order) => order.status !== "delivered")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function orderBusy(busyKey: string | null, orderId: string): boolean {
  if (!busyKey) return false;
  return busyKey === `retry:${orderId}` || busyKey.startsWith(`event:${orderId}:`);
}
