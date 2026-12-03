"use client";

import type { EventLogEntry, Order } from "@/lib/types";
import {
  formatDollars,
  itemSummary,
  orderTotal,
  progressCaption,
  statusErrorDetail,
  timelineSteps,
} from "./model";
import styles from "./customer.module.css";

type OrderTimelineProps = {
  order: Order;
  events: EventLogEntry[];
  fallbackDetail: string | null;
};

export function OrderTimeline({ order, events, fallbackDetail }: OrderTimelineProps) {
  const detail = statusErrorDetail(order, events, fallbackDetail);
  const steps = timelineSteps(order, detail);
  const currentIndex = steps.findIndex((step) => step.state === "current");
  const current = currentIndex < 0 ? 0 : currentIndex + 1;
  const percent = steps.length === 0 ? 0 : (current / steps.length) * 100;
  const caption = progressCaption(order);
  const failed = order.status === "dispatch_failed";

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
      <p className={styles.statusLine}>{caption}</p>
      {failed && detail ? (
        <p className={styles.failed} role="alert">
          {detail}
        </p>
      ) : null}
      {order.driverId ? <p>Driver: {order.driverId}</p> : null}
      <div
        className={styles.track}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={current}
        aria-valuetext={`${caption} Step ${current} of ${steps.length}.`}
      >
        <div
          className={failed ? `${styles.fill} ${styles.fillFailed}` : styles.fill}
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </div>
      <ol className={styles.trackerSteps} aria-hidden="true">
        {steps.map((step) => {
          const className = [
            styles.trackerStep,
            step.state === "done" ? styles.trackerDone : "",
            step.state === "current" ? styles.trackerCurrent : "",
            step.state === "upcoming" ? styles.trackerUpcoming : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <li key={step.key} className={className}>
              {step.label}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
