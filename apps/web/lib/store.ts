/**
 * Shop store. Locally it is memory flushed to data/store.json.
 * When DATABASE_URL is set, the same document is one Postgres row.
 * activeOrderCount is counted when a snapshot or wake is built.
 * Wake failures are stored here as status dispatch_failed and a wake log row.
 * Customer access tokens are stored only as hashes.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Pool, type PoolClient } from "pg";
import {
  isOnShift,
  minutesOfDate,
  openingWeeks,
  parseScheduleSave,
  weekdayOf,
  type SavedWeek,
  type ScheduleView,
} from "./schedule";
import { STORE_ADDRESS, STORE_LOCATION, validateDeliveryAddress } from "./geo";
import { isStoreOpen, storeClosedMessage } from "./hours";
import { resolveToppingId } from "./toppings";
import {
  buildCustomerTracking,
  estimateTotalOrderMinutes,
  type CustomerTracking,
} from "./tracking";
import {
  DRIVER_NAMES,
  type AvailableDriver,
  type CallbackPayload,
  type Driver,
  type DriverName,
  type EventLogEntry,
  type Fulfillment,
  type MenuItem,
  type MenuSize,
  type MenuTopping,
  type Order,
  type OrderItem,
  type OrderStatus,
  type OrderTopping,
  type PlaceOrderItem,
  type RequestedStatus,
  type ShopSnapshot,
  type WakeEvent,
  type WakeOrder,
} from "./types";

const ACTIVE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "assigned",
  "accepted",
  "picked_up",
]);

const STATUS_BEFORE: Record<RequestedStatus, OrderStatus> = {
  accepted: "assigned",
  picked_up: "accepted",
  delivered: "picked_up",
};

type OrderKey = {
  orderId: string;
  tokenHash: string;
};

type StoreData = {
  menu: MenuItem[];
  drivers: Driver[];
  orders: Order[];
  events: EventLogEntry[];
  schedules: SavedWeek[];
  orderKeys: OrderKey[];
};

const ORDER_HOUR_LIMIT = 40;
const ORDER_STORE_LIMIT = 2000;
const DUMMY_TOKEN_HASH = createHash("sha256").update("no-such-order").digest("hex");

const currentStore = new AsyncLocalStorage<StoreData>();
let pool: Pool | null = null;

export type PendingWake =
  | { event: "order.placed" | "order.reassign" }
  | { event: "delivery.updated"; requestedStatus: RequestedStatus };

export type StoreFailure = { ok: false; status: number; error: string };

export type CallbackResult = {
  status: number;
  body: { ok: true } | { error: string };
};

type WakeRecord = {
  orderId: string;
  event: WakeEvent;
  ok: boolean;
  detail: string;
  statusAtSend: OrderStatus | null;
};

let memory: StoreData | null = null;

const storePath = resolveStorePath();

function resolveStorePath(): string {
  const cwd = process.cwd();
  const nested = path.join(cwd, "apps", "web");
  const root = existsSync(path.join(cwd, "lib", "types.ts"))
    ? cwd
    : existsSync(path.join(nested, "lib", "types.ts"))
      ? nested
      : cwd;
  return path.join(root, "data", "store.json");
}

function nowIso(): string {
  return new Date().toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isDriverName(value: string): value is DriverName {
  return (DRIVER_NAMES as readonly string[]).includes(value);
}

function isRequestedStatus(value: string): value is RequestedStatus {
  return value === "accepted" || value === "picked_up" || value === "delivered";
}

function databaseUrl(): string {
  return (process.env.DATABASE_URL ?? "").trim();
}

function getPool(): Pool {
  const connectionString = databaseUrl();
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  pool ??= new Pool({ connectionString, max: 3 });
  return pool;
}

function withStore<T>(fn: () => T): Promise<T> {
  if (currentStore.getStore()) return Promise.resolve(fn());
  if (databaseUrl()) return withDatabase(fn);
  return withFile(fn);
}

async function withFile<T>(fn: () => T): Promise<T> {
  const data = readDisk();
  const result = currentStore.run(data, fn);
  writeFileStore(data);
  memory = data;
  return result;
}

async function withDatabase<T>(fn: () => T): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const data = await readDatabase(client);
    const result = currentStore.run(data, fn);
    await client.query("UPDATE shop SET data = $1::jsonb WHERE id = 1", [JSON.stringify(data)]);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    const message = error instanceof Error ? error.message : "Shop store failed.";
    console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted]"));
    throw error;
  } finally {
    client.release();
  }
}

async function readDatabase(client: PoolClient): Promise<StoreData> {
  const found = await client.query("SELECT data FROM shop WHERE id = 1 FOR UPDATE");
  if (found.rowCount === 0) {
    const data = seed();
    await client.query("INSERT INTO shop (id, data) VALUES (1, $1::jsonb)", [JSON.stringify(data)]);
    return data;
  }
  const raw: unknown = found.rows[0]?.data;
  if (!isStoreData(raw)) throw new Error("Shop database is not a shop store.");
  return normalize(raw);
}

function readDisk(): StoreData {
  if (memory) return memory;
  if (existsSync(storePath)) {
    const raw = readFileSync(storePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isStoreData(parsed)) {
      throw new Error("data/store.json is not a shop store.");
    }
    memory = normalize(parsed);
    return memory;
  }
  memory = seed();
  return memory;
}

function load(): StoreData {
  const data = currentStore.getStore();
  if (!data) throw new Error("Shop store is not open.");
  ensureMenu(data);
  return data;
}

/** The catalog lives in code. Refresh a saved store without touching orders. */
function ensureMenu(data: StoreData): void {
  const next = seedMenu();
  if (JSON.stringify(data.menu) === JSON.stringify(next)) return;
  data.menu = next;
  save(data);
}

