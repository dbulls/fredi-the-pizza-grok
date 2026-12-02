"use client";

import type { FormEvent } from "react";
import styles from "./customer.module.css";

type CheckoutFormProps = {
  customer: string;
  address: string;
  notes: string;
  canPlace: boolean;
  submitting: boolean;
  error: string | null;
  onCustomer: (value: string) => void;
  onAddress: (value: string) => void;
  onNotes: (value: string) => void;
  onBack: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function CheckoutForm({
  customer,
  address,
  notes,
  canPlace,
  submitting,
  error,
  onCustomer,
  onAddress,
  onNotes,
  onBack,
  onSubmit,
}: CheckoutFormProps) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Checkout</h2>
      <p className={styles.muted}>Name and address, then place the order.</p>
      <form onSubmit={onSubmit}>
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
        <label className={styles.field}>
          Address
          <input
            className={styles.input}
            name="address"
            autoComplete="street-address"
            value={address}
            required
            onChange={(event) => onAddress(event.target.value)}
          />
        </label>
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
