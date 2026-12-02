import type { EventLogEntry } from "@/lib/types";
import { formatWhen, sortEvents } from "./format";
import styles from "./ops.module.css";

export function EventLog({ events }: { events: EventLogEntry[] }) {
  const rows = sortEvents(events);

  return (
    <section aria-labelledby="ops-event-log">
      <h2 id="ops-event-log" className={styles.sectionTitle}>
        Event log
      </h2>
      <p className={styles.meta}>Wakes and callbacks from the latest snapshot.</p>
      {rows.length === 0 ? (
        <p>No wakes or callbacks yet.</p>
      ) : (
        <ul className={styles.log}>
          {rows.map((entry) => (
            <li key={entry.id} className={entry.ok ? styles.logItem : styles.logFailed}>
              <div className={styles.logTop}>
                <span>{entry.kind === "wake" ? "Wake" : "Callback"}</span>
                <span>{entry.kind === "wake" ? entry.event : entry.action}</span>
                <span>{entry.ok ? "Ok" : "Failed"}</span>
                <time dateTime={entry.at}>{formatWhen(entry.at)}</time>
              </div>
              <div className={`${styles.meta} ${styles.idLine}`}>Order {entry.orderId}</div>
              {entry.detail ? <div>{entry.detail}</div> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
