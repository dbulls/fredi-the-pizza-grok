import { resolveToppingId } from "@/lib/toppings";
import type {
  EventLogEntry,
  Fulfillment,
  MenuItem,
  Order,
  OrderStatus,
  OrderTopping,
  PlaceOrderItem,
  ShopSnapshot,
} from "@/lib/types";
import type { TrackingFields } from "./OrderTracker";

export type CartLine = {
  key: string;
  menuItemId: string;
  name: string;
  sizeId: string;
  sizeName: string;
  toppings: OrderTopping[];
  quantity: number;
  unitPrice: number;
};

const STATUS_LABEL: Record<OrderStatus, string> = {
  received: "Received",
  waiting: "Waiting",
  assigned: "Assigned",
  accepted: "Accepted",
  picked_up: "Picked up",
  delivered: "Delivered",
  dispatch_failed: "Dispatch failed",
};

const PIPELINE: OrderStatus[] = [
  "received",
  "assigned",
  "accepted",
  "picked_up",
  "delivered",
];

export type TimelineStep = {
  key: string;
  label: string;
  state: "done" | "current" | "upcoming";
  detail: string | null;
};

export function statusLabel(status: string): string {
  if (isOrderStatus(status)) return STATUS_LABEL[status];
  return status;
}

export function formatDollars(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

export function lineTotal(line: CartLine): number {
  return line.unitPrice * line.quantity;
}

export function cartTotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0);
}

export function orderTotal(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}

export function itemSummary(order: Order): string {
  if (order.items.length === 0) return "No items";
  return order.items
    .map((item) => {
      const toppings = item.toppings.map((topping) => topping.name).join(", ");
      const base = `${item.quantity} x ${item.sizeName} ${item.name}`;
      return toppings ? `${base} (${toppings})` : base;
    })
    .join("; ");
}

export function buildCartLine(
  item: MenuItem,
  sizeId: string,
  toppingIds: string[],
  quantity: number,
): CartLine | null {
  const size = item.sizes.find((entry) => entry.id === sizeId);
  if (!size || !Number.isInteger(quantity) || quantity < 1) return null;
  const toppings: OrderTopping[] = [];
  for (const toppingId of toppingIds) {
    const resolved = resolveToppingId(item.toppings, toppingId);
    if ("error" in resolved) return null;
    toppings.push(resolved.topping);
  }
  const unitPrice = Math.round((size.price + toppings.reduce((sum, topping) => sum + topping.price, 0)) * 100) / 100;
  const toppingKey = toppings.map((topping) => topping.id).sort().join(",");
  return {
    key: `${item.id}|${size.id}|${toppingKey}`,
    menuItemId: item.id,
    name: item.name,
    sizeId: size.id,
    sizeName: size.name,
    toppings,
    quantity,
    unitPrice,
  };
}

export function toPlaceOrderItems(lines: CartLine[]): PlaceOrderItem[] {
  return lines.map((line) => ({
    menuItemId: line.menuItemId,
    sizeId: line.sizeId,
    toppingIds: line.toppings.map((topping) => topping.id),
    quantity: line.quantity,
  }));
}

export function isShopSnapshot(value: unknown): value is ShopSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<ShopSnapshot>;
  return (
    Array.isArray(snapshot.menu) &&
    Array.isArray(snapshot.orders) &&
    Array.isArray(snapshot.drivers) &&
    Array.isArray(snapshot.events)
  );
}

export function readPlacedOrder(value: unknown): Order | null {
  if (isOrder(value)) return value;
  if (!value || typeof value !== "object" || !("order" in value)) return null;
  const nested = (value as { order: unknown }).order;
  return isOrder(nested) ? nested : null;
}

export function readAccessToken(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const token = (value as { accessToken?: unknown }).accessToken;
  return typeof token === "string" && token.length > 0 && token.length <= 128 ? token : null;
}

export function readOrderId(value: unknown): string | null {
  if (isOrder(value)) return value.id;
  if (!value || typeof value !== "object") return null;
  const record = value as { id?: unknown; order?: unknown };
  if (typeof record.id === "string" && record.id) return record.id;
  if (record.order && typeof record.order === "object") {
    const nested = record.order as { id?: unknown };
    if (typeof nested.id === "string" && nested.id) return nested.id;
  }
  return null;
}

export function readErrorDetail(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  return readNamedDetail(value, ["detail", "error", "message"]);
}

/** Detail or error field on a successful JSON body. Ignores unrelated message text. */
export function readStatusDetail(value: unknown): string | null {
  return readNamedDetail(value, ["detail", "error"]);
}

/**
 * Error text for a dispatch_failed order.
 * Prefers the latest failed wake detail from the shop snapshot.
 */
export function statusErrorDetail(
  order: Order,
  events: EventLogEntry[],
  fallback: string | null,
): string | null {
  if (order.status !== "dispatch_failed") return null;
  const failed = events
    .filter((event) => event.orderId === order.id && !event.ok && event.detail.trim())
    .slice()
    .sort((a, b) => a.at.localeCompare(b.at));
  const wakes = failed.filter((event) => event.kind === "wake");
  const chosen = wakes[wakes.length - 1] ?? failed[failed.length - 1];
  if (chosen) return chosen.detail;
  const extra = order as Order & { detail?: unknown; error?: unknown };
  if (typeof extra.detail === "string" && extra.detail.trim()) return extra.detail.trim();
  if (typeof extra.error === "string" && extra.error.trim()) return extra.error.trim();
  return fallback;
}

