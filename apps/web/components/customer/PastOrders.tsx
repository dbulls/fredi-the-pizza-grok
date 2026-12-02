"use client";

import type { EventLogEntry, Order } from "@/lib/types";
import {
  formatDollars,
  formatWhen,
  itemSummary,
  orderTotal,
  statusErrorDetail,
  statusLabel,
} from "./model";
import styles from "./customer.module.css";

type PastOrdersProps = {
  orders: Order[];
  events: EventLogEntry[];
  fallbackDetails: Record<string, string>;
  ready: boolean;
};

export function PastOrders({ orders, events, fallbackDetails, ready }: PastOrdersProps) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Past orders</h2>
      {!ready ? (
        <p>Loading orders.</p>
      ) : orders.length === 0 ? (
        <p>No past orders.</p>
      ) : (
        <div>
          {orders.map((order) => {
            const detail = statusErrorDetail(
              order,
              events,
              fallbackDetails[order.id] ?? null,
            );
            return (
              <article
                key={order.id}
                className={styles.card}
                data-order-id={order.id}
                data-status={order.status}
              >
                <h3 className={styles.cardTitle}>{order.customer}</h3>
                <p className={styles.orderId}>{order.id}</p>
                <p>{itemSummary(order)}</p>
                <p>{order.address}</p>
                {order.notes ? <p>Notes: {order.notes}</p> : null}
                <p className={styles.muted}>{formatWhen(order.createdAt)}</p>
                <p className={styles.total}>{formatDollars(orderTotal(order))}</p>
                {order.status === "dispatch_failed" ? (
                  <p className={styles.failed}>
                    dispatch_failed{detail ? `: ${detail}` : ""}
                  </p>
                ) : (
                  <p>Status: {statusLabel(order.status)}</p>
                )}
                {order.driverId ? <p>Driver: {order.driverId}</p> : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
