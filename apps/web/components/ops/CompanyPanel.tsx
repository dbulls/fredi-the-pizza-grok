import type { AvailableDriver, DriverName } from "@/lib/types";
import type { DayShift, ScheduleView } from "@/lib/schedule";
import { WeekSchedule, scheduleBusyDriver } from "./WeekSchedule";
import { rosterDrivers } from "./format";
import styles from "./ops.module.css";

export function CompanyPanel({
  drivers,
  schedule,
  busyKey,
  onSaveSchedule,
}: {
  drivers: AvailableDriver[];
  schedule: ScheduleView | null;
  busyKey: string | null;
  onSaveSchedule: (driverId: DriverName, shifts: DayShift[]) => Promise<boolean>;
}) {
  const roster = rosterDrivers(drivers);

  return (
    <section className={styles.boardSection} aria-labelledby="ops-company">
      <h2 id="ops-company" className={styles.sectionTitle}>
        Weekly hours
      </h2>
      <p className={styles.meta}>
        Set the week here. Saving hours does not call Fredi.
      </p>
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
    </section>
  );
}
