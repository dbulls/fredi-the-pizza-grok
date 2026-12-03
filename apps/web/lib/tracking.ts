/**
 * Cook queue ETA and simulated driver GPS for customer tracking.
 */

import {
  DRIVE_MPH,
  STORE_ADDRESS,
  STORE_LOCATION,
  haversineMiles,
  lerpLatLng,
  travelMinutes,
  type LatLng,
} from "./geo";
import type { Fulfillment, Order, OrderStatus } from "./types";

export const BASE_COOK_MINUTES = 7;
export const EXTRA_COOK_PER_QUEUE = 5;

/** Orders still in the kitchen (not yet out for delivery / complete). */
const KITCHEN_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "received",
  "waiting",
  "assigned",
  "accepted",
  "dispatch_failed",
]);

export type CustomerTracking = Order & {
  cookEtaMinutes: number;
  travelEtaMinutes: number | null;
  etaLabel: string;
  store: { address: string; lat: number; lng: number };
  customerLocation: LatLng | null;
  driverLocation: LatLng | null;
};

export function isKitchenStatus(status: OrderStatus): boolean {
  return KITCHEN_STATUSES.has(status);
}

/**
 * ~7 minutes base, plus time for each earlier order still in the kitchen.
 */
export function cookEtaMinutes(orders: Order[], order: Order): number {
  if (order.status === "picked_up" || order.status === "delivered") return 0;
  const ahead = orders.filter(
    (other) =>
      other.id !== order.id &&
      isKitchenStatus(other.status) &&
      other.createdAt <= order.createdAt,
  ).length;
  return BASE_COOK_MINUTES + ahead * EXTRA_COOK_PER_QUEUE;
}

/** Cook ETA if a brand-new order joined the kitchen queue now. */
export function estimateCookMinutesForNewOrder(orders: Order[]): number {
  const ahead = orders.filter((order) => isKitchenStatus(order.status)).length;
  return BASE_COOK_MINUTES + ahead * EXTRA_COOK_PER_QUEUE;
}

/**
 * Pre-checkout total: cook queue + store→customer travel (haversine @ DRIVE_MPH).
 * Pickup returns cook-only; delivery needs a customer point for travel.
 */
export function estimateTotalOrderMinutes(
  orders: Order[],
  fulfillment: Fulfillment,
  customer: LatLng | null,
): { cookEtaMinutes: number; travelEtaMinutes: number | null; totalMinutes: number } {
  const cook = estimateCookMinutesForNewOrder(orders);
  if (fulfillment === "pickup" || !customer) {
    return { cookEtaMinutes: cook, travelEtaMinutes: null, totalMinutes: cook };
  }
  const travel = travelMinutes(STORE_LOCATION, customer);
  return {
    cookEtaMinutes: cook,
    travelEtaMinutes: travel,
    totalMinutes: cook + travel,
  };
}

export function customerPoint(order: Order): LatLng | null {
  if (
    typeof order.customerLat === "number" &&
    typeof order.customerLng === "number" &&
    Number.isFinite(order.customerLat) &&
    Number.isFinite(order.customerLng)
  ) {
    return { lat: order.customerLat, lng: order.customerLng };
  }
  return null;
}

/**
 * Simulated driver path: at the shop after assignment, then interpolates
 * toward the customer after pickup until arrival.
 */
export function simulateDriverLocation(order: Order, now = Date.now()): LatLng | null {
  if (order.fulfillment === "pickup") return null;
  const dest = customerPoint(order);
  if (!dest) return null;

  if (
    order.status === "received" ||
    order.status === "waiting" ||
    order.status === "dispatch_failed"
  ) {
    return null;
  }

  if (order.status === "assigned" || order.status === "accepted") {
    return { ...STORE_LOCATION };
  }

  if (order.status === "delivered") {
    return dest;
  }

  if (order.status !== "picked_up") return null;

  const startMs = Date.parse(order.pickedUpAt ?? order.updatedAt);
  if (!Number.isFinite(startMs)) return { ...STORE_LOCATION };

  const miles = haversineMiles(STORE_LOCATION, dest);
  const totalMs = Math.max(60_000, (miles / DRIVE_MPH) * 60 * 60 * 1000);
  const t = Math.min(1, Math.max(0, (now - startMs) / totalMs));
  return lerpLatLng(STORE_LOCATION, dest, t);
}

/**
 * Live travel ETA only after pickup, from remaining driver→customer distance.
 * Not a wall-clock countdown of the original estimate.
 */
export function travelEtaMinutesFor(order: Order, now = Date.now()): number | null {
  if (order.fulfillment === "pickup") return null;
  if (order.status === "delivered") return 0;
  // Before pickup the driver has not left — do not start/count down travel ETA.
  if (order.status !== "picked_up") return null;
  const dest = customerPoint(order);
  const driver = simulateDriverLocation(order, now);
  if (!dest || !driver) return null;
  return travelMinutes(driver, dest);
}

export function buildCustomerTracking(
  order: Order,
  orders: Order[],
  now = Date.now(),
): CustomerTracking {
  const cook = cookEtaMinutes(orders, order);
  const travel = travelEtaMinutesFor(order, now);
  return {
    ...order,
    cookEtaMinutes: cook,
    travelEtaMinutes: travel,
    etaLabel: etaLabel(order.fulfillment, order.status, cook, travel),
    store: { address: STORE_ADDRESS, lat: STORE_LOCATION.lat, lng: STORE_LOCATION.lng },
    customerLocation: customerPoint(order),
    driverLocation: simulateDriverLocation(order, now),
  };
}

function etaLabel(
  fulfillment: Fulfillment,
  status: OrderStatus,
  cook: number,
  travel: number | null,
): string {
  if (status === "delivered") {
    return fulfillment === "pickup" ? "Ready and picked up." : "Delivered.";
  }
  // After pickup: ETA is remaining distance from driver to customer — nothing else.
  if (status === "picked_up") {
    if (travel === null) return "On the way.";
    if (travel <= 0) return "Arriving now.";
    return `About ${travel} min away.`;
  }
  // Before pickup: never a minute countdown. Status only (cook hints stay separate).
  if (cook <= 0) {
    return fulfillment === "pickup" ? "Ready for pickup." : "Ready — waiting on the driver.";
  }
  if (fulfillment === "pickup") return "Preparing for pickup";
  if (status === "accepted" || status === "assigned") return "Preparing";
  if (status === "waiting") return "Waiting on a driver";
  if (status === "dispatch_failed") return "Needs attention";
  return "Preparing";
}