export function ordersMatchRequest(order: Order, items: PlaceOrderItem[]): boolean {
  if (order.items.length !== items.length) return false;
  const wanted = items.map(itemSignature).sort();
  const placed = order.items
    .map((item) =>
      itemSignature({
        menuItemId: item.menuItemId,
        sizeId: item.sizeId,
        toppingIds: item.toppings.map((topping) => topping.id),
        quantity: item.quantity,
      }),
    )
    .sort();
  return wanted.every((signature, index) => signature === placed[index]);
}

export function progressCaption(order: Order): string {
  const pickup = order.fulfillment === "pickup";
  switch (order.status) {
    case "received":
      return "We have your order.";
    case "waiting":
      return pickup ? "Kitchen is working on it." : "Waiting on a driver.";
    case "assigned":
      return pickup ? "Being prepared." : "Assigned to a driver.";
    case "accepted":
      return pickup ? "Almost ready for pickup." : "Your driver accepted it.";
    case "picked_up":
      return pickup ? "Ready — come grab it." : "On the way.";
    case "delivered":
      return pickup ? "Picked up." : "Delivered.";
    case "dispatch_failed":
      return "Dispatch did not go through.";
    default:
      return statusLabel(order.status);
  }
}

export function timelineSteps(order: Order, detail: string | null): TimelineStep[] {
  if (order.status === "dispatch_failed") {
    return [
      { key: "received", label: STATUS_LABEL.received, state: "done", detail: null },
      {
        key: "dispatch_failed",
        label: STATUS_LABEL.dispatch_failed,
        state: "current",
        detail,
      },
    ];
  }

  const slot: OrderStatus = order.status === "waiting" ? "assigned" : order.status;
  const currentIndex = PIPELINE.indexOf(slot);
  if (currentIndex === -1) {
    return [
      {
        key: order.status,
        label: statusLabel(order.status),
        state: "current",
        detail: null,
      },
    ];
  }

  return PIPELINE.map((status, index) => {
    const waitingHere = status === "assigned" && order.status === "waiting";
    const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "upcoming";
    return {
      key: waitingHere ? "waiting" : status,
      label: waitingHere ? STATUS_LABEL.waiting : STATUS_LABEL[status],
      state,
      detail: null,
    };
  });
}

function readNamedDetail(value: unknown, keys: string[]): string | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    const entry = record[key];
    if (typeof entry === "string" && entry.trim()) return entry.trim();
  }
  return null;
}

function itemSignature(item: PlaceOrderItem): string {
  const toppings = [...item.toppingIds].sort().join(",");
  return `${item.menuItemId}|${item.sizeId}|${item.quantity}|${toppings}`;
}

export function readTrackingOrder(value: unknown): (Order & TrackingFields) | null {
  const order = readPlacedOrder(value);
  if (!order) return null;
  if (!value || typeof value !== "object") return order;
  const record = value as Record<string, unknown>;
  const tracking: TrackingFields = {};
  if (typeof record.cookEtaMinutes === "number") tracking.cookEtaMinutes = record.cookEtaMinutes;
  if (typeof record.travelEtaMinutes === "number" || record.travelEtaMinutes === null) {
    tracking.travelEtaMinutes = record.travelEtaMinutes as number | null;
  }
  if (typeof record.etaLabel === "string") tracking.etaLabel = record.etaLabel;
  if (record.store && typeof record.store === "object") {
    const store = record.store as { address?: unknown; lat?: unknown; lng?: unknown };
    if (
      typeof store.address === "string" &&
      typeof store.lat === "number" &&
      typeof store.lng === "number"
    ) {
      tracking.store = { address: store.address, lat: store.lat, lng: store.lng };
    }
  }
  tracking.customerLocation =
    readPoint(record.customerLocation) ??
    (typeof order.customerLat === "number" && typeof order.customerLng === "number"
      ? { lat: order.customerLat, lng: order.customerLng }
      : null);
  tracking.driverLocation = readPoint(record.driverLocation);
  if (!tracking.store) {
    tracking.store = {
      address: "1225 Geddes Ave, Ann Arbor, MI 48109",
      lat: 42.2780232,
      lng: -83.7339545,
    };
  }
  return { ...order, ...tracking };
}

function readPoint(value: unknown): { lat: number; lng: number } | null {
  if (!value || typeof value !== "object") return null;
  const point = value as { lat?: unknown; lng?: unknown };
  if (typeof point.lat !== "number" || typeof point.lng !== "number") return null;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  return { lat: point.lat, lng: point.lng };
}

function isOrder(value: unknown): value is Order {
  if (!value || typeof value !== "object") return false;
  const order = value as Partial<Order>;
  return (
    typeof order.id === "string" &&
    typeof order.customer === "string" &&
    typeof order.address === "string" &&
    typeof order.notes === "string" &&
    typeof order.status === "string" &&
    typeof order.createdAt === "string" &&
    (order.driverId === null || typeof order.driverId === "string") &&
    Array.isArray(order.items)
  );
}

export function readFulfillment(value: unknown): Fulfillment {
  if (value === "pickup") return "pickup";
  return "delivery";
}

function isOrderStatus(status: string): status is OrderStatus {
  return Object.prototype.hasOwnProperty.call(STATUS_LABEL, status);
}
