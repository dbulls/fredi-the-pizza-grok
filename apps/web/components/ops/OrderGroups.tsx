"use client";

import { useState, type ReactNode } from "react";
import type { EventLogEntry, Order } from "@/lib/types";
import { OrderCard } from "./OrderCard";
import {
  STATUS_GROUP_ORDER,
  groupTitle,
  guidance,
  ordersForStatus,
  visibleHold,
  type StatusHold,
} from "./format";
import styles from "./ops.module.css";

const HIGHLIGHT_MS = 25000;

export function OrderGroups({
  orders,
  events,
  holds,
  changedAt,
  view,
  emptyLabel,
  actions,
}: {
  orders: Order[];
  events: EventLogEntry[];
  holds: Record<string, StatusHold>;
  changedAt: Record<string, number>;
  view: "company" | "driver";
  emptyLabel: string;
  actions: (order: Order) => ReactNode;
}) {
  const [showDelivered, setShowDelivered] = useState(false);
  const delivered = ordersForStatus(orders, "delivered");
  const openGroups = STATUS_GROUP_ORDER.filter((status) => status !== "delivered")
    .map((status) => ({ status, rows: ordersForStatus(orders, status) }))
    .filter((group) => group.rows.length > 0);
  const visibleDelivered = showDelivered ? delivered : [];

  return (
    <div>
      {delivered.length > 0 ? (
        <button
          type="button"
          className={styles.button}
          aria-pressed={showDelivered}
          onClick={() => setShowDelivered((current) => !current)}
        >
          {showDelivered ? "Hide delivered" : `Show delivered (${delivered.length})`}
        </button>
      ) : null}
      {openGroups.length === 0 && visibleDelivered.length === 0 ? (
        <p>{delivered.length > 0 ? "Delivered orders are hidden." : emptyLabel}</p>
      ) : null}
      {openGroups.map((group) => (
        <section key={group.status} aria-labelledby={`group-${view}-${group.status}`}>
          <h3 id={`group-${view}-${group.status}`} className={styles.groupTitle}>
            {groupTitle(group.status)} ({group.rows.length})
          </h3>
          {group.rows.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              events={events}
              holds={holds}
              changedAt={changedAt}
              view={view}
              actions={actions}
            />
          ))}
        </section>
      ))}
      {visibleDelivered.length > 0 ? (
        <section aria-labelledby={`group-${view}-delivered`}>
          <h3 id={`group-${view}-delivered`} className={styles.groupTitle}>
            {groupTitle("delivered")} ({visibleDelivered.length})
          </h3>
          {visibleDelivered.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              events={events}
              holds={holds}
              changedAt={changedAt}
              view={view}
              actions={actions}
            />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function OrderRow({
  order,
  events,
  holds,
  changedAt,
  view,
  actions,
}: {
  order: Order;
  events: EventLogEntry[];
  holds: Record<string, StatusHold>;
  changedAt: Record<string, number>;
  view: "company" | "driver";
  actions: (order: Order) => ReactNode;
}) {
  const at = changedAt[order.id];
  const changed = at !== undefined && Date.now() - at < HIGHLIGHT_MS;
  return (
    <OrderCard
      order={order}
      guidance={guidance(order, view)}
      changed={changed}
      note={visibleHold(order, events, holds[order.id])}
    >
      {actions(order)}
    </OrderCard>
  );
}
