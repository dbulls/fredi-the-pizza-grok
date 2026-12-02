import type { AvailableDriver, DriverName, EventLogEntry, Order, OpsOrderEvent } from "@/lib/types";
import type { DayShift, ScheduleView } from "@/lib/schedule";
import { OrderGroups } from "./OrderGroups";
import { WeekSchedule, scheduleBusyDriver } from "./WeekSchedule";
import { canReassign, canRetry, retryCount, rosterDrivers, type StatusHold } from "./format";
import styles from "./ops.module.css";

export function CompanyPanel({
  orders,
  drivers,
  events,
  schedule,
  busyKey,
  holds,
  changedAt,
  onEvent,
  onRetry,
  onSaveSchedule,
}: {
  orders: Order[];
  drivers: AvailableDriver[];
  events: EventLogEntry[];
  schedule: ScheduleView | null;
  busyKey: string | null;
  holds: Record<string, StatusHold>;
  changedAt: Record<string, number>;
  onEvent: (order: Order, event: OpsOrderEvent) => void;
  onRetry: (order: Order) => void;
  onSaveSchedule: (driverId: DriverName, shifts: DayShift[]) => Promise<boolean>;
}) {
  const roster = rosterDrivers(drivers);
  const retries = retryCount(orders);

  return (
    <section aria-labelledby="ops-company">
      <h2 id="ops-company" className={styles.sectionTitle}>
        Company
      </h2>
      <p className={styles.meta}>
        Set the week, then handle orders Fredi could not place. Accept, picked up, and delivered
        stay on the Driver view.
      </p>
      <p>{retries === 1 ? "1 order needs a retry." : `${retries} orders need a retry.`}</p>
      <h3 className={styles.groupTitle}>Weekly hours</h3>
      {schedule ? (
        <WeekSchedule
          drivers={roster}
          schedule={schedule}
          busyDriver={scheduleBusyDriver(busyKey)}
          onSave={onSaveSchedule}
        />
      ) : (
        <p>Weekly hours are unavailable.</p>
      )}
      <h3 className={styles.sectionTitle}>Orders</h3>
      <OrderGroups
        orders={orders}
        events={events}
        holds={holds}
        changedAt={changedAt}
        view="company"
        emptyLabel="No orders yet."
        actions={(order) => {
          const busy = orderBusy(busyKey, order.id);
          if (!canRetry(order) && !canReassign(order)) return null;
          return (
            <div className={styles.actions}>
              {canRetry(order) ? (
                <button type="button" className={styles.button} disabled={busy} onClick={() => onRetry(order)}>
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
          );
        }}
      />
    </section>
  );
}

function orderBusy(busyKey: string | null, orderId: string): boolean {
  if (!busyKey) return false;
  return busyKey === `retry:${orderId}` || busyKey.startsWith(`event:${orderId}:`);
}
