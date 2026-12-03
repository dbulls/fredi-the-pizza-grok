"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { MenuItem, MenuTopping } from "@/lib/types";
import { FoodPhoto } from "@/components/FoodPhoto";
import {
  TOPPING_AMOUNTS,
  amountPrice,
  choiceIds,
  defaultAmounts,
  isIncludedTopping,
  resolveToppingId,
  type ToppingAmount,
} from "@/lib/toppings";
import { formatDollars } from "./model";
import styles from "./customer.module.css";

type MenuListProps = {
  menu: MenuItem[];
  onAdd: (item: MenuItem, sizeId: string, toppingIds: string[], quantity: number) => void;
};

const GROUPS: { title: string; test: (item: MenuItem) => boolean }[] = [
  {
    title: "Pizzas",
    test: (item) => !item.id.startsWith("side-") && !item.id.startsWith("drink-"),
  },
  { title: "Sides", test: (item) => item.id.startsWith("side-") },
  { title: "Drinks", test: (item) => item.id.startsWith("drink-") },
];

const AMOUNT_NAME: Record<ToppingAmount, string> = {
  light: "Light",
  normal: "Normal",
  extra: "Extra",
  double: "Double",
};

export function MenuList({ menu, onAdd }: MenuListProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  if (menu.length === 0) {
    return <p>The menu is empty.</p>;
  }

  const groups = GROUPS.map((group) => ({
    title: group.title,
    items: menu.filter(group.test),
  })).filter((group) => group.items.length > 0);

  function select(id: string) {
    setSelectedId((current) => (current === id ? null : id));
  }

  return (
    <div className={styles.menuList}>
      {groups.map((group) => (
        <section key={group.title} className={styles.menuGroup}>
          <h3 className={styles.groupTitle}>{group.title}</h3>
          <div className={styles.menuGrid}>
            {group.items.map((item, index) => {
              const selected = item.id === selectedId;
              return (
                <motion.article
                  key={item.id}
                  className={selected ? styles.selectedItem : styles.menuItem}
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.28, delay: Math.min(index, 8) * 0.04 }}
                >
                  <MenuTile item={item} selected={selected} onSelect={() => select(item.id)} />
                  {selected ? <ItemEditor key={item.id} item={item} onAdd={onAdd} /> : null}
                </motion.article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function MenuTile({
  item,
  selected,
  onSelect,
}: {
  item: MenuItem;
  selected: boolean;
  onSelect: () => void;
}) {
  const from = item.sizes.reduce((lowest, entry) => Math.min(lowest, entry.price), Infinity);
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      type="button"
      className={styles.tile}
      aria-pressed={selected}
      aria-expanded={selected}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      onClick={onSelect}
    >
      <span className={styles.photoFrame}>
        <FoodPhoto itemId={item.id} />
      </span>
      <span className={styles.tileBody}>
        <span className={styles.cardHead}>
          <span className={styles.cardTitle}>{item.name}</span>
          {Number.isFinite(from) ? <span className={styles.price}>From {formatDollars(from)}</span> : null}
        </span>
        <span className={styles.tileDescription}>{item.description}</span>
      </span>
    </motion.button>
  );
}

function ItemEditor({ item, onAdd }: { item: MenuItem; onAdd: MenuListProps["onAdd"] }) {
  const startingSize = item.sizes.find((entry) => entry.id === "medium") ?? item.sizes[0];
  const [sizeId, setSizeId] = useState(startingSize?.id ?? "");
  const [amounts, setAmounts] = useState(() => defaultAmounts(item.toppings));
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
    };
  }, []);

  const reduceMotion = useReducedMotion();
  const size = item.sizes.find((entry) => entry.id === sizeId);
  const toppingIds = choiceIds(item.toppings, amounts);
  const toppingTotal = pricedToppings(item.toppings, toppingIds);
  const each = size ? size.price + toppingTotal : 0;
  const extrasLabel = item.id === "side-wings" ? "Sauce" : item.id.startsWith("side-") ? "Extras" : "Toppings";

  function setAmount(id: string, amount: ToppingAmount | "off") {
    setAmounts((current) => ({ ...current, [id]: amount }));
  }

  function add() {
    if (!size) return;
    onAdd(item, sizeId, toppingIds, quantity);
    setAdded(true);
    if (addedTimer.current !== null) window.clearTimeout(addedTimer.current);
    addedTimer.current = window.setTimeout(() => setAdded(false), 1200);
  }

  return (
    <motion.div
      className={styles.editor}
      role="region"
      aria-label={`Customize ${item.name}`}
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      {item.sizes.length > 1 ? (
        <fieldset className={styles.fieldset}>
          <legend>Size</legend>
          <div className={styles.sizeChoices}>
            {item.sizes.map((entry) => (
              <label key={entry.id} className={styles.choice}>
                <input
                  type="radio"
                  name={`size-${item.id}`}
                  value={entry.id}
                  checked={sizeId === entry.id}
                  onChange={() => setSizeId(entry.id)}
                />
                {entry.name} ({formatDollars(entry.price)})
              </label>
            ))}
          </div>
        </fieldset>
      ) : size ? (
        <p className={styles.editorSoloPrice}>
          {size.name} ({formatDollars(size.price)})
        </p>
      ) : null}
      {item.toppings.length > 0 ? (
        <fieldset className={styles.fieldset}>
          <legend>{extrasLabel}</legend>
          <div className={styles.toppingList}>
            {item.toppings.map((topping) => {
              const amount = amounts[topping.id] ?? "off";
              const included = isIncludedTopping(topping.id);
              const on = amount !== "off";
              return (
                <div key={topping.id} className={styles.toppingRow}>
                  <label className={styles.choice}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => setAmount(topping.id, on ? "off" : "normal")}
                    />
                    <span className={styles.choiceLabel}>{topping.name}</span>
                  </label>
                  {on ? (
                    <select
                      className={styles.amount}
                      aria-label={`${topping.name} amount`}
                      value={amount}
                      onChange={(event) => {
                        const next = event.target.value;
                        if (isAmount(next)) setAmount(topping.id, next);
                      }}
                    >
                      {TOPPING_AMOUNTS.map((option) => (
                        <option key={option} value={option}>
                          {amountOptionLabel(topping, option)}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {included ? <span className={styles.muted}>Comes on this</span> : null}
                </div>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      <div className={styles.editorActions}>
        <div className={styles.stepper} aria-label="Quantity">
          <button
            type="button"
            className={styles.button}
            aria-label={`Decrease quantity of ${item.name}`}
            disabled={quantity <= 1}
            onClick={() => setQuantity((current) => Math.max(1, current - 1))}
          >
            <Minus aria-hidden="true" size={18} />
          </button>
          <span>{quantity}</span>
          <button
            type="button"
            className={styles.button}
            aria-label={`Increase quantity of ${item.name}`}
            onClick={() => setQuantity((current) => current + 1)}
          >
            <Plus aria-hidden="true" size={18} />
          </button>
        </div>
        {size ? <span className={styles.editorEach}>{formatDollars(each)} each</span> : null}
        <button
          type="button"
          className={added ? `${styles.button} ${styles.submit} ${styles.added}` : `${styles.button} ${styles.submit}`}
          disabled={!size}
          onClick={add}
        >
          {added ? "Added" : "Add to cart"}
        </button>
      </div>
    </motion.div>
  );
}

function amountOptionLabel(topping: MenuTopping, amount: ToppingAmount): string {
  const price = amountPrice(topping.price, isIncludedTopping(topping.id), amount);
  if (price === 0) return AMOUNT_NAME[amount];
  return `${AMOUNT_NAME[amount]} (+${formatDollars(price)})`;
}

function pricedToppings(toppings: MenuTopping[], ids: string[]): number {
  return ids.reduce((sum, id) => {
    const resolved = resolveToppingId(toppings, id);
    if ("error" in resolved) return sum;
    return sum + resolved.topping.price;
  }, 0);
}

function isAmount(value: string): value is ToppingAmount {
  return (TOPPING_AMOUNTS as readonly string[]).includes(value);
}
