"use client";

import type { EventLogEntry, Order } from "@/lib/types";
import { formatDollars, itemSummary, orderTotal, statusErrorDetail, statusLabel, timelineSteps } from "./model";
import styles from "./customer.module.css";

type OrderTimelineProps = {
  order: Order;
  events: EventLogEntry[];
  fallbackDetail: string | null;
};

export function OrderTimeline({ order, events, fallbackDetail }: OrderTimelineProps) {
  const detail = statusErrorDetail(order, events, fallbackDetail);
  const steps = timelineSteps(order, detail);

  return (
    <section
      className={styles.section}
      aria-live="polite"
      data-order-id={order.id}
      data-status={order.status}
    >
      <h2 className={styles.heading}>Order status</h2>
      <p className={`${styles.muted} ${styles.orderId}`}>Order {order.id}</p>
      <p>{itemSummary(order)}</p>
      <p>{order.address}</p>
      {order.notes ? <p>Notes: {order.notes}</p> : null}
      <p className={styles.total}>{formatDollars(orderTotal(order))}</p>
      {order.status === "dispatch_failed" ? (
        <p className={styles.failed} role="alert">
          dispatch_failed{detail ? `: ${detail}` : ""}
        </p>
      ) : (
        <p>Status: {statusLabel(order.status)}</p>
      )}
      {order.driverId ? <p>Driver: {order.driverId}</p> : null}
      <ol className={styles.timeline}>
        {steps.map((step) => {
          const className = [
            styles.step,
            step.state === "done" ? styles.done : "",
            step.state === "current" ? styles.current : "",
            step.state === "upcoming" ? styles.upcoming : "",
            step.key === "dispatch_failed" ? styles.failed : "",
          ]
            .filter(Boolean)
            .join(" ");
          const mark =
            step.state === "current" ? "current" : step.state === "done" ? "done" : "upcoming";
          return (
            <li key={step.key} className={className}>
              {step.key === "dispatch_failed" ? "dispatch_failed" : step.label} ({mark})
              {step.detail ? <span className={styles.failed}> {step.detail}</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
