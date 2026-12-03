"use client";

import type { FormEvent } from "react";
import type { Fulfillment } from "@/lib/types";
import { AddressSearch } from "./AddressSearch";
import styles from "./customer.module.css";

type CheckoutFormProps = {
  customer: string;
  address: string;
  notes: string;
  fulfillment: Fulfillment;
  canPlace: boolean;
  submitting: boolean;
  error: string | null;
  onCustomer: (value: string) => void;
  onAddress: (value: string) => void;
  onNotes: (value: string) => void;
  onFulfillment: (value: Fulfillment) => void;
  onBack: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function CheckoutForm({
  customer,
  address,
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
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Checkout</h2>
      <p className={styles.muted}>
        Delivery within 15 miles of 1225 Geddes Ave, or pick up at the shop. Search for a street
        address, then pick a suggestion — we still verify it before the order goes through.
      </p>
      <form onSubmit={onSubmit}>
        <fieldset className={styles.fieldset}>
          <legend>How do you want it?</legend>
          <label className={styles.choice}>
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={fulfillment === "delivery"}
              onChange={() => onFulfillment("delivery")}
            />
            Delivery
          </label>
          <label className={styles.choice}>
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={fulfillment === "pickup"}
              onChange={() => onFulfillment("pickup")}
            />
            Pickup in store
          </label>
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
            <AddressSearch id="delivery-address" value={address} disabled={submitting} onChange={onAddress} />
          </div>
        ) : (
          <p className={styles.muted}>Pickup at 1225 Geddes Ave, Ann Arbor, MI 48109.</p>
        )}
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
        <div className={styles.row}>
          <button type="button" className={styles.button} disabled={submitting} onClick={onBack}>
            Back
          </button>
          <button type="submit" className={`${styles.button} ${styles.submit}`} disabled={!canPlace}>
            {submitting ? "Placing order…" : "Place order"}
          </button>
        </div>
      </form>
    </section>
  );
}