function isStoreData(value: unknown): value is StoreData {
  if (!isRecord(value)) return false;
  if (
    !Array.isArray(value.menu) ||
    !Array.isArray(value.drivers) ||
    !Array.isArray(value.orders) ||
    !Array.isArray(value.events)
  ) {
    return false;
  }
  return value.schedules === undefined || Array.isArray(value.schedules);
}

function normalize(data: StoreData): StoreData {
  const savedWeeks = sanitizeSchedules(data.schedules);
  data.schedules = savedWeeks.length > 0 ? savedWeeks : openingWeeks();
  data.orderKeys = sanitizeOrderKeys(data.orderKeys);
  data.orders = data.orders.map((order) => normalizeOrder(order));
  return data;
}

function normalizeOrder(order: Order): Order {
  const raw = order as Order & {
    orderNumber?: unknown;
    fulfillment?: unknown;
    customerLat?: unknown;
    customerLng?: unknown;
    pickedUpAt?: unknown;
  };
  const fulfillment: Fulfillment = raw.fulfillment === "pickup" ? "pickup" : "delivery";
  const orderNumber =
    typeof raw.orderNumber === "string" && /^F[A-Z0-9]{5}$/.test(raw.orderNumber)
      ? raw.orderNumber
      : orderNumberFromId(order.id);
  const customerLat =
    typeof raw.customerLat === "number" && Number.isFinite(raw.customerLat) ? raw.customerLat : null;
  const customerLng =
    typeof raw.customerLng === "number" && Number.isFinite(raw.customerLng) ? raw.customerLng : null;
  const pickedUpAt =
    typeof raw.pickedUpAt === "string" && raw.pickedUpAt.length > 0
      ? raw.pickedUpAt
      : order.status === "picked_up" || order.status === "delivered"
        ? order.updatedAt
        : null;
  return {
    ...order,
    orderNumber,
    fulfillment,
    customerLat,
    customerLng,
    pickedUpAt,
  };
}

function orderNumberFromId(id: string): string {
  const hex = id.replace(/-/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "0");
  return `F${(hex.slice(0, 5) || "00000").padEnd(5, "0")}`;
}

function nextOrderNumber(orders: Order[]): string {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const suffix = randomBytes(4).toString("hex").toUpperCase().replace(/[^A-Z0-9]/g, "A").slice(0, 5);
    const candidate = `F${suffix.padEnd(5, "0")}`;
    if (!orders.some((order) => order.orderNumber === candidate)) return candidate;
  }
  return orderNumberFromId(randomUUID());
}

function sanitizeOrderKeys(value: unknown): OrderKey[] {
  if (!Array.isArray(value)) return [];
  const keys: OrderKey[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    if (typeof entry.orderId !== "string" || typeof entry.tokenHash !== "string") continue;
    if (entry.orderId.length === 0 || entry.orderId.length > 80) continue;
    if (!/^[a-f0-9]{64}$/.test(entry.tokenHash)) continue;
    keys.push({ orderId: entry.orderId, tokenHash: entry.tokenHash });
  }
  return keys;
}

function sanitizeSchedules(value: unknown): SavedWeek[] {
  if (!Array.isArray(value)) return [];
  const byDriver = new Map<DriverName, SavedWeek>();
  for (const entry of value) {
    const parsed = parseScheduleSave(entry);
    if (!parsed.ok) continue;
    byDriver.set(parsed.driverId, { driverId: parsed.driverId, shifts: parsed.shifts });
  }
  return DRIVER_NAMES.flatMap((name) => {
    const week = byDriver.get(name);
    return week ? [week] : [];
  });
}

function save(_data: StoreData): void {
  // The open file or database transaction writes the store when it finishes.
}

