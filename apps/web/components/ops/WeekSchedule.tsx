"use client";

import { useState } from "react";
import {
  DAY_LABELS,
  DAY_SHORT,
  baselineShifts,
  describeDay,
  hoursOnDay,
  isOvernight,
  shiftError,
  type DayShift,
  type ScheduleView,
  type Weekday,
} from "@/lib/schedule";
import type { AvailableDriver, DriverName } from "@/lib/types";
import { isDriverName } from "./format";
import styles from "./ops.module.css";

const DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export function WeekSchedule({
  drivers,
  schedule,
  busyDriver,
  onSave,
}: {
  drivers: AvailableDriver[];
  schedule: ScheduleView;
  busyDriver: DriverName | null;
  onSave: (driverId: DriverName, shifts: DayShift[]) => Promise<boolean>;
}) {
  const [openId, setOpenId] = useState<DriverName | null>("Dez");
  const [drafts, setDrafts] = useState<Partial<Record<DriverName, DayShift[]>>>({});

  return (
    <div>
      <p className={styles.meta}>
        Shop clock: {schedule.timeZone}. Saving hours does not call Fredi.
      </p>
      <p className={styles.meta}>Until you save a driver, Fredi keeps their previous on/off.</p>
      {drivers.map((driver) => {
        const row = schedule.drivers.find((item) => item.driverId === driver.id);
        const draft = drafts[driver.id];
        const shown = draft ?? (row?.fromSchedule ? row.shifts : baselineShifts(driver.available));
        const dirty = draft !== undefined;
        const open = openId === driver.id;
        const todayHours = describeDay(hoursOnDay(shown, schedule.today));
        const state = driver.available ? "On now" : "Off now";
        const extra = dirty ? "Unsaved" : row?.fromSchedule ? null : "Not saved";
        const problem = dirty ? shiftError(draft) : null;
        const busy = busyDriver === driver.id;
        return (
          <section key={driver.id} className={styles.weekDriver}>
            <button
              type="button"
              className={open ? styles.driverHeadOpen : styles.driverHead}
              aria-expanded={open}
              onClick={() => setOpenId((current) => (current === driver.id ? null : driver.id))}
            >
              <span>{driver.name}</span>
              <span>
                {state}
                {extra ? ` · ${extra}` : ""}
              </span>
              <span>{todayHours}</span>
            </button>
            {open ? (
              <form
                className={styles.editor}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!draft || problem || busy) return;
                  void save(driver.id, draft);
                }}
              >
                <p className={styles.meta}>{saveNote(Boolean(row?.fromSchedule), dirty)}</p>
                <div className={styles.days}>
                  {DAYS.map((day) => {
                    const shift = hoursOnDay(shown, day);
                    const mode = modeOf(shift);
                    return (
                      <div key={day} className={day === schedule.today ? styles.dayToday : styles.day}>
                        <span className={styles.dayName}>
                          {DAY_SHORT[day]}
                          {day === schedule.today ? " · Today" : ""}
                        </span>
                        <select
                          className={styles.select}
                          aria-label={`${DAY_LABELS[day]} for ${driver.name}`}
                          value={mode}
                          onChange={(event) => {
                            const next = event.target.value;
                            if (next === "off" || next === "all" || next === "hours") {
                              setDay(driver.id, shown, day, next);
                            }
                          }}
                        >
                          <option value="off">Off</option>
                          <option value="all">All day</option>
                          <option value="hours">Hours</option>
                        </select>
                        {mode === "hours" && shift ? (
                          <>
                            <label className={styles.timeLabel}>
                              Start
                              <input
                                className={styles.time}
                                type="time"
                                step={60}
                                value={shift.start}
                                onChange={(event) => setTime(driver.id, shown, day, "start", event.target.value)}
                              />
                            </label>
                            <label className={styles.timeLabel}>
                              End
                              <input
                                className={styles.time}
                                type="time"
                                step={60}
                                value={shift.end === "24:00" ? "23:59" : shift.end}
                                onChange={(event) => setTime(driver.id, shown, day, "end", event.target.value)}
                              />
                            </label>
                            {isOvernight(shift) ? (
                              <p className={styles.meta}>Continues past midnight.</p>
                            ) : null}
                          </>
                        ) : (
                          <p className={styles.meta}>{mode === "all" ? "On the whole day" : "Not on this day"}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {problem ? <p className={styles.error}>{problem}</p> : null}
                <div className={styles.saveRow}>
                  <button type="submit" className={`${styles.button} ${styles.primary}`} disabled={!dirty || Boolean(problem) || busy}>
                    {busy ? "Saving..." : `Save ${driver.name}'s week`}
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={!dirty || busy}
                    onClick={() =>
                      setDrafts((current) => {
                        const next = { ...current };
                        delete next[driver.id];
                        return next;
                      })
                    }
                  >
                    Discard
                  </button>
                </div>
              </form>
            ) : null}
          </section>
        );
      })}
    </div>
  );

  function setDay(driverId: DriverName, base: DayShift[], day: Weekday, mode: "off" | "all" | "hours") {
    const current = hoursOnDay(base, day);
    if (mode === "hours" && current && modeOf(current) === "hours") return;
    const next =
      mode === "off"
        ? null
        : mode === "all"
          ? { day, start: "00:00", end: "24:00" }
          : { day, start: "11:00", end: "23:00" };
    setDrafts((draftState) => ({ ...draftState, [driverId]: withDay(base, day, next) }));
  }

  function setTime(
    driverId: DriverName,
    base: DayShift[],
    day: Weekday,
    which: "start" | "end",
    value: string,
  ) {
    if (!/^\d{2}:\d{2}$/.test(value)) return;
    const current = hoursOnDay(base, day) ?? { day, start: "11:00", end: "23:00" };
    setDrafts((draftState) => ({
      ...draftState,
      [driverId]: withDay(base, day, { ...current, [which]: value }),
    }));
  }

  async function save(driverId: DriverName, shifts: DayShift[]) {
    const saved = await onSave(driverId, shifts);
    if (!saved) return;
    setDrafts((current) => {
      const next = { ...current };
      delete next[driverId];
      return next;
    });
  }
}

function saveNote(fromSchedule: boolean, dirty: boolean): string {
  if (!fromSchedule) return "Not saved. Fredi is still using the previous on/off.";
  if (dirty) return "Unsaved. Fredi is still using the last saved week.";
  return "Saved. Fredi is using this week.";
}

function modeOf(shift: DayShift | null): "off" | "all" | "hours" {
  if (!shift) return "off";
  if (shift.start === "00:00" && shift.end === "24:00") return "all";
  return "hours";
}

function withDay(base: DayShift[], day: Weekday, next: DayShift | null): DayShift[] {
  const shifts = base.filter((shift) => shift.day !== day);
  if (next) shifts.push(next);
  shifts.sort((a, b) => a.day - b.day);
  return shifts;
}

export function scheduleBusyDriver(busyKey: string | null): DriverName | null {
  if (!busyKey?.startsWith("schedule:")) return null;
  const name = busyKey.slice("schedule:".length);
  return isDriverName(name) ? name : null;
}
