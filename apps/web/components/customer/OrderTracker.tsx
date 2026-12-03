"use client";

import { useEffect, useId, useState } from "react";
import type { Order } from "@/lib/types";
import { DeliveryMap } from "./DeliveryMap";
import {
  formatDollars,
  itemSummary,
  orderTotal,
  progressCaption,
  statusErrorDetail,
  timelineSteps,
} from "./model";
import styles from "./customer.module.css";

/** Fallback shop pin if the API omits store coords. */
const FALLBACK_STORE = {
  address: "1225 Geddes Ave, Ann Arbor, MI 48109",
  lat: 42.2780232,
  lng: -83.7339545,
};

const COLLAPSE_STORAGE_KEY = "fredi-tracker-collapsed";

export type TrackingFields = {
  cookEtaMinutes?: number;
  travelEtaMinutes?: number | null;
  etaLabel?: string;
  store?: { address: string; lat: number; lng: number };
  customerLocation?: { lat: number; lng: number } | null;
  driverLocation?: { lat: number; lng: number } | null;
};

type OrderTrackerProps = {
  order: Order & TrackingFields;
  fallbackDetail: string | null;
};

export function OrderTracker({ order, fallbackDetail }: OrderTrackerProps) {
  const detail = statusErrorDetail(order, [], fallbackDetail);
  const steps = timelineSteps(order, detail);
  const currentIndex = steps.findIndex((step) => step.state === "current");
  const current = currentIndex < 0 ? 0 : currentIndex + 1;
  const percent = steps.length === 0 ? 0 : (current / steps.length) * 100;
  const caption = progressCaption(order);
  const failed = order.status === "dispatch_failed";
  const fulfillment = order.fulfillment === "pickup" ? "pickup" : "delivery";
  const store = order.store ?? FALLBACK_STORE;
  const customer =
    order.customerLocation ??
    (typeof order.customerLat === "number" && typeof order.customerLng === "number"
      ? { lat: order.customerLat, lng: order.customerLng }
      : null);
  const showMap = order.status !== "dispatch_failed";
  const panelId = useId();
  const [open, setOpen] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(COLLAPSE_STORAGE_KEY);
      if (raw === "1") setOpen(false);
      if (raw === "0") setOpen(true);
    } catch {
      // Default open.
    }
  }, []);

  // Newly placed / newly loaded order should open the tracker once.
  useEffect(() => {
    setOpen(true);
    try {
      localStorage.setItem(COLLAPSE_STORAGE_KEY, "0");
    } catch {
      // Ignore.
    }
  }, [order.id]);

  function toggle() {
    setOpen((currentOpen) => {
      const next = !currentOpen;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? "0" : "1");
      } catch {
        // Ignore.
      }
      return next;
    });
  }

  return (
    <section
      className={styles.trackerPanel}
      aria-live="polite"
      data-order-id={order.id}
      data-order-number={order.orderNumber}
      data-status={order.status}
      data-map={showMap ? "1" : "0"}
      data-collapsed={open ? "0" : "1"}
    >
      <div className={styles.trackerHead}>
        <div>
          <h2 className={styles.heading}>Your order</h2>
          <p className={`${styles.muted} ${styles.orderId}`}>
            Order <strong>{order.orderNumber || order.id}</strong>
            {" · "}
            {fulfillment === "pickup" ? "Pickup" : "Delivery"}
          </p>
        </div>
        <div className={styles.trackerHeadActions}>
          <p className={styles.etaBadge}>{order.etaLabel ?? caption}</p>
          <button
            type="button"
            className={styles.button}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={toggle}
          >
            {open ? "Collapse" : "Expand"}
          </button>
        </div>
      </div>

      <div className={styles.trackerSplit}>
        {!open ? (
          <p className={styles.muted}>
            {caption}
            {typeof order.cookEtaMinutes === "number" && order.cookEtaMinutes > 0
              ? ` · Cook ETA ~${order.cookEtaMinutes} min`
              : ""}
          </p>
        ) : (
          <div id={panelId} className={styles.trackerBody}>
          <p>{itemSummary(order)}</p>
          <p>{fulfillment === "pickup" ? "Pickup at the shop" : order.address}</p>
          {order.notes ? <p>Notes: {order.notes}</p> : null}
          <p className={styles.total}>{formatDollars(orderTotal(order))}</p>
          <p className={styles.statusLine}>{caption}</p>
          {typeof order.cookEtaMinutes === "number" &&
          order.cookEtaMinutes > 0 &&
          order.status !== "picked_up" &&
          order.status !== "delivered" ? (
            <p className={styles.muted}>Cook ETA about {order.cookEtaMinutes} minutes (queue-aware).</p>
          ) : null}
          {fulfillment === "delivery" &&
          typeof order.travelEtaMinutes === "number" &&
          order.status === "picked_up" ? (
            <p className={styles.muted}>
              {order.travelEtaMinutes <= 0
                ? "Driver is at your address."
                : `Travel ETA about ${order.travelEtaMinutes} minutes.`}
            </p>
          ) : null}
          {failed && detail ? (
            <p className={styles.failed} role="alert">
              {detail}
            </p>
          ) : null}
          {order.driverId ? <p>Driver: {order.driverId}</p> : null}
          <div className={styles.trackerProgress}>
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
          </div>
        </div>
        )}
        {showMap ? (
          <div className={styles.trackerMap}>
            <DeliveryMap
              compact
              title={fulfillment === "pickup" ? "Shop" : "Map"}
              store={{ lat: store.lat, lng: store.lng }}
              customer={fulfillment === "delivery" ? customer : null}
              driver={order.driverLocation ?? null}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
