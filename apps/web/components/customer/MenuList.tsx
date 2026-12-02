"use client";

import { useState } from "react";
import type { MenuItem } from "@/lib/types";
import { formatDollars } from "./model";
import styles from "./customer.module.css";

type MenuListProps = {
  menu: MenuItem[];
  onAdd: (item: MenuItem, sizeId: string, toppingIds: string[], quantity: number) => void;
};

export function MenuList({ menu, onAdd }: MenuListProps) {
  if (menu.length === 0) {
    return <p>The menu is empty.</p>;
  }

  return (
    <div>
      {menu.map((item) => (
        <MenuCard key={item.id} item={item} onAdd={onAdd} />
      ))}
    </div>
  );
}

function MenuCard({
  item,
  onAdd,
}: {
  item: MenuItem;
  onAdd: MenuListProps["onAdd"];
}) {
  const [sizeId, setSizeId] = useState(item.sizes[0]?.id ?? "");
  const [toppingIds, setToppingIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);

  const size = item.sizes.find((entry) => entry.id === sizeId);
  const selected = new Set(toppingIds);
  const toppingTotal = item.toppings
    .filter((topping) => selected.has(topping.id))
    .reduce((sum, topping) => sum + topping.price, 0);
  const each = size ? size.price + toppingTotal : 0;

  function toggleTopping(id: string) {
    setToppingIds((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  return (
    <article className={styles.card}>
      <h3 className={styles.cardTitle}>{item.name}</h3>
      <p>{item.description}</p>
      <fieldset className={styles.fieldset}>
        <legend>Size</legend>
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
      </fieldset>
      <fieldset className={styles.fieldset}>
        <legend>Toppings</legend>
        {item.toppings.length === 0 ? (
          <p className={styles.muted}>No toppings on this pizza.</p>
        ) : (
          item.toppings.map((topping) => (
            <label key={topping.id} className={styles.choice}>
              <input
                type="checkbox"
                checked={toppingIds.includes(topping.id)}
                onChange={() => toggleTopping(topping.id)}
              />
              {topping.name} ({formatDollars(topping.price)})
            </label>
          ))
        )}
      </fieldset>
      <div className={styles.row}>
        <label className={styles.row}>
          Quantity
          <input
            className={styles.quantityInput}
            type="number"
            min={1}
            step={1}
            value={quantity}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isInteger(next) && next >= 1) setQuantity(next);
            }}
          />
        </label>
        <button
          type="button"
          className={styles.button}
          disabled={!size}
          onClick={() => onAdd(item, sizeId, toppingIds, quantity)}
        >
          Add
        </button>
        {size ? <span>{formatDollars(each)} each</span> : null}
      </div>
    </article>
  );
}
