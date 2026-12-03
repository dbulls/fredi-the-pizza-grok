/**
 * Published store hours for Fredi (Ann Arbor / America/Detroit).
 * Separate from per-driver weekly schedules in schedule.ts.
 */

export const STORE_TIME_ZONE = "America/Detroit";

type OpenWindow = {
  /** 0 = Sunday … 6 = Saturday */
  day: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** "HH:MM" 24h, America/Detroit */
  start: string;
  end: string;
};

/** Open all day, every day (America/Detroit). End is exclusive, so 24:00 covers through 23:59. */
export const STORE_OPEN_WINDOWS: readonly OpenWindow[] = [
  { day: 0, start: "00:00", end: "24:00" },
  { day: 1, start: "00:00", end: "24:00" },
  { day: 2, start: "00:00", end: "24:00" },
  { day: 3, start: "00:00", end: "24:00" },
  { day: 4, start: "00:00", end: "24:00" },
  { day: 5, start: "00:00", end: "24:00" },
  { day: 6, start: "00:00", end: "24:00" },
];

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function storeHoursSummary(): string {
  return "Open 24 hours";
}

export function storeClosedMessage(): string {
  return `We're closed right now. Hours: ${storeHoursSummary()}. You can still browse the menu.`;
}

export function isStoreOpen(now = new Date()): boolean {
  const local = detroitClock(now);
  if (!local) return true;
  return STORE_OPEN_WINDOWS.some((window) => covers(window, local.day, local.minutes));
}

function covers(window: OpenWindow, day: number, minutes: number): boolean {
  const start = clockMinutes(window.start);
  const end = clockMinutes(window.end);
  if (start === null || end === null || start === end) return false;
  if (end > start) return window.day === day && minutes >= start && minutes < end;
  // Overnight: open from start through midnight, then until end next calendar day.
  if (window.day === day && minutes >= start) return true;
  const previous = (day + 6) % 7;
  return window.day === previous && minutes < end;
}

function detroitClock(now: Date): { day: number; minutes: number } | null {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: STORE_TIME_ZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const hourText = parts.find((part) => part.type === "hour")?.value;
  const minuteText = parts.find((part) => part.type === "minute")?.value;
  if (!weekday || hourText === undefined || minuteText === undefined) return null;

  const day = WEEKDAY_SHORT.indexOf(weekday as (typeof WEEKDAY_SHORT)[number]);
  if (day < 0) return null;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return { day, minutes: hour * 60 + minute };
}

function clockMinutes(value: string): number | null {
  if (value === "24:00") return 24 * 60;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map((part) => Number(part));
  return hours * 60 + minutes;
}
