import type { DriverAvailabilityRequest, OpsOrderEvent, ShopSnapshot } from "@/lib/types";

export async function fetchSnapshot(): Promise<ShopSnapshot> {
  const response = await fetch("/api/orders", {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return parseSnapshot(await response.json());
}

export async function postOrderEvent(orderId: string, event: OpsOrderEvent): Promise<void> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/events`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(event),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}

/** Empty body. Used for dispatch_failed and waiting orders. */
export async function postRetry(orderId: string): Promise<void> {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/retry`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
}

/** Saves availability. This route does not wake Fredi. */
export async function postDriverAvailability(body: DriverAvailabilityRequest): Promise<void> {
  const response = await fetch("/api/drivers", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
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
