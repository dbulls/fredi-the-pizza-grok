"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { looksLikeStreetAddress } from "@/lib/geo";
import { isStoreOpen, storeClosedMessage } from "@/lib/hours";
import type { Fulfillment, MenuItem, Order, PlaceOrderRequest } from "@/lib/types";
import { CartPanel } from "./CartPanel";
import { CheckoutForm } from "./CheckoutForm";
import { MenuList } from "./MenuList";
import { OrderTracker, type TrackingFields } from "./OrderTracker";
import {
  buildCartLine,
  readAccessToken,
  readErrorDetail,
  readOrderId,
  readStatusDetail,
  readTrackingOrder,
  toPlaceOrderItems,
  type CartLine,
} from "./model";
import styles from "./customer.module.css";

const POLL_MS = 2000;
const ACTIVE_ORDER_STORAGE_KEY = "fredi-customer-order";
/** Drop the order tracker and its saved restore this long after delivered. */
const DELIVERED_CLEAR_MS = 5 * 60 * 1000;

type OrderAccess = { id: string; token: string; orderNumber?: string };
type TrackedOrder = Order & TrackingFields;

export function CustomerScreen() {
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState("");
  const [addressCoords, setAddressCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [notes, setNotes] = useState("");
  const [fulfillment, setFulfillment] = useState<Fulfillment>("delivery");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [access, setAccess] = useState<OrderAccess | null>(null);
  const [placedOrder, setPlacedOrder] = useState<TrackedOrder | null>(null);
  const [fallbackDetails, setFallbackDetails] = useState<Record<string, string>>({});
  const [lookupNumber, setLookupNumber] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const requestSeq = useRef(0);
  const trackerDockRef = useRef<HTMLDivElement | null>(null);
  const pendingTrackerScroll = useRef(false);

  const clearTrackedOrder = useCallback(() => {
    setAccess(null);
    setPlacedOrder(null);
    try {
      localStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
      sessionStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
    } catch {
      // Tracker still clears in this view.
    }
  }, []);

  const loadMenu = useCallback(async () => {
    const seq = ++requestSeq.current;
    try {
      const response = await fetch("/api/menu", { cache: "no-store" });
      const payload = await readJson(response);
      if (seq !== requestSeq.current) return;
      const nextMenu = readMenu(payload);
      if (!response.ok || !nextMenu) {
        setLoadError(readErrorDetail(payload) ?? "Could not load the menu.");
        return;
      }
      setMenu(nextMenu);
      setLoadError(null);
    } catch {
      if (seq !== requestSeq.current) return;
      setLoadError("Could not load the menu.");
    }
  }, []);

  const loadOrder = useCallback(async (current: OrderAccess) => {
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(current.id)}`, {
        cache: "no-store",
        headers: { "X-Order-Token": current.token },
      });
      const payload = await readJson(response);
      if (!response.ok) return;
      const order = readTrackingOrder(payload);
      const detail = readStatusDetail(payload);
      if (order && shouldClearDelivered(order)) {
        clearTrackedOrder();
        return;
      }
      if (order) {
        setPlacedOrder(order);
        if (order.orderNumber) {
          setAccess((existing) =>
            existing && existing.id === current.id
              ? { ...existing, orderNumber: order.orderNumber }
              : existing,
          );
        }
      }
      if (order && detail && order.status === "dispatch_failed") {
        setFallbackDetails((existing) => ({ ...existing, [order.id]: detail }));
      }
    } catch {
      // The last status stays on screen until the next poll.
    }
  }, [clearTrackedOrder]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    const saved = readSavedAccess();
    if (saved?.kind === "token") {
      setAccess((current) => current ?? saved.access);
      return;
    }
    if (saved?.kind === "public") {
      void (async () => {
        try {
          const response = await fetch(
            `/api/orders/track?number=${encodeURIComponent(saved.orderNumber)}`,
            { cache: "no-store" },
          );
          if (!response.ok) {
            clearTrackedOrder();
            return;
          }
          const payload = await readJson(response);
          const order = readTrackingOrder(payload);
          if (!order || shouldClearDelivered(order)) {
            clearTrackedOrder();
            return;
          }
          setPlacedOrder(order);
        } catch {
          // Leave the menu visible if restore fails.
        }
      })();
    }
  }, [clearTrackedOrder]);

  // After delivered, keep the tracker briefly, then clear it and localStorage.
  useEffect(() => {
    if (!placedOrder || placedOrder.status !== "delivered") return;
    if (shouldClearDelivered(placedOrder)) {
      clearTrackedOrder();
      return;
    }
    const deliveredAt = Date.parse(placedOrder.updatedAt);
    const remaining = Math.max(0, DELIVERED_CLEAR_MS - (Date.now() - deliveredAt));
    const timer = window.setTimeout(() => {
      clearTrackedOrder();
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [placedOrder, clearTrackedOrder]);

  useEffect(() => {
    if (cart.length === 0) setCheckoutOpen(false);
  }, [cart.length]);

  useEffect(() => {
    if (!access) return;
    try {
      localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(access));
    } catch {
      // The timeline still follows an order placed in this view.
    }
  }, [access]);

  useEffect(() => {
    if (!access) return;
    void loadOrder(access);
    const timer = window.setInterval(() => {
      void loadOrder(access);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [access, loadOrder]);

  // After place/lookup, wait until the tracker is in the DOM, then scroll to it
  // (not the hero at top:0).
  useEffect(() => {
    if (!pendingTrackerScroll.current) return;
    if (!placedOrder && !access) return;
    pendingTrackerScroll.current = false;
    const node = trackerDockRef.current;
    if (!node) return;
    requestAnimationFrame(() => {
      node.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [placedOrder, access]);

  function addToCart(item: MenuItem, sizeId: string, toppingIds: string[], quantity: number) {
    const line = buildCartLine(item, sizeId, toppingIds, quantity);
    if (!line) return;
    setCart((current) => {
      const existing = current.find((entry) => entry.key === line.key);
      if (!existing) return [...current, line];
      return current.map((entry) =>
        entry.key === line.key ? { ...entry, quantity: entry.quantity + line.quantity } : entry,
      );
    });
  }

  function setQuantity(key: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1) return;
    setCart((current) =>
      current.map((line) => (line.key === key ? { ...line, quantity } : line)),
    );
  }

  function removeLine(key: string) {
    setCart((current) => current.filter((line) => line.key !== key));
  }

  function beginCheckout() {
    if (submitting || cart.length === 0) return;
    setPlaceError(null);
    setCheckoutOpen(true);
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isStoreOpen()) {
      setPlaceError(storeClosedMessage());
      return;
    }
    const request: PlaceOrderRequest = {
      customer: customer.trim(),
      address: fulfillment === "delivery" ? address.trim() : "",
      notes: notes.trim(),
      items: toPlaceOrderItems(cart),
      fulfillment,
    };
    if (
      submitting ||
      request.customer.length === 0 ||
      (fulfillment === "delivery" && request.address.length === 0) ||
      request.items.length === 0
    ) {
      return;
    }
    if (fulfillment === "delivery") {
      const shape = looksLikeStreetAddress(request.address);
      if (!shape.ok) {
        setPlaceError(shape.error);
        return;
      }
    }

    setSubmitting(true);
    setPlaceError(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shop-Request": "1",
        },
        body: JSON.stringify(request),
      });
      const payload = await readJson(response);
      if (!response.ok) {
        setPlaceError(readErrorDetail(payload) ?? `Could not place the order (${response.status}).`);
        return;
      }

      const order = readTrackingOrder(payload);
      const id = readOrderId(payload);
      const token = readAccessToken(payload);
      const detail = readStatusDetail(payload);
      if (order) setPlacedOrder(order);
      if (id && token) {
        setAccess({
          id,
          token,
          orderNumber: order?.orderNumber,
        });
      }
      if (id && detail && (!order || order.status === "dispatch_failed")) {
        setFallbackDetails((current) => ({ ...current, [id]: detail }));
      }
      setCart([]);
      setNotes("");
      setCheckoutOpen(false);
      pendingTrackerScroll.current = true;
    } catch {
      setPlaceError("Could not place the order.");
    } finally {
      setSubmitting(false);
    }
  }

  async function lookupOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = lookupNumber.trim().toUpperCase();
    if (!number) return;
    setLookingUp(true);
    setLookupError(null);
    try {
      const response = await fetch(`/api/orders/track?number=${encodeURIComponent(number)}`, {
        cache: "no-store",
      });
      const payload = await readJson(response);
      if (!response.ok) {
        setLookupError(readErrorDetail(payload) ?? "Could not find that order.");
        return;
      }
      const order = readTrackingOrder(payload);
      if (!order) {
        setLookupError("Could not read that order.");
        return;
      }
      if (shouldClearDelivered(order)) {
        clearTrackedOrder();
        setLookupError("That order was delivered more than 5 minutes ago.");
        return;
      }
      setPlacedOrder(order);
      setAccess(null);
      try {
        localStorage.setItem(
          ACTIVE_ORDER_STORAGE_KEY,
          JSON.stringify({ id: order.id, token: "", orderNumber: order.orderNumber, public: true }),
        );
      } catch {
        // Lookup still shows in this session.
      }
      pendingTrackerScroll.current = true;
    } catch {
      setLookupError("Could not look up that order.");
    } finally {
      setLookingUp(false);
    }
  }

  // Poll public lookup by order number when we have no token (search restore).
  useEffect(() => {
    if (access) return;
    if (!placedOrder?.orderNumber) return;
    if (placedOrder.status === "delivered") return;
    const number = placedOrder.orderNumber;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const response = await fetch(`/api/orders/track?number=${encodeURIComponent(number)}`, {
            cache: "no-store",
          });
          if (!response.ok) return;
          const payload = await readJson(response);
          const order = readTrackingOrder(payload);
          if (!order) return;
          if (shouldClearDelivered(order)) {
            clearTrackedOrder();
            return;
          }
          setPlacedOrder(order);
        } catch {
          // Keep last known status.
        }
      })();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [access, placedOrder?.orderNumber, placedOrder?.status, clearTrackedOrder]);

  const activeOrder =
    placedOrder && (!access || placedOrder.id === access.id) ? placedOrder : null;

  const canPlace =
    !submitting &&
    cart.length > 0 &&
    customer.trim().length > 0 &&
    (fulfillment === "pickup" || address.trim().length > 0);

  return (
    <div className={activeOrder || access ? styles.shopWithTracker : undefined}>
      {activeOrder ? (
        <div ref={trackerDockRef} id="order-tracker" className={styles.trackerDock}>
          <OrderTracker
            order={activeOrder}
            fallbackDetail={fallbackDetails[activeOrder.id] ?? null}
          />
        </div>
      ) : access ? (
        <div ref={trackerDockRef} id="order-tracker" className={styles.trackerDock}>
          <section className={styles.trackerPanel} aria-live="polite">
            <h2 className={styles.heading}>Your order</h2>
            <p>Waiting for the order status.</p>
          </section>
        </div>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.menuColumn}>
          <section className={styles.section} aria-busy={menu === null && !loadError}>
            <h2 className={styles.heading}>Menu</h2>
            <p className={styles.muted}>Choose an item to set the size and toppings.</p>
            {loadError ? (
              <p className={styles.error} role="alert">
                {loadError}
              </p>
            ) : null}
            {menu ? (
              <MenuList menu={menu} onAdd={addToCart} />
            ) : loadError ? null : (
              <p>Loading the menu.</p>
            )}
          </section>
        </div>
        <aside
          className={
            checkoutOpen && cart.length > 0
              ? `${styles.cartColumn} ${styles.cartColumnCheckout}`
              : styles.cartColumn
          }
        >
          <CartPanel
            lines={cart}
            checkoutOpen={checkoutOpen}
            onQuantity={setQuantity}
            onRemove={removeLine}
            onPlace={beginCheckout}
          />
          {checkoutOpen && cart.length > 0 ? (
            <CheckoutForm
              customer={customer}
              address={address}
              addressCoords={addressCoords}
              notes={notes}
              fulfillment={fulfillment}
              canPlace={canPlace}
              submitting={submitting}
              error={placeError}
              onCustomer={setCustomer}
              onAddress={(value: string, coords?: { lat: number; lng: number }) => {
                setAddress(value);
                setAddressCoords(coords ?? null);
              }}
              onNotes={setNotes}
              onFulfillment={setFulfillment}
              onBack={() => setCheckoutOpen(false)}
              onSubmit={placeOrder}
            />
          ) : null}
        </aside>
      </div>

      <section id="lookup" className={styles.lookupSection} aria-labelledby="lookup-heading">
        <div className={styles.lookupIntro}>
          <h2 id="lookup-heading" className={styles.lookupHeading}>
            Find an order
          </h2>
          <p className={styles.lookupCopy}>
            Already ordered? Enter your order number to reopen live tracking.
          </p>
        </div>
        <form className={styles.lookupForm} onSubmit={lookupOrder}>
          <label className={styles.field}>
            Order number
            <input
              className={styles.input}
              name="orderNumber"
              value={lookupNumber}
              placeholder="e.g. F7K2M9"
              autoComplete="off"
              onChange={(event) => setLookupNumber(event.target.value.toUpperCase())}
            />
          </label>
          <button type="submit" className={styles.button} disabled={lookingUp || !lookupNumber.trim()}>
            <Search aria-hidden="true" size={18} />
            {lookingUp ? "Looking…" : "Look up"}
          </button>
        </form>
        {lookupError ? (
          <p className={styles.error} role="alert">
            {lookupError}
          </p>
        ) : null}
      </section>
    </div>
  );
}

type SavedAccess =
  | { kind: "token"; access: OrderAccess }
  | { kind: "public"; orderNumber: string };

function readSavedAccess(): SavedAccess | null {
  try {
    const raw = localStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
    if (!raw) {
      const legacy = sessionStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (!legacy) return null;
      localStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, legacy);
      sessionStorage.removeItem(ACTIVE_ORDER_STORAGE_KEY);
      return parseAccess(legacy);
    }
    return parseAccess(raw);
  } catch {
    return null;
  }
}

function parseAccess(raw: string): SavedAccess | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as { id?: unknown; token?: unknown; orderNumber?: unknown; public?: unknown };
    if (record.public === true && typeof record.orderNumber === "string" && record.orderNumber) {
      return { kind: "public", orderNumber: record.orderNumber };
    }
    if (typeof record.id !== "string" || !record.id) return null;
    if (typeof record.token !== "string" || !record.token) {
      if (typeof record.orderNumber === "string" && record.orderNumber) {
        return { kind: "public", orderNumber: record.orderNumber };
      }
      return null;
    }
    return {
      kind: "token",
      access: {
        id: record.id,
        token: record.token,
        orderNumber: typeof record.orderNumber === "string" ? record.orderNumber : undefined,
      },
    };
  } catch {
    return null;
  }
}

function readMenu(value: unknown): MenuItem[] | null {
  if (!value || typeof value !== "object" || !("menu" in value)) return null;
  const menu = (value as { menu: unknown }).menu;
  return Array.isArray(menu) ? (menu as MenuItem[]) : null;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function shouldClearDelivered(order: Order, now = Date.now()): boolean {
  if (order.status !== "delivered") return false;
  const deliveredAt = Date.parse(order.updatedAt);
  if (!Number.isFinite(deliveredAt)) return false;
  return now - deliveredAt >= DELIVERED_CLEAR_MS;
}
