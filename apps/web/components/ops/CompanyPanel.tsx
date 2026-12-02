import type { AvailableDriver, DriverName, EventLogEntry, Order, OpsOrderEvent } from "@/lib/types";
import { OrderCard } from "./OrderCard";
import {
  activeOrderLabel,
  canReassign,
  canRetry,
  rosterDrivers,
  sortOrders,
  visibleHold,
  type StatusHold,
} from "./format";
import styles from "./ops.module.css";

export function CompanyPanel({
  orders,
  drivers,
  events,
  busyKey,
  holds,
  onEvent,
  onRetry,
  onAvailability,
}: {
  orders: Order[];
  drivers: AvailableDriver[];
  events: EventLogEntry[];
  busyKey: string | null;
  holds: Record<string, StatusHold>;
  onEvent: (order: Order, event: OpsOrderEvent) => void;
  onRetry: (order: Order) => void;
  onAvailability: (driverId: DriverName, available: boolean) => void;
}) {
  const roster = rosterDrivers(drivers);
  const queue = sortOrders(orders);
  const openCount = orders.filter((order) => order.status !== "delivered").length;

  return (
    <section aria-labelledby="ops-company">
      <h2 id="ops-company" className={styles.sectionTitle}>
        Company
      </h2>
      <p className={styles.meta}>
        {openCount === 1 ? "1 open order" : `${openCount} open orders`}. Availability is saved on
        the shop and does not wake Fredi.
      </p>
      <fieldset className={styles.drivers}>
        <legend>Driver availability</legend>
        {roster.map((driver) => {
          const driverBusy = busyKey === `driver:${driver.id}`;
          return (
            <div key={driver.id} className={styles.driver}>
              <label>
                <input
                  type="checkbox"
                  checked={driver.available}
                  disabled={driverBusy}
                  onChange={(event) => onAvailability(driver.id, event.target.checked)}
                />
                {driver.name}
              </label>
              <p className={styles.meta}>
                {driver.available ? "Available" : "Unavailable"}
                {" · "}
                {activeOrderLabel(driver.activeOrderCount)}
              </p>
            </div>
          );
        })}
      </fieldset>
      <h3 className={styles.sectionTitle}>Order queue</h3>
      <p className={styles.meta}>
        Retry is for Waiting and Dispatch failed orders. Ask Fredi to reassign when an order
        already has a driver. Fredi chooses the next driver.
      </p>
      {queue.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        queue.map((order) => {
          const busy = orderBusy(busyKey, order.id);
          return (
            <OrderCard key={order.id} order={order} note={visibleHold(order, events, holds[order.id])}>
              {canRetry(order) || canReassign(order) ? (
                <div className={styles.actions}>
                  {canRetry(order) ? (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={busy}
                      onClick={() => onRetry(order)}
                    >
                      Retry
                    </button>
                  ) : null}
                  {canReassign(order) ? (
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
              ) : null}
            </OrderCard>
          );
        })
      )}
    </section>
  );
}

function orderBusy(busyKey: string | null, orderId: string): boolean {
  if (!busyKey) return false;
  return busyKey === `retry:${orderId}` || busyKey.startsWith(`event:${orderId}:`);
}
