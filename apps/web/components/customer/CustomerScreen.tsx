"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { MenuItem, Order, PlaceOrderRequest } from "@/lib/types";
import { CartPanel } from "./CartPanel";
import { CheckoutForm } from "./CheckoutForm";
import { MenuList } from "./MenuList";
import { OrderTimeline } from "./OrderTimeline";
import {
  buildCartLine,
  readAccessToken,
  readErrorDetail,
  readOrderId,
  readPlacedOrder,
  readStatusDetail,
  toPlaceOrderItems,
  type CartLine,
} from "./model";
import styles from "./customer.module.css";

const POLL_MS = 2000;
const ACTIVE_ORDER_STORAGE_KEY = "fredi-customer-order";

type OrderAccess = { id: string; token: string };

export function CustomerScreen() {
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [access, setAccess] = useState<OrderAccess | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [fallbackDetails, setFallbackDetails] = useState<Record<string, string>>({});
  const requestSeq = useRef(0);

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
      const order = readPlacedOrder(payload);
      const detail = readStatusDetail(payload);
      if (order) setPlacedOrder(order);
      if (order && detail && order.status === "dispatch_failed") {
        setFallbackDetails((existing) => ({ ...existing, [order.id]: detail }));
      }
    } catch {
      // The last status stays on screen until the next poll.
    }
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    const saved = readSavedAccess();
    if (saved) setAccess((current) => current ?? saved);
  }, []);

  useEffect(() => {
    if (cart.length === 0) setCheckoutOpen(false);
  }, [cart.length]);

  useEffect(() => {
    if (!access) return;
    try {
      sessionStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, JSON.stringify(access));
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
    const request: PlaceOrderRequest = {
      customer: customer.trim(),
      address: address.trim(),
      notes: notes.trim(),
      items: toPlaceOrderItems(cart),
    };
    if (
      submitting ||
      request.customer.length === 0 ||
      request.address.length === 0 ||
      request.items.length === 0
    ) {
      return;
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

      const order = readPlacedOrder(payload);
      const id = readOrderId(payload);
      const token = readAccessToken(payload);
      const detail = readStatusDetail(payload);
      if (order) setPlacedOrder(order);
      if (id && token) setAccess({ id, token });
      if (id && detail && (!order || order.status === "dispatch_failed")) {
        setFallbackDetails((current) => ({ ...current, [id]: detail }));
      }
      setCart([]);
      setNotes("");
      setCheckoutOpen(false);
    } catch {
      setPlaceError("Could not place the order.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeOrder = placedOrder && access && placedOrder.id === access.id ? placedOrder : null;

  const canPlace =
    !submitting &&
    cart.length > 0 &&
    customer.trim().length > 0 &&
    address.trim().length > 0;

  return (
    <div className={styles.layout}>
      <div className={styles.menuColumn}>
        <section className={styles.section}>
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
        {activeOrder ? (
          <OrderTimeline
            order={activeOrder}
            events={[]}
            fallbackDetail={fallbackDetails[activeOrder.id] ?? null}
          />
        ) : access ? (
          <section className={styles.section}>
            <h2 className={styles.heading}>Order status</h2>
            <p>Waiting for the order status.</p>
          </section>
        ) : null}
      </div>
      <aside className={styles.cartColumn}>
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
            notes={notes}
            canPlace={canPlace}
            submitting={submitting}
            error={placeError}
            onCustomer={setCustomer}
            onAddress={setAddress}
            onNotes={setNotes}
            onBack={() => setCheckoutOpen(false)}
            onSubmit={placeOrder}
          />
        ) : null}
      </aside>
    </div>
  );
}

function readSavedAccess(): OrderAccess | null {
  try {
    const raw = sessionStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as { id?: unknown; token?: unknown };
    if (typeof record.id !== "string" || typeof record.token !== "string") return null;
    if (!record.id || !record.token) return null;
    return { id: record.id, token: record.token };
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
