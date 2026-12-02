"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { MenuItem, Order, PlaceOrderRequest, ShopSnapshot } from "@/lib/types";
import { CartPanel } from "./CartPanel";
import { CheckoutForm } from "./CheckoutForm";
import { MenuList } from "./MenuList";
import { OrderTimeline } from "./OrderTimeline";
import {
  buildCartLine,
  isShopSnapshot,
  ordersMatchRequest,
  readErrorDetail,
  readOrderId,
  readPlacedOrder,
  readStatusDetail,
  toPlaceOrderItems,
  type CartLine,
} from "./model";
import styles from "./customer.module.css";

const POLL_MS = 2000;
const ACTIVE_ORDER_STORAGE_KEY = "fredi-customer-order-id";

type PendingPlacement = {
  customer: string;
  address: string;
  items: PlaceOrderRequest["items"];
  excludeIds: string[];
};

export function CustomerScreen() {
  const [snapshot, setSnapshot] = useState<ShopSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [pending, setPending] = useState<PendingPlacement | null>(null);
  const [fallbackDetails, setFallbackDetails] = useState<Record<string, string>>({});
  const requestSeq = useRef(0);

  const loadShop = useCallback(async () => {
    const seq = ++requestSeq.current;
    try {
      const response = await fetch("/api/orders", { cache: "no-store" });
      const payload = await readJson(response);
      if (seq !== requestSeq.current) return;
      if (!response.ok) {
        setLoadError(readErrorDetail(payload) ?? `Could not load orders (${response.status}).`);
        return;
      }
      if (!isShopSnapshot(payload)) {
        setLoadError("The shop response was not a snapshot.");
        return;
      }
      setSnapshot(payload);
      setLoadError(null);
    } catch {
      if (seq !== requestSeq.current) return;
      setLoadError("Could not load orders.");
    }
  }, []);

  useEffect(() => {
    void loadShop();
    const timer = window.setInterval(() => {
      void loadShop();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadShop]);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(ACTIVE_ORDER_STORAGE_KEY);
      if (stored) setActiveOrderId((current) => current ?? stored);
    } catch {
      // The timeline still follows an order placed in this view.
    }
  }, []);

  useEffect(() => {
    if (cart.length === 0) setCheckoutOpen(false);
  }, [cart.length]);

  useEffect(() => {
    if (!activeOrderId) return;
    try {
      sessionStorage.setItem(ACTIVE_ORDER_STORAGE_KEY, activeOrderId);
    } catch {
      // Ignore storage failures.
    }
  }, [activeOrderId]);

  useEffect(() => {
    if (activeOrderId || !pending || !snapshot) return;
    const previous = new Set(pending.excludeIds);
    const match = snapshot.orders
      .filter(
        (order) =>
          !previous.has(order.id) &&
          order.customer === pending.customer &&
          order.address === pending.address &&
          ordersMatchRequest(order, pending.items),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (match) setActiveOrderId(match.id);
  }, [activeOrderId, pending, snapshot]);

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
    setPending({
      customer: request.customer,
      address: request.address,
      items: request.items,
      excludeIds: snapshot?.orders.map((order) => order.id) ?? [],
    });

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      });
      const payload = await readJson(response);
      if (!response.ok) {
        setPending(null);
        setPlaceError(readErrorDetail(payload) ?? `Could not place the order (${response.status}).`);
        return;
      }

      const order = readPlacedOrder(payload);
      const id = readOrderId(payload);
      const detail = readStatusDetail(payload);
      if (order) setPlacedOrder(order);
      if (id) {
        setActiveOrderId(id);
        setPending(null);
      }
      if (id && detail && (!order || order.status === "dispatch_failed")) {
        setFallbackDetails((current) => ({ ...current, [id]: detail }));
      }
      setCart([]);
      setNotes("");
      setCheckoutOpen(false);
      void loadShop();
    } catch {
      setPending(null);
      setPlaceError("Could not place the order.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeOrder =
    snapshot?.orders.find((order) => order.id === activeOrderId) ??
    (placedOrder && placedOrder.id === activeOrderId ? placedOrder : null);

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
          {snapshot ? (
            <MenuList menu={snapshot.menu} onAdd={addToCart} />
          ) : loadError ? null : (
            <p>Loading the menu.</p>
          )}
        </section>
        {activeOrder ? (
          <OrderTimeline
            order={activeOrder}
            events={snapshot?.events ?? []}
            fallbackDetail={fallbackDetails[activeOrder.id] ?? null}
          />
        ) : activeOrderId ? (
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

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
