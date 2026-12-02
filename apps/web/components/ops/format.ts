import {
  DRIVER_NAMES,
  type AvailableDriver,
  type DriverName,
  type EventLogEntry,
  type Order,
  type OrderItem,
  type OrderStatus,
  type OpsOrderEvent,
} from "@/lib/types";

export type StatusHold = {
  status: OrderStatus;
  driverId: DriverName | null;
  /** Callback ids already in the snapshot when the action was sent. */
  callbackIds: string[];
  text: string;
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  received: "Received",
  waiting: "Waiting",
  assigned: "Assigned",
  accepted: "Accepted",
  picked_up: "Picked up",
  delivered: "Delivered",
  dispatch_failed: "Dispatch failed",
};

export type DeliveryAction = Exclude<OpsOrderEvent["action"], "reassign">;

export function statusLabel(status: OrderStatus): string {
  return STATUS_LABELS[status];
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

export function money(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function orderTotal(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}

export function itemSummary(item: OrderItem): string {
  const toppings = item.toppings.map((topping) => topping.name).join(", ");
  const extra = toppings ? ` with ${toppings}` : "";
  return `${item.quantity} × ${item.name} (${item.sizeName})${extra}`;
}

export function sortOrders(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => {
    const aDone = a.status === "delivered" ? 1 : 0;
    const bDone = b.status === "delivered" ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function sortEvents(events: EventLogEntry[]): EventLogEntry[] {
  return [...events].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

export function isDriverName(value: string): value is DriverName {
  return (DRIVER_NAMES as readonly string[]).includes(value);
}

export function rosterDrivers(drivers: AvailableDriver[]): AvailableDriver[] {
  return DRIVER_NAMES.map((name) => {
    const found = drivers.find((driver) => driver.id === name);
    return found ?? closedDriver(name);
  });
}

function closedDriver(name: DriverName): AvailableDriver {
  switch (name) {
    case "Dez":
      return { id: "Dez", name: "Dez", available: false, activeOrderCount: 0 };
    case "Devin":
      return { id: "Devin", name: "Devin", available: false, activeOrderCount: 0 };
    case "Payne":
      return { id: "Payne", name: "Payne", available: false, activeOrderCount: 0 };
    case "Rod":
      return { id: "Rod", name: "Rod", available: false, activeOrderCount: 0 };
    case "Jalen":
      return { id: "Jalen", name: "Jalen", available: false, activeOrderCount: 0 };
    case "Lateef":
      return { id: "Lateef", name: "Lateef", available: false, activeOrderCount: 0 };
  }
}

export function canRetry(order: Order): boolean {
  return order.status === "dispatch_failed" || order.status === "waiting";
}

export function canReassign(order: Order): boolean {
  if (order.driverId === null) return false;
  return order.status === "assigned" || order.status === "accepted" || order.status === "picked_up";
}

export function nextDeliveryAction(order: Order): DeliveryAction | null {
  if (order.status === "assigned") return "accept";
  if (order.status === "accepted") return "picked_up";
  if (order.status === "picked_up") return "delivered";
  return null;
}

export function visibleHold(
  order: Order,
  events: EventLogEntry[],
  hold: StatusHold | undefined,
): string | null {
  if (!hold) return null;
  if (hold.status !== order.status || hold.driverId !== order.driverId) return null;
  const seen = new Set(hold.callbackIds);
  const answered = events.some(
    (event) => event.kind === "callback" && event.orderId === order.id && !seen.has(event.id),
  );
  if (answered) return null;
  return hold.text;
}

export function activeOrderLabel(count: number): string {
  return count === 1 ? "1 active order" : `${count} active orders`;
}
