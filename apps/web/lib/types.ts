/**
 * Shared contract for the customer app, the ops app, and the server.
 * These exports stay as they are. Other files import them.
 *
 * Prices are US dollars. Timestamps are ISO-8601 strings.
 * A driver's id and name are the same DriverName string.
 */

export const DRIVER_NAMES = [
  "Dez",
  "Devin",
  "Payne",
  "Rod",
  "Jalen",
  "Lateef",
] as const;

export type DriverName = (typeof DRIVER_NAMES)[number];

export const ORDER_STATUSES = [
  "received",
  "waiting",
  "assigned",
  "accepted",
  "picked_up",
  "delivered",
  "dispatch_failed",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const WAKE_EVENTS = [
  "order.placed",
  "order.reassign",
  "delivery.updated",
] as const;

export type WakeEvent = (typeof WAKE_EVENTS)[number];

/** Statuses an ops action can ask Fredi to confirm. */
export const REQUESTED_STATUSES = ["accepted", "picked_up", "delivered"] as const;

export type RequestedStatus = (typeof REQUESTED_STATUSES)[number];

export type MenuSize = {
  id: string;
  name: string;
  price: number;
};

export type MenuTopping = {
  id: string;
  name: string;
  price: number;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  sizes: MenuSize[];
  toppings: MenuTopping[];
};

/** Topping snapshot stored on a placed order. */
export type OrderTopping = {
  id: string;
  name: string;
  price: number;
};

export type OrderItem = {
  menuItemId: string;
  name: string;
  sizeId: string;
  sizeName: string;
  toppings: OrderTopping[];
  quantity: number;
  /** Price for one item, size plus toppings. */
  unitPrice: number;
};

export const FULFILLMENTS = ["delivery", "pickup"] as const;

export type Fulfillment = (typeof FULFILLMENTS)[number];

export type WakeOrder = {
  id: string;
  customer: string;
  address: string;
  items: OrderItem[];
  notes: string;
  status: OrderStatus;
  driverId: DriverName | null;
};

/** Stored order. Same fields Fredi sees, plus timestamps and tracking fields. */
export type Order = WakeOrder & {
  /** Short public code customers can search, e.g. F7K2M9. */
  orderNumber: string;
  fulfillment: Fulfillment;
  customerLat: number | null;
  customerLng: number | null;
  /** Set when status becomes picked_up (delivery travel clock). */
  pickedUpAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Persisted driver. id and name are the same DriverName. */
export type Driver = {
  [Name in DriverName]: {
    id: Name;
    name: Name;
    available: boolean;
  };
}[DriverName];

/** Driver row sent to Fredi. id and name are the same DriverName. */
export type AvailableDriver = {
  [Name in DriverName]: {
    id: Name;
    name: Name;
    available: boolean;
    /** Orders in assigned, accepted, or picked_up for this driver. */
    activeOrderCount: number;
  };
}[DriverName];

type WakeFields = {
  order: WakeOrder;
  availableDrivers: AvailableDriver[];
  callback_url: string;
  callback_secret: string;
};

export type DispatchWake = WakeFields & {
  event: "order.placed" | "order.reassign";
};

export type DeliveryUpdatedWake = WakeFields & {
  event: "delivery.updated";
  requestedStatus: RequestedStatus;
};

/** requestedStatus is present only when event is delivery.updated. */
export type WakePayload = DispatchWake | DeliveryUpdatedWake;

export type AssignCallback = {
  action: "assign";
  orderId: string;
  driverId: DriverName;
  reason: string;
};

export type WaitCallback = {
  action: "wait";
  orderId: string;
  reason: string;
};

export type StatusCallback = {
  action: "status";
  orderId: string;
  status: RequestedStatus;
  reason: string;
};

export type CallbackPayload = AssignCallback | WaitCallback | StatusCallback;

/**
 * One ops-log row. Wake rows record the outbound POST.
 * Callback rows record Fredi's decision. Secrets stay out of this log.
 */
export type EventLogEntry =
  | {
      id: string;
      at: string;
      kind: "wake";
      orderId: string;
      event: WakeEvent;
      ok: boolean;
      detail: string;
    }
  | {
      id: string;
      at: string;
      kind: "callback";
      orderId: string;
      action: CallbackPayload["action"];
      ok: boolean;
      detail: string;
    };

/** JSON shape of data/store.json. activeOrderCount is computed when read. */
export type StoreData = {
  menu: MenuItem[];
  drivers: Driver[];
  orders: Order[];
  events: EventLogEntry[];
};

/** One line in the customer cart, sent to POST /api/orders. */
export type PlaceOrderItem = {
  menuItemId: string;
  sizeId: string;
  toppingIds: string[];
  quantity: number;
};

/** Body of POST /api/orders. */
export type PlaceOrderRequest = {
  customer: string;
  /** Required for delivery. Ignored for pickup (store address is used). */
  address: string;
  notes: string;
  items: PlaceOrderItem[];
  fulfillment: Fulfillment;
};

/**
 * Body of POST /api/orders/:id/events.
 * accept, picked_up, and delivered wake Fredi with delivery.updated.
 * reassign wakes Fredi with order.reassign.
 * The order status changes when the matching callback arrives.
 */
export type OpsOrderEvent =
  | { action: "accept" }
  | { action: "picked_up" }
  | { action: "delivered" }
  | { action: "reassign" };

/** Body of POST /api/drivers. Updates availability and does not wake Fredi. */
export type DriverAvailabilityRequest = {
  driverId: DriverName;
  available: boolean;
};

/** Body of GET /api/orders. */
export type ShopSnapshot = {
  menu: MenuItem[];
  orders: Order[];
  drivers: AvailableDriver[];
  events: EventLogEntry[];
};
