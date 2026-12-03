"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { looksLikeStreetAddress } from "@/lib/geo";
import { isStoreOpen, storeClosedMessage } from "@/lib/hours";
import type { Fulfillment } from "@/lib/types";
import { AddressSearch } from "./AddressSearch";
import styles from "./customer.module.css";

const ETA_DEBOUNCE_MS = 450;
const OPEN_CHECK_MS = 30_000;

type LatLng = { lat: number; lng: number };

type CheckoutFormProps = {
  customer: string;
  address: string;
  addressCoords: LatLng | null;
  notes: string;
  fulfillment: Fulfillment;
  canPlace: boolean;
  submitting: boolean;
  error: string | null;
  onCustomer: (value: string) => void;
  onAddress: (value: string, coords?: LatLng) => void;
  onNotes: (value: string) => void;
  onFulfillment: (value: Fulfillment) => void;
  onBack: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function CheckoutForm({
  customer,
  address,
  addressCoords,
  notes,
  fulfillment,
  canPlace,
  submitting,
  error,
  onCustomer,
  onAddress,
  onNotes,
  onFulfillment,
  onBack,
  onSubmit,
}: CheckoutFormProps) {
  const [etaMinutes, setEtaMinutes] = useState<number | null>(null);
  const [estimatePending, setEstimatePending] = useState(false);
  const [storeOpen, setStoreOpen] = useState(() => isStoreOpen());
  const etaSeq = useRef(0);

  useEffect(() => {
    function refreshOpen() {
      setStoreOpen(isStoreOpen());
    }
    refreshOpen();
    const timer = window.setInterval(refreshOpen, OPEN_CHECK_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (fulfillment === "pickup") {
      const seq = ++etaSeq.current;
      setEstimatePending(true);
      const timer = window.setTimeout(() => {
        void fetchEta(seq, { fulfillment: "pickup" });
      }, ETA_DEBOUNCE_MS);
      return () => window.clearTimeout(timer);
    }

    const hasCoords =
      addressCoords !== null &&
      Number.isFinite(addressCoords.lat) &&
      Number.isFinite(addressCoords.lng);
    const shapeOk = looksLikeStreetAddress(address).ok;
    if (!hasCoords && !shapeOk) {
      etaSeq.current += 1;
      setEtaMinutes(null);
      setEstimatePending(false);
      return;
    }

    const seq = ++etaSeq.current;
    setEstimatePending(true);
    const timer = window.setTimeout(() => {
      void fetchEta(seq, {
        fulfillment: "delivery",
        address: address.trim(),
        lat: hasCoords ? addressCoords.lat : undefined,
        lng: hasCoords ? addressCoords.lng : undefined,
      });
    }, ETA_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [fulfillment, address, addressCoords]);

  async function fetchEta(
    seq: number,
    params: {
      fulfillment: Fulfillment;
      address?: string;
      lat?: number;
      lng?: number;
    },
  ) {
    const query = new URLSearchParams({ fulfillment: params.fulfillment });
    if (params.address) query.set("address", params.address);
    if (typeof params.lat === "number" && typeof params.lng === "number") {
      query.set("lat", String(params.lat));
      query.set("lng", String(params.lng));
    }

    try {
      const response = await fetch(`/api/orders/estimate?${query.toString()}`, {
        cache: "no-store",
      });
      if (seq !== etaSeq.current) return;
      if (!response.ok) {
        setEtaMinutes(null);
        setEstimatePending(false);
        return;
      }
      const payload: unknown = await response.json();
      const total = readTotalMinutes(payload);
      if (seq !== etaSeq.current) return;
      setEtaMinutes(total);
      setEstimatePending(false);
    } catch {
      if (seq !== etaSeq.current) return;
      setEtaMinutes(null);
      setEstimatePending(false);
    }
  }

  const canSubmit = canPlace && storeOpen;

  return (
    <section className={styles.checkoutPanel}>
      <h2 className={styles.heading}>Checkout</h2>
      <p className={styles.checkoutLead}>
        Delivery within 15 miles of 1225 Geddes Ave, or pick up at the shop.
      </p>
      {!storeOpen ? (
        <p className={styles.checkoutClosed} role="status" aria-live="polite">
          {storeClosedMessage()}
        </p>
      ) : null}
      <form className={styles.checkoutForm} onSubmit={onSubmit}>
        <fieldset className={`${styles.fieldset} ${styles.fulfillmentFieldset}`}>
          <legend>How do you want it?</legend>
          <div className={styles.fulfillmentChoices}>
            <label className={styles.fulfillmentChoice}>
              <input
                type="radio"
                name="fulfillment"
                value="delivery"
                checked={fulfillment === "delivery"}
                onChange={() => onFulfillment("delivery")}
              />
              <span>Delivery</span>
            </label>
            <label className={styles.fulfillmentChoice}>
              <input
                type="radio"
                name="fulfillment"
                value="pickup"
                checked={fulfillment === "pickup"}
                onChange={() => onFulfillment("pickup")}
              />
              <span>Pickup in store</span>
            </label>
          </div>
        </fieldset>
        <label className={styles.field}>
          Name
          <input
            className={styles.input}
            name="customer"
            autoComplete="name"
            value={customer}
            required
            autoFocus
            onChange={(event) => onCustomer(event.target.value)}
          />
        </label>
        {fulfillment === "delivery" ? (
          <div className={styles.field}>
            <label htmlFor="delivery-address">Delivery address</label>
            <AddressSearch
              id="delivery-address"
              value={address}
              disabled={submitting}
              onChange={onAddress}
            />
          </div>
        ) : (
          <p className={`${styles.muted} ${styles.pickupNote}`}>
            Pickup at 1225 Geddes Ave, Ann Arbor, MI 48109.
          </p>
        )}
        {estimatePending ? (
          <p className={styles.checkoutEta} aria-live="polite" aria-busy="true">
            <span className={styles.checkoutEtaPending}>
              <span className={styles.checkoutEtaSpinner} aria-hidden="true" />
              Estimating time…
            </span>
          </p>
        ) : etaMinutes !== null ? (
          <p className={styles.checkoutEta} aria-live="polite">
            <span className={styles.checkoutEtaLabel}>Estimated total</span>
            <span className={styles.checkoutEtaValue}>~{etaMinutes} min</span>
          </p>
        ) : null}
        <label className={styles.field}>
          Notes
          <textarea
            className={styles.textarea}
            name="notes"
            rows={3}
            value={notes}
            onChange={(event) => onNotes(event.target.value)}
          />
        </label>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.checkoutActions}>
          <button type="button" className={`${styles.button} ${styles.ghostButton}`} disabled={submitting} onClick={onBack}>
            Back
          </button>
          <button
            type="submit"
            className={`${styles.button} ${styles.submit} ${styles.placeOrder}`}
            disabled={!canSubmit}
          >
            {submitting ? "Placing order…" : storeOpen ? "Place order" : "Closed now"}
          </button>
        </div>
      </form>
    </section>
  );
}

function readTotalMinutes(value: unknown): number | null {
  if (!value || typeof value !== "object") return null;
  const total = (value as { totalMinutes?: unknown }).totalMinutes;
  if (typeof total !== "number" || !Number.isFinite(total) || total < 0) return null;
  return Math.ceil(total);
}
