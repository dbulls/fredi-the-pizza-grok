import {
  DRIVER_NAMES,
  type AvailableDriver,
  type DriverName,
  type EventLogEntry,
  type Order,
  type OpsOrderEvent,
} from "@/lib/types";
import { OrderCard } from "./OrderCard";
import {
  activeOrderLabel,
  isDriverName,
  nextDeliveryAction,
  sortOrders,
  visibleHold,
  type DeliveryAction,
  type StatusHold,
} from "./format";
import styles from "./ops.module.css";

const DELIVERY_BUTTONS: { action: DeliveryAction; label: string; readyStatus: string }[] = [
  { action: "accept", label: "Accept", readyStatus: "Assigned" },
  { action: "picked_up", label: "Picked up", readyStatus: "Accepted" },
  { action: "delivered", label: "Delivered", readyStatus: "Picked up" },
];

export function DriverPanel({
  orders,
  drivers,
  events,
  selectedDriver,
  busyKey,
  holds,
  onSelect,
  onEvent,
}: {
  orders: Order[];
  drivers: AvailableDriver[];
  events: EventLogEntry[];
  selectedDriver: DriverName;
  busyKey: string | null;
  holds: Record<string, StatusHold>;
  onSelect: (driver: DriverName) => void;
  onEvent: (order: Order, event: OpsOrderEvent) => void;
}) {
  const driver = drivers.find((candidate) => candidate.id === selectedDriver) ?? null;
  const mine = sortOrders(orders.filter((order) => order.driverId === selectedDriver));

  return (
    <section aria-labelledby="ops-driver">
      <h2 id="ops-driver" className={styles.sectionTitle}>
        Driver
      </h2>
      <label className={styles.driverPick}>
        <span>Driver</span>
        <select
          className={styles.select}
          value={selectedDriver}
          onChange={(event) => {
            if (isDriverName(event.target.value)) onSelect(event.target.value);
          }}
        >
          {DRIVER_NAMES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className={styles.meta}>
        {driver
          ? `${driver.name} is ${driver.available ? "available" : "unavailable"} · ${activeOrderLabel(driver.activeOrderCount)}.`
          : `${selectedDriver} is missing from the latest snapshot.`}
      </p>
      <p className={styles.meta}>
        Orders already assigned to {selectedDriver}. Accept, Picked up, and Delivered ask Fredi to
        confirm that step. Status on this screen changes when the snapshot does.
      </p>
      {mine.length === 0 ? (
        <p>No orders for {selectedDriver}.</p>
      ) : (
        mine.map((order) => {
          const next = nextDeliveryAction(order);
          const busy = busyKey?.startsWith(`event:${order.id}:`) ?? false;
          return (
            <OrderCard key={order.id} order={order} note={visibleHold(order, events, holds[order.id])}>
              {order.status === "delivered" ? null : (
                <div className={styles.actions}>
                  {DELIVERY_BUTTONS.map((button) => (
                    <button
                      key={button.action}
                      type="button"
                      className={styles.button}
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
                  ))}
                </div>
              )}
            </OrderCard>
          );
        })
      )}
    </section>
  );
}
