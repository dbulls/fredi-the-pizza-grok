import {
  DRIVER_NAMES,
  type AvailableDriver,
  type DriverName,
  type EventLogEntry,
  type Order,
  type OpsOrderEvent,
} from "@/lib/types";
import type { ScheduleView } from "@/lib/schedule";
import { OrderGroups } from "./OrderGroups";
import {
  activeOrderLabel,
  driverClockLine,
  driverStepCount,
  nextDeliveryAction,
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
  schedule,
  selectedDriver,
  busyKey,
  holds,
  changedAt,
  onSelect,
  onEvent,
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
}) {
  const driver = drivers.find((candidate) => candidate.id === selectedDriver) ?? null;
  const mine = orders.filter((order) => order.driverId === selectedDriver);
  const yours = driverStepCount(orders, selectedDriver);

  return (
    <section aria-labelledby="ops-driver">
      <h2 id="ops-driver" className={styles.sectionTitle}>
        Driver
      </h2>
      <p className={styles.meta}>
        Choose your name. These are the orders Fredi assigned to you. Status changes when Fredi
        confirms.
      </p>
      <h3 className={styles.groupTitle}>Your name</h3>
      <div className={styles.switch} role="group" aria-label="Your name">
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
      <p>
        {driver
          ? driverClockLine(driver.name, driver.available, schedule)
          : `${selectedDriver} is missing from the latest snapshot.`}
      </p>
      {driver ? <p className={styles.meta}>{activeOrderLabel(driver.activeOrderCount)}.</p> : null}
      <p>{yours === 1 ? "1 needs you." : yours === 0 ? "Nothing needs you right now." : `${yours} need you.`}</p>
      <h3 className={styles.sectionTitle}>Your orders</h3>
      <OrderGroups
        orders={mine}
        events={events}
        holds={holds}
        changedAt={changedAt}
        view="driver"
        emptyLabel={`No orders for ${selectedDriver}.`}
        actions={(order) => {
          if (order.status === "delivered") return null;
          const next = nextDeliveryAction(order);
          const busy = busyKey?.startsWith(`event:${order.id}:`) ?? false;
          return (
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
          );
        }}
      />
    </section>
  );
}
