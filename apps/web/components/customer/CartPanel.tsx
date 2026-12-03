"use client";

import { Minus, Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { FoodPhoto } from "@/components/FoodPhoto";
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
  const reduceMotion = useReducedMotion();
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  // Compact summary while checkout is open so the form isn't stacked under a tall cart.
  if (checkoutOpen && lines.length > 0) {
    return (
      <section className={`${styles.cartPanel} ${styles.cartPanelCompact}`} aria-label="Cart summary">
        <div className={styles.cartCompactRow}>
          <h2 className={styles.heading}>Cart</h2>
          <p className={styles.cartCompactMeta}>
            {itemCount} {itemCount === 1 ? "item" : "items"} · {formatDollars(cartTotal(lines))}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.cartPanel}>
      <h2 className={styles.heading}>Cart</h2>
      {lines.length === 0 ? (
        <p className={styles.cartEmpty}>Your cart is empty.</p>
      ) : (
        <div className={styles.cartBody}>
          <div className={styles.cartLines}>
            {lines.map((line) => (
              <article key={line.key} className={styles.card}>
                <div className={styles.cartLine}>
                  <span className={styles.cartPhoto}>
                    <FoodPhoto itemId={line.menuItemId} />
                  </span>
                  <div className={styles.cartLineCopy}>
                    <h3 className={styles.cardTitle}>
                      {line.sizeName} {line.name}
                    </h3>
                    <p className={styles.muted}>
                      {line.toppings.length > 0
                        ? line.toppings.map((topping) => topping.name).join(", ")
                        : "No toppings"}
                    </p>
                    <p className={styles.cartUnit}>{formatDollars(line.unitPrice)} each</p>
                  </div>
                </div>
                <div className={styles.cartLineActions}>
                  <div className={styles.stepper} aria-label={`Quantity for ${line.sizeName} ${line.name}`}>
                    <button
                      type="button"
                      className={styles.button}
                      aria-label={`Decrease quantity of ${line.sizeName} ${line.name}`}
                      disabled={line.quantity <= 1}
                      onClick={() => onQuantity(line.key, line.quantity - 1)}
                    >
                      <Minus aria-hidden="true" size={18} />
                    </button>
                    <label className={styles.cartQtyLabel}>
                      <span className={styles.visuallyHidden}>Quantity</span>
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
                      <Plus aria-hidden="true" size={18} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.ghostButton}`}
                    onClick={() => onRemove(line.key)}
                  >
                    Remove
                  </button>
                  <span className={styles.cartLineTotal}>{formatDollars(lineTotal(line))}</span>
                </div>
              </article>
            ))}
          </div>
          <div className={styles.cartFooter}>
            <p className={styles.total} aria-live="polite">
              Total {formatDollars(cartTotal(lines))}
            </p>
            <motion.button
              type="button"
              className={`${styles.button} ${styles.submit} ${styles.placeOrder}`}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              onClick={onPlace}
            >
              Place order
            </motion.button>
          </div>
        </div>
      )}
    </section>
  );
}
