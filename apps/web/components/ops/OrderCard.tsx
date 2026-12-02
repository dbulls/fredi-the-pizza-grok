import type { ReactNode } from "react";
import type { Order } from "@/lib/types";
import { formatWhen, itemSummary, money, orderTotal, statusLabel } from "./format";
import styles from "./ops.module.css";

export function OrderCard({
  order,
  note,
  guidance,
  changed,
  children,
}: {
  order: Order;
  note: string | null;
  guidance: string;
  changed: boolean;
  children?: ReactNode;
}) {
  return (
    <article className={changed ? `${styles.card} ${styles.cardChanged}` : styles.card}>
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>{order.customer}</h3>
        <span className={styles.status}>{statusLabel(order.status)}</span>
      </div>
      {changed ? <p className={styles.meta}>Updated</p> : null}
      <p>{order.address}</p>
      <p>Driver: {order.driverId ?? "Unassigned"}</p>
      {order.notes ? <p>Notes: {order.notes}</p> : null}
      <p className={styles.meta}>
        Placed {formatWhen(order.createdAt)}
        {" · "}
        Updated {formatWhen(order.updatedAt)}
      </p>
      <details className={styles.details}>
        <summary>Items and total</summary>
        <p className={`${styles.meta} ${styles.idLine}`}>Order {order.id}</p>
        {order.items.length > 0 ? (
          <ul className={styles.items}>
            {order.items.map((item, index) => (
              <li key={`${item.menuItemId}-${item.sizeId}-${index}`}>
                <span>{itemSummary(item)}</span>
                <span className={styles.price}>{money(item.unitPrice * item.quantity)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.meta}>No items on this order.</p>
        )}
        <p>Total {money(orderTotal(order))}</p>
      </details>
      <p className={styles.guide}>{guidance}</p>
      {children}
      {note ? <p className={styles.note}>{note}</p> : null}
    </article>
  );
}
