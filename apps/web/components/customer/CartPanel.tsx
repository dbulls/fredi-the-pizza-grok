"use client";

import { Minus, Plus, ShoppingBag } from "lucide-react";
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
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>
        <ShoppingBag aria-hidden="true" size={28} /> Cart
      </h2>
      {lines.length === 0 ? (
        <p>Your cart is empty.</p>
      ) : (
        <div>
          {lines.map((line) => (
            <article key={line.key} className={styles.card}>
              <div className={styles.cartLine}>
                <span className={styles.cartPhoto}>
                  <FoodPhoto itemId={line.menuItemId} />
                </span>
                <div>
                  <h3 className={styles.cardTitle}>
                    {line.sizeName} {line.name}
                  </h3>
                  <p className={styles.muted}>
                    {line.toppings.length > 0
                      ? line.toppings.map((topping) => topping.name).join(", ")
                      : "No toppings"}
                  </p>
                  <p>{formatDollars(line.unitPrice)} each</p>
                </div>
              </div>
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.button}
                  aria-label={`Decrease quantity of ${line.sizeName} ${line.name}`}
                  disabled={line.quantity <= 1}
                  onClick={() => onQuantity(line.key, line.quantity - 1)}
                >
                  <Minus aria-hidden="true" size={18} />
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
                  <Plus aria-hidden="true" size={18} />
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
          <p className={styles.total} aria-live="polite">
            Total {formatDollars(cartTotal(lines))}
          </p>
          {checkoutOpen ? null : (
            <motion.button
              type="button"
              className={`${styles.button} ${styles.submit}`}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              onClick={onPlace}
            >
              Place order
            </motion.button>
          )}
        </div>
      )}
    </section>
  );
}
