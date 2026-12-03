/**
 * Weekly hours for the six drivers.
 * The shop clock decides who is on. Saving a week does not wake Fredi.
 * A driver with no saved week keeps the stored available flag.
 */

import { DRIVER_NAMES, type DriverName } from "./types";

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type DayShift = {
  day: Weekday;
  start: string;
  end: string;
};

export type SavedWeek = {
  driverId: DriverName;
  shifts: DayShift[];
};

export type ScheduleDriver = {
  driverId: DriverName;
  fromSchedule: boolean;
  shifts: DayShift[];
};

export type ScheduleView = {
  timeZone: string;
  now: string;
  today: Weekday;
  minutes: number;
  drivers: ScheduleDriver[];
};

export const DAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Shop weeks for a campus pizza night.
 * Two drivers each weekday. Friday, Saturday, and Sunday add a lunch pair
 * and a close pair so the weekend rush has four.
 */
export function openingWeeks(): SavedWeek[] {
  const weeks: SavedWeek[] = [
    {
      driverId: "Dez",
      shifts: [
        { day: 0, start: "11:00", end: "16:30" },
        { day: 2, start: "16:15", end: "23:00" },
        { day: 5, start: "11:00", end: "16:40" },
        { day: 6, start: "16:30", end: "23:00" },
      ],
    },
    {
      driverId: "Devin",
      shifts: [
        { day: 1, start: "11:00", end: "19:00" },
        { day: 4, start: "16:00", end: "23:00" },
        { day: 6, start: "11:45", end: "17:30" },
      ],
    },
    {
      driverId: "Payne",
      shifts: [
        { day: 0, start: "11:15", end: "17:00" },
        { day: 3, start: "11:00", end: "18:30" },
        { day: 6, start: "11:00", end: "17:00" },
      ],
    },
    {
      driverId: "Rod",
      shifts: [
        { day: 1, start: "15:30", end: "23:00" },
        { day: 4, start: "11:10", end: "19:15" },
        { day: 5, start: "16:20", end: "23:00" },
        { day: 6, start: "17:10", end: "23:20" },
      ],
    },
    {
      driverId: "Jalen",
      shifts: [
        { day: 0, start: "16:00", end: "22:45" },
        { day: 3, start: "15:45", end: "22:50" },
        { day: 5, start: "17:00", end: "23:30" },
      ],
    },
    {
      driverId: "Lateef",
      shifts: [
        { day: 0, start: "16:45", end: "23:00" },
        { day: 2, start: "11:20", end: "18:45" },
        { day: 5, start: "11:30", end: "17:15" },
      ],
    },
  ];
  return weeks.map((week) => ({
    driverId: week.driverId,
    shifts: week.shifts.map((shift) => ({ ...shift })),
  }));
}

export function weekdayOf(date: Date): Weekday {
  switch (date.getDay()) {
    case 0:
      return 0;
    case 1:
      return 1;
    case 2:
      return 2;
    case 3:
      return 3;
    case 4:
      return 4;
    case 5:
      return 5;
    default:
      return 6;
  }
}

export function minutesOfDate(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function baselineShifts(available: boolean): DayShift[] {
  if (!available) return [];
  return WEEKDAYS.map((day) => ({ day, start: "00:00", end: "24:00" }));
}

export function hoursOnDay(shifts: DayShift[], day: Weekday): DayShift | null {
  return shifts.find((shift) => shift.day === day) ?? null;
}

export function isOnShift(shifts: DayShift[], now: Date): boolean {
  const day = now.getDay();
  const minutes = minutesOfDate(now);
  return shifts.some((shift) => covers(shift, day, minutes));
}

export function isOvernight(shift: DayShift): boolean {
  const start = clockMinutes(shift.start, false);
  const end = clockMinutes(shift.end, true);
  return start !== null && end !== null && end < start;
}

export function describeDay(shift: DayShift | null): string {
  if (!shift) return "Off";
  if (shift.start === "00:00" && shift.end === "24:00") return "All day";
  const label = `${formatClock(shift.start)} to ${formatClock(shift.end)}`;
  return isOvernight(shift) ? `${label}, overnight` : label;
}

export function shiftError(shifts: DayShift[]): string | null {
  const seen = new Set<number>();
  for (const shift of shifts) {
    if (seen.has(shift.day)) return "A day was listed twice.";
    seen.add(shift.day);
    const start = clockMinutes(shift.start, false);
    const end = clockMinutes(shift.end, true);
    if (start === null || end === null) return "Use hours and minutes.";
    if (start === end) return "Start and end cannot be the same.";
  }
  return null;
}

export function parseScheduleSave(
  body: unknown,
): { ok: true; driverId: DriverName; shifts: DayShift[] } | { ok: false; error: string } {
  if (!isRecord(body)) return { ok: false, error: "Expected a weekly schedule." };
  if (typeof body.driverId !== "string" || !isDriverName(body.driverId)) {
    return { ok: false, error: "Unknown driver." };
  }
  if (!Array.isArray(body.shifts)) return { ok: false, error: "Shifts must be a list." };
  if (body.shifts.length > 7) return { ok: false, error: "A driver can have one shift per day." };

  const shifts: DayShift[] = [];
  for (const entry of body.shifts) {
    const parsed = parseShift(entry);
    if (!parsed.ok) return parsed;
    shifts.push(parsed.shift);
  }
  const problem = shiftError(shifts);
  if (problem) return { ok: false, error: problem };
  shifts.sort((a, b) => a.day - b.day);
  return { ok: true, driverId: body.driverId, shifts };
}

function covers(shift: DayShift, day: number, minutes: number): boolean {
  if (typeof shift?.day !== "number" || shift.day < 0 || shift.day > 6) return false;
  const start = clockMinutes(shift.start, false);
  const end = clockMinutes(shift.end, true);
  if (start === null || end === null || start === end) return false;
  if (end > start) return shift.day === day && minutes >= start && minutes < end;
  if (shift.day === day && minutes >= start) return true;
  const previous = (day + 6) % 7;
  return shift.day === previous && minutes < end;
}

function parseShift(value: unknown): { ok: true; shift: DayShift } | { ok: false; error: string } {
  if (!isRecord(value)) return { ok: false, error: "Each shift must be an object." };
  if (!isWeekday(value.day)) return { ok: false, error: "Day must be 0 (Sunday) through 6 (Saturday)." };
  const start = clockText(value.start, false);
  const end = clockText(value.end, true);
  if (!start || !end) return { ok: false, error: "Use times like 16:00. End may be 24:00." };
  return { ok: true, shift: { day: value.day, start, end } };
}

function clockText(value: unknown, allowEndOfDay: boolean): string | null {
  if (typeof value !== "string") return null;
  if (allowEndOfDay && value === "24:00") return value;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  return value;
}

function clockMinutes(value: string, allowEndOfDay: boolean): number | null {
  const text = clockText(value, allowEndOfDay);
  if (!text) return null;
  if (text === "24:00") return 24 * 60;
  const [hours, minutes] = text.split(":").map((part) => Number(part));
  return hours * 60 + minutes;
}

function formatClock(value: string): string {
  if (value === "24:00") return "12:00 AM";
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const hours = Number(match[1]);
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${match[2]} ${suffix}`;
}

function isWeekday(value: unknown): value is Weekday {
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4 || value === 5 || value === 6;
}

function isDriverName(value: string): value is DriverName {
  return (DRIVER_NAMES as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
