import { describeDay, hoursOnDay, type ScheduleView } from "@/lib/schedule";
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

export const STATUS_GROUP_ORDER: OrderStatus[] = [
  "received",
  "waiting",
  "dispatch_failed",
  "assigned",
  "accepted",
  "picked_up",
  "delivered",
];

export function groupTitle(status: OrderStatus): string {
  switch (status) {
    case "received":
      return "Received. Waiting on Fredi";
    case "waiting":
      return "Waiting. Needs a retry";
    case "dispatch_failed":
      return "Dispatch failed. Needs a retry";
    case "assigned":
      return "Assigned. Driver accepts";
    case "accepted":
      return "Accepted. Driver picks up";
    case "picked_up":
      return "Picked up. Driver delivers";
    case "delivered":
      return "Delivered";
  }
}

export function ordersForStatus(orders: Order[], status: OrderStatus): Order[] {
  return orders
    .filter((order) => order.status === status)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function needsPerson(order: Order): boolean {
  return (
    order.status === "waiting" ||
    order.status === "dispatch_failed" ||
    order.status === "assigned" ||
    order.status === "accepted" ||
    order.status === "picked_up"
  );
}

export function retryCount(orders: Order[]): number {
  return orders.filter((order) => order.status === "waiting" || order.status === "dispatch_failed").length;
}

export function deliveryStepCount(orders: Order[]): number {
  return orders.filter(
    (order) => order.status === "assigned" || order.status === "accepted" || order.status === "picked_up",
  ).length;
}

export function driverStepCount(orders: Order[], driverId: DriverName): number {
  return orders.filter(
    (order) =>
      order.driverId === driverId &&
      (order.status === "assigned" || order.status === "accepted" || order.status === "picked_up"),
  ).length;
}

export function guidance(order: Order, view: "company" | "driver"): string {
  const driver = order.driverId ?? "The driver";
  switch (order.status) {
    case "received":
      return "Fredi assigns the driver. You do not pick one.";
    case "waiting":
      return "No driver was available. Retry asks Fredi to assign again.";
    case "dispatch_failed":
      return "Fredi never received the wake. Retry sends it again.";
    case "assigned":
      return view === "driver"
        ? "Accept this order. It stays Assigned until Fredi confirms."
        : `${driver} accepts this from the Driver view. Reassign asks Fredi for someone else.`;
    case "accepted":
      return view === "driver"
        ? "Mark it picked up when you have the order. It stays Accepted until Fredi confirms."
        : `${driver} picks this up from the Driver view.`;
    case "picked_up":
      return view === "driver"
        ? "Mark it delivered at the door. It stays Picked up until Fredi confirms."
        : `${driver} delivers this from the Driver view.`;
    case "delivered":
      return "Delivered. Fredi already confirmed this.";
  }
}

export function driverClockLine(name: DriverName, available: boolean, schedule: ScheduleView | null): string {
  const fredi = available ? "available" : "unavailable";
  if (!schedule) return `${name} is ${fredi}.`;
  const row = schedule.drivers.find((driver) => driver.driverId === name);
  if (!row?.fromSchedule) {
    return `${name} is ${fredi}. Weekly hours are not saved yet.`;
  }
  return `${name} is ${fredi}. Today: ${describeDay(hoursOnDay(row.shifts, schedule.today))}.`;
}
