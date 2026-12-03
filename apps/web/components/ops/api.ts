import type { DayShift, ScheduleView, Weekday } from "@/lib/schedule";
import type {
  DriverAvailabilityRequest,
  DriverName,
  OpsOrderEvent,
  Order,
  ShopSnapshot,
} from "@/lib/types";

export class OpsAuthError extends Error {
  constructor() {
    super("Unauthorized.");
    this.name = "OpsAuthError";
  }
}

const opsHeaders = {
  Accept: "application/json",
  "X-Ops-Request": "1",
};

export async function fetchSnapshot(): Promise<ShopSnapshot> {
  const response = await fetch("/api/orders", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (response.status === 401) throw new OpsAuthError();
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return parseSnapshot(await response.json());
}

export async function postOrderEvent(orderId: string, event: OpsOrderEvent): Promise<Order | null> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/events`, {
    method: "POST",
    headers: {
      ...opsHeaders,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(event),
  });
  if (response.status === 401) throw new OpsAuthError();
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  try {
    const body: unknown = await response.json();
    return isOrder(body) ? body : null;
  } catch {
    return null;
  }
}

/** Empty body. Used for dispatch_failed and waiting orders. */
export async function postRetry(orderId: string): Promise<void> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/retry`, {
    method: "POST",
    headers: opsHeaders,
  });
  if (response.status === 401) throw new OpsAuthError();
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}

/** Saves availability. This route does not wake Fredi. */
export async function postDriverAvailability(body: DriverAvailabilityRequest): Promise<void> {
  const response = await fetch("/api/drivers", {
    method: "POST",
    headers: {
      ...opsHeaders,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (response.status === 401) throw new OpsAuthError();
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}

export async function fetchSchedule(): Promise<ScheduleView> {
  const response = await fetch("/api/schedule", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (response.status === 401) throw new OpsAuthError();
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return parseSchedule(await response.json());
}

/** Saves one driver's week. This route does not wake Fredi. */
export async function postSchedule(driverId: DriverName, shifts: DayShift[]): Promise<ScheduleView> {
  const response = await fetch("/api/schedule", {
    method: "POST",
    headers: {
      ...opsHeaders,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ driverId, shifts }),
  });
  if (response.status === 401) throw new OpsAuthError();
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return parseSchedule(await response.json());
}

function parseSnapshot(value: unknown): ShopSnapshot {
  if (!value || typeof value !== "object") {
    throw new Error("Shop snapshot was not an object.");
  }
  const record = value as Partial<ShopSnapshot>;
  if (
    !Array.isArray(record.menu) ||
    !Array.isArray(record.orders) ||
    !Array.isArray(record.drivers) ||
    !Array.isArray(record.events)
  ) {
    throw new Error("Shop snapshot is missing menu, orders, drivers, or events.");
  }
  return {
    menu: record.menu,
    orders: record.orders,
    drivers: record.drivers,
    events: record.events,
  };
}

function parseSchedule(value: unknown): ScheduleView {
  if (!value || typeof value !== "object") {
    throw new Error("Weekly hours were not an object.");
  }
  const record = value as Partial<ScheduleView>;
  if (typeof record.timeZone !== "string" || typeof record.now !== "string" || !Array.isArray(record.drivers)) {
    throw new Error("Weekly hours are missing the shop clock or the drivers.");
  }
  if (!isWeekday(record.today) || typeof record.minutes !== "number") {
    throw new Error("Weekly hours are missing today.");
  }
  const drivers = record.drivers.map((driver) => {
    if (!driver || typeof driver !== "object") {
      throw new Error("A driver week was not an object.");
    }
    const row = driver as ScheduleView["drivers"][number];
    if (typeof row.driverId !== "string" || typeof row.fromSchedule !== "boolean" || !Array.isArray(row.shifts)) {
      throw new Error("A driver week is incomplete.");
    }
    return {
      driverId: row.driverId,
      fromSchedule: row.fromSchedule,
      shifts: row.shifts.map((shift) => ({
        day: shift.day,
        start: shift.start,
        end: shift.end,
      })),
    };
  });
  return {
    timeZone: record.timeZone,
    now: record.now,
    today: record.today,
    minutes: record.minutes,
    drivers,
  };
}

function isWeekday(value: unknown): value is Weekday {
  return value === 0 || value === 1 || value === 2 || value === 3 || value === 4 || value === 5 || value === 6;
}

function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<Order>;
  return typeof record.id === "string" && typeof record.status === "string";
}

async function readError(response: Response): Promise<string> {
  const fallback = `Request failed (${response.status})`;
  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith("<")) return fallback;
  try {
    const body = JSON.parse(trimmed) as { error?: unknown; message?: unknown };
    if (typeof body.error === "string" && body.error.trim()) return body.error.trim();
    if (typeof body.message === "string" && body.message.trim()) return body.message.trim();
  } catch {
    return trimmed.slice(0, 240);
  }
  return fallback;
}
