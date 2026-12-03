import type { ReactNode } from "react";
import { FoodPhoto } from "@/components/FoodPhoto";
import type { Order } from "@/lib/types";
import { formatWhen, itemSummary, money, orderTotal, statusLabel } from "./format";
import styles from "./ops.module.css";

export function OrderCard({
  order,
  note,
  guidance,
  changed,
  className,
  children,
}: {
  order: Order;
  note: string | null;
  guidance: string;
  changed: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const tone = [styles.card, changed ? styles.cardChanged : "", className ?? ""].filter(Boolean).join(" ");
  const lead = order.items[0];
  return (
    <article className={tone}>
      {lead ? (
        <span className={styles.photoBanner}>
          <FoodPhoto itemId={lead.menuItemId} />
        </span>
      ) : null}
      <div className={styles.cardBody}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>{order.customer}</h3>
          <span className={styles.status}>{statusLabel(order.status)}</span>
        </div>
        {changed ? <p className={styles.meta}>Updated</p> : null}
        <p className={styles.meta}>
          {order.orderNumber ? `${order.orderNumber} · ` : ""}
          {order.fulfillment === "pickup" ? "Pickup" : "Delivery"}
        </p>
        <p className={styles.cardLine}>{order.fulfillment === "pickup" ? "Pickup at shop" : order.address}</p>
        <p className={styles.cardLine}>Driver: {order.driverId ?? "Unassigned"}</p>
        {order.notes ? <p className={styles.cardLine}>Notes: {order.notes}</p> : null}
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
          <p className={styles.cardLine}>Total {money(orderTotal(order))}</p>
        </details>
        <p className={styles.guide}>{guidance}</p>
        {children}
        {note ? <p className={styles.note}>{note}</p> : null}
      </div>
    </article>
  );
}
