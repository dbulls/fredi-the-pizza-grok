"use client";

import type { CartLine } from "./model";
import { cartTotal, formatDollars, lineTotal } from "./model";
import styles from "./customer.module.css";

type CartPanelProps = {
  lines: CartLine[];
  checkoutOpen: boolean;
  onQuantity: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  onPlace: () => void;
};

export function CartPanel({ lines, checkoutOpen, onQuantity, onRemove, onPlace }: CartPanelProps) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Cart</h2>
      {lines.length === 0 ? (
        <p>Your cart is empty.</p>
      ) : (
        <div>
          {lines.map((line) => (
            <article key={line.key} className={styles.card}>
              <h3 className={styles.cardTitle}>
                {line.sizeName} {line.name}
              </h3>
              <p className={styles.muted}>
                {line.toppings.length > 0
                  ? line.toppings.map((topping) => topping.name).join(", ")
                  : "No toppings"}
              </p>
              <p>{formatDollars(line.unitPrice)} each</p>
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.button}
                  aria-label={`Decrease quantity of ${line.sizeName} ${line.name}`}
                  disabled={line.quantity <= 1}
                  onClick={() => onQuantity(line.key, line.quantity - 1)}
                >
                  -
                </button>
                <label className={styles.row}>
                  Quantity
                  <input
                    className={styles.quantityInput}
                    type="number"
                    min={1}
                    step={1}
                    value={line.quantity}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      if (Number.isInteger(next) && next >= 1) onQuantity(line.key, next);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className={styles.button}
                  aria-label={`Increase quantity of ${line.sizeName} ${line.name}`}
                  onClick={() => onQuantity(line.key, line.quantity + 1)}
                >
                  +
                </button>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => onRemove(line.key)}
                >
                  Remove
                </button>
                <span className={styles.total}>{formatDollars(lineTotal(line))}</span>
              </div>
            </article>
          ))}
          <p className={styles.total}>Total {formatDollars(cartTotal(lines))}</p>
          {checkoutOpen ? null : (
            <button type="button" className={`${styles.button} ${styles.submit}`} onClick={onPlace}>
              Place order
            </button>
          )}
        </div>
      )}
    </section>
  );
}