function writeFileStore(data: StoreData): void {
  mkdirSync(path.dirname(storePath), { recursive: true });
  writeFileSync(storePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function seed(): StoreData {
  return {
    menu: seedMenu(),
    drivers: seedDrivers(),
    orders: [],
    events: [],
    schedules: openingWeeks(),
    orderKeys: [],
  };
}

function seedMenu(): MenuItem[] {
  const extras = pizzaToppings();
  return [
    pizza("cheese", "Cheese", "Tomato sauce and mozzarella.", sizes(10, 13, 16), extras, []),
    pizza("pepperoni", "Pepperoni", "Cheese pie with a layer of pepperoni.", sizes(12, 15, 18), extras, ["pepperoni"]),
    pizza("sausage", "Sausage", "Sausage, peppers, and onions.", sizes(13, 16, 19), extras, ["sausage", "peppers", "onions"]),
    pizza("garden", "Garden", "Peppers, onions, and mushrooms on a cheese pie.", sizes(12, 15, 18), extras, ["peppers", "onions", "mushrooms"]),
    pizza("margherita", "Margherita", "Fresh mozzarella, basil, and olive oil.", sizes(13, 16, 19), extras, ["basil"]),
    pizza("meat", "Meat", "Pepperoni, sausage, and bacon.", sizes(14, 17, 21), extras, ["pepperoni", "sausage", "bacon"]),
    pizza("hawaiian", "Hawaiian", "Ham and pineapple.", sizes(13, 16, 19), extras, ["ham", "pineapple"]),
    pizza("white", "White", "Ricotta, mozzarella, and roasted garlic. No tomato sauce.", sizes(13, 16, 20), extras, ["garlic"]),
    pizza("bbq-chicken", "BBQ chicken", "Chicken, red onion, and barbecue sauce.", sizes(14, 17, 21), extras, ["chicken", "onions"]),
    pizza("mushroom", "Mushroom", "Roasted mushrooms and mozzarella.", sizes(12, 15, 18), extras, ["mushrooms"]),
    item(
      "side-knots",
      "Garlic knots",
      "Warm knots tossed with garlic butter.",
      [
        { id: "half", name: "Half dozen", price: 6 },
        { id: "dozen", name: "Dozen", price: 10 },
      ],
      [{ id: "cheese", name: "Extra cheese", price: 1.5 }],
    ),
    item(
      "side-bread",
      "Cheesy bread",
      "Breadsticks covered in mozzarella.",
      [
        { id: "small", name: "Small", price: 7 },
        { id: "large", name: "Large", price: 11 },
      ],
      [],
    ),
    item(
      "side-wings",
      "Wings",
      "Crispy wings. Pick a sauce.",
      [
        { id: "6", name: "6 pieces", price: 9 },
        { id: "12", name: "12 pieces", price: 16 },
        { id: "18", name: "18 pieces", price: 22 },
      ],
      [
        { id: "buffalo", name: "Buffalo", price: 0 },
        { id: "bbq", name: "BBQ", price: 0 },
        { id: "garlic", name: "Garlic parmesan", price: 0 },
      ],
    ),
    item(
      "side-salad",
      "House salad",
      "Greens, tomato, and onion.",
      [
        { id: "side", name: "Side", price: 5 },
        { id: "entree", name: "Entrée", price: 9 },
      ],
      [{ id: "chicken", name: "Grilled chicken", price: 3 }],
    ),
    item(
      "drink-soda",
      "Soda",
      "Coke, Sprite, or the shop soda. Say which in the notes.",
      [
        { id: "can", name: "Can", price: 2 },
        { id: "bottle", name: "2 liter", price: 3.5 },
      ],
      [],
    ),
    item(
      "drink-water",
      "Water",
      "A cold bottle.",
      [{ id: "bottle", name: "Bottle", price: 1.5 }],
      [],
    ),
  ];
}

function pizza(
  id: string,
  name: string,
  description: string,
  pizzaSizes: MenuSize[],
  pieToppings: MenuTopping[],
  includedIds: string[],
): MenuItem {
  const included = new Set(includedIds);
  return item(
    id,
    name,
    description,
    pizzaSizes,
    pieToppings.map((topping) =>
      included.has(topping.id) ? { ...topping, id: `in:${topping.id}` } : topping,
    ),
  );
}

function item(
  id: string,
  name: string,
  description: string,
  itemSizes: MenuSize[],
  itemToppings: MenuTopping[],
): MenuItem {
  return {
    id,
    name,
    description,
    sizes: itemSizes,
    toppings: itemToppings,
  };
}

function sizes(small: number, medium: number, large: number): MenuSize[] {
  return [
    { id: "small", name: "Small", price: small },
    { id: "medium", name: "Medium", price: medium },
    { id: "large", name: "Large", price: large },
  ];
}

function pizzaToppings(): MenuTopping[] {
  return [
    { id: "pepperoni", name: "Pepperoni", price: 2 },
    { id: "sausage", name: "Sausage", price: 2 },
    { id: "bacon", name: "Bacon", price: 2.5 },
    { id: "ham", name: "Ham", price: 2 },
    { id: "chicken", name: "Chicken", price: 3 },
    { id: "mushrooms", name: "Mushrooms", price: 1.5 },
    { id: "onions", name: "Onions", price: 1 },
    { id: "peppers", name: "Peppers", price: 1 },
    { id: "olives", name: "Olives", price: 1.5 },
    { id: "jalapenos", name: "Jalapeños", price: 1 },
    { id: "basil", name: "Basil", price: 1.5 },
    { id: "pineapple", name: "Pineapple", price: 1.5 },
    { id: "spinach", name: "Spinach", price: 1.5 },
    { id: "extra-cheese", name: "Extra cheese", price: 1.5 },
    { id: "garlic", name: "Garlic", price: 1 },
  ];
}

function seedDrivers(): Driver[] {
  return [
    { id: "Dez", name: "Dez", available: true },
    { id: "Devin", name: "Devin", available: true },
    { id: "Payne", name: "Payne", available: true },
    { id: "Rod", name: "Rod", available: true },
    { id: "Jalen", name: "Jalen", available: true },
    { id: "Lateef", name: "Lateef", available: true },
  ];
}

function countActive(driverId: DriverName, orders: Order[]): number {
  return orders.filter(
    (order) => order.driverId === driverId && ACTIVE_STATUSES.has(order.status),
  ).length;
}

function effectiveAvailable(driver: Driver, schedules: SavedWeek[], now: Date): boolean {
  const week = schedules.find((item) => item.driverId === driver.id);
  if (!week) return driver.available;
  return isOnShift(week.shifts, now);
}

function toAvailableDriver(
  driver: Driver,
  orders: Order[],
  schedules: SavedWeek[],
  now: Date,
): AvailableDriver {
  const activeOrderCount = countActive(driver.id, orders);
  const available = effectiveAvailable(driver, schedules, now);
  switch (driver.id) {
    case "Dez":
      return { id: "Dez", name: "Dez", available, activeOrderCount };
    case "Devin":
      return { id: "Devin", name: "Devin", available, activeOrderCount };
    case "Payne":
      return { id: "Payne", name: "Payne", available, activeOrderCount };
    case "Rod":
      return { id: "Rod", name: "Rod", available, activeOrderCount };
    case "Jalen":
      return { id: "Jalen", name: "Jalen", available, activeOrderCount };
    case "Lateef":
      return { id: "Lateef", name: "Lateef", available, activeOrderCount };
  }
}

function toWakeOrder(order: Order): WakeOrder {
  return {
    id: order.id,
    customer: order.customer,
    address: order.address,
    items: order.items,
    notes: order.notes,
    status: order.status,
    driverId: order.driverId,
  };
}

export function getSnapshot(): Promise<ShopSnapshot> {
  return withStore(() => {
    const data = load();
    const now = new Date();
    return {
      menu: data.menu,
      orders: data.orders,
      drivers: data.drivers.map((driver) => toAvailableDriver(driver, data.orders, data.schedules, now)),
      events: data.events,
    };
  });
}

export function getMenu(): Promise<MenuItem[]> {
  return withStore(() => load().menu);
}

export type CheckoutEtaEstimate = {
  cookEtaMinutes: number;
  travelEtaMinutes: number | null;
  totalMinutes: number;
};

/**
 * Pre-place estimate: kitchen queue cook time + travel when a delivery point is known.
 */
export function estimateCheckoutEta(
  fulfillment: Fulfillment,
  customer: { lat: number; lng: number } | null,
): Promise<CheckoutEtaEstimate> {
  return withStore(() => {
    const data = load();
    return estimateTotalOrderMinutes(data.orders, fulfillment, customer);
  });
}

function findOrder(orderId: string): Order | null {
  return load().orders.find((order) => order.id === orderId) ?? null;
}

export function getOrder(orderId: string): Promise<Order | null> {
  return withStore(() => findOrder(orderId));
}

export function readCustomerOrder(
  orderId: string,
  token: string,
): Promise<{ order: CustomerTracking; detail: string | null } | null> {
  return withStore(() => {
    const data = load();
    const order = findOrder(orderId);
    const stored = data.orderKeys.find((key) => key.orderId === orderId)?.tokenHash ?? DUMMY_TOKEN_HASH;
    const match = tokenMatches(stored, token);
    if (!order || !match) return null;
    return {
      order: buildCustomerTracking(order, data.orders),
      detail: customerFailureDetail(data, order),
    };
  });
}

/** Public lookup by short order number. No access token required. */
export function readOrderByNumber(
  orderNumber: string,
): Promise<{ order: CustomerTracking; detail: string | null } | null> {
  return withStore(() => {
    const data = load();
    const normalized = orderNumber.trim().toUpperCase();
    if (!/^F[A-Z0-9]{5}$/.test(normalized)) return null;
    const order = data.orders.find((item) => item.orderNumber === normalized) ?? null;
    if (!order) return null;
    return {
      order: buildCustomerTracking(order, data.orders),
      detail: customerFailureDetail(data, order),
    };
  });
}

export function getWakeContext(orderId: string): Promise<{
  order: WakeOrder;
  availableDrivers: AvailableDriver[];
  status: OrderStatus;
} | null> {
  return withStore(() => {
    const data = load();
    const order = data.orders.find((item) => item.id === orderId);
    if (!order) return null;
    return {
      order: structuredClone(toWakeOrder(order)),
      availableDrivers: data.drivers.map((driver) =>
        toAvailableDriver(driver, data.orders, data.schedules, new Date()),
      ),
      status: order.status,
    };
  });
}

export async function placeOrder(
  body: unknown,
): Promise<
  | { ok: true; order: CustomerTracking; accessToken: string }
  | { ok: false; error: string }
> {
  if (!isStoreOpen()) {
    return { ok: false, error: storeClosedMessage() };
  }

  const parsed = parsePlaceOrder(body);
  if ("error" in parsed) return { ok: false, error: parsed.error };

  let address = parsed.address;
  let customerLat: number | null = null;
  let customerLng: number | null = null;

  if (parsed.fulfillment === "pickup") {
    address = STORE_ADDRESS;
    customerLat = STORE_LOCATION.lat;
    customerLng = STORE_LOCATION.lng;
  } else {
    const checked = await validateDeliveryAddress(parsed.address);
    if (!checked.ok) return { ok: false, error: checked.error };
    customerLat = checked.point.lat;
    customerLng = checked.point.lng;
  }

  return withStore(() => {
    const data = load();
    if (data.orders.length >= ORDER_STORE_LIMIT || recentOrderCount(data) >= ORDER_HOUR_LIMIT) {
      return { ok: false, error: "The shop is busy. Try again in a little while." };
    }

    const built = buildItems(data.menu, parsed.items);
    if ("error" in built) return { ok: false, error: built.error };

    const timestamp = nowIso();
    const order: Order = {
      id: randomUUID(),
      orderNumber: nextOrderNumber(data.orders),
      customer: parsed.customer,
      address,
      fulfillment: parsed.fulfillment,
      customerLat,
      customerLng,
      pickedUpAt: null,
      items: built.items,
      notes: parsed.notes,
      status: "received",
      driverId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const accessToken = randomBytes(32).toString("base64url");
    data.orders.push(order);
    data.orderKeys.push({ orderId: order.id, tokenHash: hashToken(accessToken) });
    save(data);
    return {
      ok: true,
      order: buildCustomerTracking(order, data.orders),
      accessToken,
    };
  });
}

function recentOrderCount(data: StoreData): number {
  const hourAgo = Date.now() - 60 * 60 * 1000;
  return data.orders.filter((order) => {
    const created = Date.parse(order.createdAt);
    return Number.isFinite(created) && created >= hourAgo;
  }).length;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function tokenMatches(storedHash: string, token: string): boolean {
  const given = hashToken(token);
  const left = Buffer.from(storedHash);
  const right = Buffer.from(given);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function customerFailureDetail(data: StoreData, order: Order): string | null {
  if (order.status !== "dispatch_failed") return null;
  for (let index = data.events.length - 1; index >= 0; index -= 1) {
    const event = data.events[index];
    if (!event || event.orderId !== order.id || event.kind !== "wake" || event.ok) continue;
    if (event.detail.trim()) return event.detail;
  }
  return null;
}

function parsePlaceOrder(
  body: unknown,
):
  | {
      customer: string;
      address: string;
      notes: string;
      items: PlaceOrderItem[];
      fulfillment: Fulfillment;
    }
  | { error: string } {
  if (!isRecord(body)) return { error: "Expected an order." };
  if (typeof body.customer !== "string" || body.customer.trim().length === 0 || body.customer.trim().length > 80) {
    return { error: "Customer name is required." };
  }

  const fulfillment: Fulfillment =
    body.fulfillment === "pickup" ? "pickup" : body.fulfillment === "delivery" ? "delivery" : "delivery";
  if (body.fulfillment !== undefined && body.fulfillment !== "pickup" && body.fulfillment !== "delivery") {
    return { error: "Choose delivery or pickup." };
  }

  const addressRaw = typeof body.address === "string" ? body.address.trim() : "";
  if (fulfillment === "delivery") {
    if (addressRaw.length === 0 || addressRaw.length > 240) {
      return { error: "Delivery address is required." };
    }
  } else if (addressRaw.length > 240) {
    return { error: "Address is too long." };
  }

  if (body.notes !== undefined && body.notes !== null && typeof body.notes !== "string") {
    return { error: "Notes must be text." };
  }
  if (typeof body.notes === "string" && body.notes.trim().length > 400) {
    return { error: "Notes are too long." };
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 8) {
    return { error: "Add at least one pizza." };
  }

  const items: PlaceOrderItem[] = [];
  for (const item of body.items) {
    const parsed = parsePlaceItem(item);
    if ("error" in parsed) return parsed;
    items.push(parsed.item);
  }

  return {
    customer: body.customer.trim(),
    address: addressRaw,
    notes: typeof body.notes === "string" ? body.notes.trim() : "",
    items,
    fulfillment,
  };
}

function parsePlaceItem(value: unknown): { item: PlaceOrderItem } | { error: string } {
  if (!isRecord(value)) return { error: "Each item must be an object." };
  if (typeof value.menuItemId !== "string" || value.menuItemId.length === 0 || value.menuItemId.length > 64) {
    return { error: "Unknown menu item." };
  }
  if (typeof value.sizeId !== "string" || value.sizeId.length === 0 || value.sizeId.length > 64) {
    return { error: "Unknown size." };
  }
  if (
    !Array.isArray(value.toppingIds) ||
    value.toppingIds.length > 12 ||
    value.toppingIds.some((id) => typeof id !== "string" || id.length > 64)
  ) {
    return { error: "Toppings must be a list." };
  }
  if (!Number.isInteger(value.quantity) || (value.quantity as number) < 1 || (value.quantity as number) > 10) {
    return { error: "Quantity must be a positive whole number." };
  }
  return {
    item: {
      menuItemId: value.menuItemId,
      sizeId: value.sizeId,
      toppingIds: value.toppingIds as string[],
      quantity: value.quantity as number,
    },
  };
}

function buildItems(
  menu: MenuItem[],
  items: PlaceOrderItem[],
): { items: OrderItem[] } | { error: string } {
  const built: OrderItem[] = [];
  for (const item of items) {
    const menuItem = menu.find((entry) => entry.id === item.menuItemId);
    if (!menuItem) return { error: "Unknown menu item." };
    const size = menuItem.sizes.find((entry) => entry.id === item.sizeId);
    if (!size) return { error: "Unknown size." };

    const seen = new Set<string>();
    const chosen: OrderTopping[] = [];
    for (const toppingId of item.toppingIds) {
      const resolved = resolveToppingId(menuItem.toppings, toppingId);
      if ("error" in resolved) return { error: resolved.error };
      if (seen.has(resolved.baseId)) return { error: "A topping was listed twice." };
      seen.add(resolved.baseId);
      chosen.push(resolved.topping);
    }

    const unitPrice = roundMoney(
      size.price + chosen.reduce((sum, topping) => sum + topping.price, 0),
    );
    built.push({
      menuItemId: menuItem.id,
      name: menuItem.name,
      sizeId: size.id,
      sizeName: size.name,
      toppings: chosen,
      quantity: item.quantity,
      unitPrice,
    });
  }
  return { items: built };
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function setDriverAvailability(
  body: unknown,
): Promise<{ ok: true; driver: AvailableDriver } | { ok: false; error: string }> {
  return withStore(() => {
    if (!isRecord(body) || typeof body.driverId !== "string" || !isDriverName(body.driverId)) {
      return { ok: false, error: "Unknown driver." };
    }
    if (typeof body.available !== "boolean") {
      return { ok: false, error: "Available must be true or false." };
    }

    const data = load();
    const driver = data.drivers.find((item) => item.id === body.driverId);
    if (!driver) return { ok: false, error: "Unknown driver." };
    driver.available = body.available;
    save(data);
    return { ok: true, driver: toAvailableDriver(driver, data.orders, data.schedules, new Date()) };
  });
}

/** Replaces one driver's week. Does not wake Fredi. Saved hours win over the stored flag. */
export function setDriverSchedule(
  body: unknown,
): Promise<{ ok: true; view: ScheduleView } | { ok: false; error: string }> {
  return withStore(() => {
    const parsed = parseScheduleSave(body);
    if (!parsed.ok) return parsed;

    const data = load();
    const driver = data.drivers.find((item) => item.id === parsed.driverId);
    if (!driver) return { ok: false, error: "Unknown driver." };

    const now = new Date();
    data.schedules = [
      ...data.schedules.filter((week) => week.driverId !== parsed.driverId),
      { driverId: parsed.driverId, shifts: parsed.shifts },
    ];
    driver.available = isOnShift(parsed.shifts, now);
    save(data);
    return { ok: true, view: scheduleView(data, now) };
  });
}

export function getScheduleView(): Promise<ScheduleView> {
  return withStore(() => scheduleView(load(), new Date()));
}

function scheduleView(data: StoreData, now: Date): ScheduleView {
  return {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    now: now.toISOString(),
    today: weekdayOf(now),
    minutes: minutesOfDate(now),
    drivers: DRIVER_NAMES.map((driverId) => {
      const saved = data.schedules.find((week) => week.driverId === driverId);
      return {
        driverId,
        fromSchedule: Boolean(saved),
        shifts: saved ? saved.shifts.map((shift) => ({ ...shift })) : [],
      };
    }),
  };
}

export function retryRequest(
  orderId: string,
): Promise<{ ok: true; event: "order.placed" | "order.reassign" } | StoreFailure> {
  return withStore(() => retryRequestInStore(orderId));
}

function retryRequestInStore(
  orderId: string,
): { ok: true; event: "order.placed" | "order.reassign" } | StoreFailure {
  const order = findOrder(orderId);
  if (!order) return { ok: false, status: 404, error: "Unknown order." };
  if (order.status !== "dispatch_failed" && order.status !== "waiting") {
    return {
      ok: false,
      status: 409,
      error: "Retry is only for waiting or dispatch failed orders.",
    };
  }
  return { ok: true, event: order.driverId ? "order.reassign" : "order.placed" };
}

export function opsRequest(
  orderId: string,
  body: unknown,
): Promise<{ ok: true; wake: PendingWake } | StoreFailure> {
  return withStore(() => opsRequestInStore(orderId, body));
}

function opsRequestInStore(orderId: string, body: unknown): { ok: true; wake: PendingWake } | StoreFailure {
  const order = findOrder(orderId);
  if (!order) return { ok: false, status: 404, error: "Unknown order." };

  const action = isRecord(body) ? body.action : undefined;
  if (
    action !== "accept" &&
    action !== "picked_up" &&
    action !== "delivered" &&
    action !== "reassign"
  ) {
    return { ok: false, status: 400, error: "Unknown order action." };
  }

  if (action === "reassign") {
    if (order.driverId === null || !ACTIVE_STATUSES.has(order.status)) {
      return {
        ok: false,
        status: 409,
        error: "Reassign is only for orders that already have a driver.",
      };
    }
    return { ok: true, wake: { event: "order.reassign" } };
  }

  const required = action === "accept" ? "assigned" : action === "picked_up" ? "accepted" : "picked_up";
  const requestedStatus: RequestedStatus =
    action === "accept" ? "accepted" : action === "picked_up" ? "picked_up" : "delivered";
  if (order.status !== required) {
    const label = action === "accept" ? "Accept" : action === "picked_up" ? "Picked up" : "Delivered";
    return {
      ok: false,
      status: 409,
      error: `${label} is only the next step after ${required.replaceAll("_", " ")}.`,
    };
  }

  // Advance locally so /ops updates on one click; Fredi is still woken to sync.
  const data = load();
  const live = data.orders.find((item) => item.id === orderId);
  if (!live || live.status !== required) {
    return {
      ok: false,
      status: 409,
      error: "Order status changed. Refresh and try again.",
    };
  }
  live.status = requestedStatus;
  live.updatedAt = nowIso();
  if (requestedStatus === "picked_up" && !live.pickedUpAt) {
    live.pickedUpAt = live.updatedAt;
  }
  save(data);

  return { ok: true, wake: { event: "delivery.updated", requestedStatus } };
}

/**
 * Stores the outbound wake. A failed HTTP wake sets dispatch_failed when the
 * order is still in the status it had when the wake was sent.
 * A successful wake does not pick a driver. Delivery accept / picked_up /
 * delivered are already advanced by opsRequest before the wake runs.
 */
export function recordWakeResult(input: WakeRecord): Promise<EventLogEntry> {
  return withStore(() => recordWakeResultInStore(input));
}

function recordWakeResultInStore(input: WakeRecord): EventLogEntry {
  const data = load();
  const order = data.orders.find((item) => item.id === input.orderId);

  if (
    order &&
    !input.ok &&
    input.statusAtSend !== null &&
    order.status === input.statusAtSend &&
    order.status !== "dispatch_failed"
  ) {
    order.status = "dispatch_failed";
    order.updatedAt = nowIso();
  }

  const entry: EventLogEntry = {
    id: randomUUID(),
    at: nowIso(),
    kind: "wake",
    orderId: input.orderId,
    event: input.event,
    ok: input.ok,
    detail: publicDetail(input.detail),
  };
  data.events.push(entry);
  save(data);
  console.log(JSON.stringify(entry));
  return entry;
}

export function recordUnauthorizedCallback(body: unknown): Promise<void> {
  return withStore(() => {
    recordUnauthorizedCallbackInStore(body);
  });
}

function recordUnauthorizedCallbackInStore(body: unknown): void {
  if (!isRecord(body)) return;
  const action = body.action;
  if (action !== "assign" && action !== "wait" && action !== "status") return;
  const orderId =
    typeof body.orderId === "string" && body.orderId.trim().length > 0
      ? body.orderId.slice(0, 200)
      : "unknown";
  appendCallback(load(), {
    orderId,
    action,
    ok: false,
    detail: "Rejected callback: bad secret.",
  });
}

export function handleCallback(body: unknown): Promise<CallbackResult> {
  return withStore(() => handleCallbackInStore(body));
}

function handleCallbackInStore(body: unknown): CallbackResult {
  const data = load();
  const parsed = parseCallback(body);
  if (!parsed.ok) {
    if (parsed.action) {
      appendCallback(data, {
        orderId: parsed.orderId,
        action: parsed.action,
        ok: false,
        detail: publicDetail(parsed.error),
      });
    }
    return { status: parsed.status, body: { error: parsed.error } };
  }

  const payload = parsed.payload;
  const order = data.orders.find((item) => item.id === payload.orderId);
  if (!order) {
    return rejectCallback(data, payload.orderId, payload.action, 404, "Rejected callback: unknown order.");
  }

  if (payload.action === "assign") {
    return applyAssign(data, order, payload);
  }
  if (payload.action === "wait") {
    order.status = "waiting";
    order.updatedAt = nowIso();
    appendCallback(data, {
      orderId: order.id,
      action: "wait",
      ok: true,
      detail: withReason("Waiting.", payload.reason),
    });
    return { status: 200, body: { ok: true } };
  }

  return applyStatus(data, order, payload);
}

function applyAssign(data: StoreData, order: Order, payload: LooseAssign): CallbackResult {
  if (!isDriverName(payload.driverId)) {
    return rejectCallback(
      data,
      order.id,
      "assign",
      400,
      withReason("Rejected callback: unknown driver.", payload.reason),
    );
  }
  const driverId = payload.driverId;
  const driver = data.drivers.find((item) => item.id === driverId);
  if (!driver) {
    return rejectCallback(
      data,
      order.id,
      "assign",
      400,
      withReason("Rejected callback: unknown driver.", payload.reason),
    );
  }
  if (!driver.available) {
    return rejectCallback(
      data,
      order.id,
      "assign",
      409,
      withReason("Rejected callback: driver is unavailable.", payload.reason),
    );
  }
  if (order.driverId === driverId) {
    return rejectCallback(
      data,
      order.id,
      "assign",
      409,
      withReason("Rejected callback: reassign repeats the current driver.", payload.reason),
    );
  }

  order.driverId = driverId;
  order.status = "assigned";
  order.updatedAt = nowIso();
  appendCallback(data, {
    orderId: order.id,
    action: "assign",
    ok: true,
    detail: withReason(`Assigned ${driverId}.`, payload.reason),
  });
  return { status: 200, body: { ok: true } };
}

function applyStatus(data: StoreData, order: Order, payload: LooseStatus): CallbackResult {
  if (!isRequestedStatus(payload.status)) {
    return rejectCallback(
      data,
      order.id,
      "status",
      409,
      withReason("Rejected callback: status does not match the last request.", payload.reason),
    );
  }
  const requested = lastRequestedStatus(data, order.id);
  if (payload.status !== requested) {
    return rejectCallback(
      data,
      order.id,
      "status",
      409,
      withReason("Rejected callback: status does not match the last request.", payload.reason),
    );
  }
  // Ops may have already advanced this status before the wake; treat a match as success.
  if (order.status === payload.status) {
    if (payload.status === "picked_up" && !order.pickedUpAt) {
      order.pickedUpAt = nowIso();
      order.updatedAt = order.pickedUpAt;
    }
    appendCallback(data, {
      orderId: order.id,
      action: "status",
      ok: true,
      detail: withReason(`Status already ${payload.status}.`, payload.reason),
    });
    return { status: 200, body: { ok: true } };
  }

  if (order.status !== STATUS_BEFORE[payload.status]) {
    return rejectCallback(
      data,
      order.id,
      "status",
      409,
      withReason("Rejected callback: status is not the next step.", payload.reason),
    );
  }

  order.status = payload.status;
  order.updatedAt = nowIso();
  if (payload.status === "picked_up" && !order.pickedUpAt) {
    order.pickedUpAt = order.updatedAt;
  }
  appendCallback(data, {
    orderId: order.id,
    action: "status",
    ok: true,
    detail: withReason(`Set status to ${payload.status}.`, payload.reason),
  });
  return { status: 200, body: { ok: true } };
}

function rejectCallback(
  data: StoreData,
  orderId: string,
  action: CallbackPayload["action"],
  status: number,
  detail: string,
): CallbackResult {
  appendCallback(data, { orderId, action, ok: false, detail });
  return { status, body: { error: detail } };
}

function appendCallback(
  data: StoreData,
  input: {
    orderId: string;
    action: CallbackPayload["action"];
    ok: boolean;
    detail: string;
  },
): EventLogEntry {
  const entry: EventLogEntry = {
    id: randomUUID(),
    at: nowIso(),
    kind: "callback",
    orderId: input.orderId,
    action: input.action,
    ok: input.ok,
    detail: publicDetail(input.detail),
  };
  data.events.push(entry);
  save(data);
  console.log(JSON.stringify(entry));
  return entry;
}

type LooseAssign = { action: "assign"; orderId: string; driverId: string; reason: string };
type LooseWait = { action: "wait"; orderId: string; reason: string };
type LooseStatus = { action: "status"; orderId: string; status: string; reason: string };
type LooseCallback = LooseAssign | LooseWait | LooseStatus;

type ParsedCallback =
  | { ok: true; payload: LooseCallback }
  | { ok: false; status: number; error: string; action: CallbackPayload["action"] | null; orderId: string };

function parseCallback(body: unknown): ParsedCallback {
  if (!isRecord(body)) {
    return { ok: false, status: 400, error: "Expected a callback object.", action: null, orderId: "unknown" };
  }

  const action = body.action;
  const orderId =
    typeof body.orderId === "string" && body.orderId.trim().length > 0
      ? body.orderId.slice(0, 200)
      : "";
  const reason = typeof body.reason === "string" ? body.reason : "";
  const knownAction = action === "assign" || action === "wait" || action === "status";

  if (!knownAction) {
    return { ok: false, status: 400, error: "Unknown callback action.", action: null, orderId: orderId || "unknown" };
  }
  if (!orderId) {
    return { ok: false, status: 400, error: "Callback orderId is required.", action, orderId: "unknown" };
  }

  if (action === "assign") {
    if (typeof body.driverId !== "string" || body.driverId.length === 0) {
      return { ok: false, status: 400, error: "Callback driverId is required.", action, orderId };
    }
    return { ok: true, payload: { action, orderId, driverId: body.driverId, reason } };
  }

  if (action === "wait") {
    return { ok: true, payload: { action, orderId, reason } };
  }

  const status = typeof body.status === "string" ? body.status : "";
  return { ok: true, payload: { action, orderId, status, reason } };
}

function lastRequestedStatus(data: StoreData, orderId: string): RequestedStatus | null {
  for (let index = data.events.length - 1; index >= 0; index -= 1) {
    const event = data.events[index];
    if (event.kind !== "wake" || event.orderId !== orderId || event.event !== "delivery.updated") {
      continue;
    }
    const status = requestedStatusFrom(event.detail);
    if (status) return status;
  }
  return null;
}

function requestedStatusFrom(detail: string): RequestedStatus | null {
  const matches = detail.match(/Requested status (accepted|picked_up|delivered)\./g);
  const last = matches?.[matches.length - 1];
  if (!last) return null;
  const found = /Requested status (accepted|picked_up|delivered)\./.exec(last);
  if (!found?.[1] || !isRequestedStatus(found[1])) return null;
  return found[1];
}

function withReason(sentence: string, reason: string): string {
  const trimmed = reason.trim();
  return trimmed ? `${sentence} ${trimmed}` : sentence;
}

function publicDetail(detail: string): string {
  let text = detail;
  for (const name of ["FREDI_WEBHOOK_SECRET", "FREDI_CALLBACK_SECRET"]) {
    const secret = process.env[name]?.trim() ?? "";
    if (secret) text = text.split(secret).join("[redacted]");
  }
  const marker = text.match(/Requested status (?:accepted|picked_up|delivered)\./);
  const suffix = marker?.[0] ?? "";
  let body = suffix ? text.replace(suffix, "").trim() : text;
  const budget = suffix ? 500 - suffix.length - 1 : 500;
  if (body.length > budget) body = `${body.slice(0, Math.max(0, budget - 3))}...`;
  return suffix ? `${body} ${suffix}`.trim() : body;
}
