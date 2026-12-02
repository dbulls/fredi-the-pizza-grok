import type { MenuTopping, OrderTopping } from "./types";

/** How much of a topping goes on the item. Normal is the menu amount. */
export const TOPPING_AMOUNTS = ["light", "normal", "extra", "double"] as const;

export type ToppingAmount = (typeof TOPPING_AMOUNTS)[number];

const AMOUNT_LABEL: Record<ToppingAmount, string> = {
  light: "light",
  normal: "normal",
  extra: "extra",
  double: "double",
};

/** Included toppings use this id prefix. Their normal amount is already in the item price. */
const INCLUDED_PREFIX = "in:";

export function isIncludedTopping(id: string): boolean {
  return id.startsWith(INCLUDED_PREFIX);
}

export function amountPrice(basePrice: number, included: boolean, amount: ToppingAmount): number {
  const price = roundMoney(basePrice);
  if (included) {
    if (amount === "extra") return roundMoney(price * 0.5);
    if (amount === "double") return roundMoney(price);
    return 0;
  }
  if (amount === "light") return roundMoney(price * 0.5);
  if (amount === "extra") return roundMoney(price * 1.5);
  if (amount === "double") return roundMoney(price * 2);
  return price;
}

export function defaultAmounts(toppings: readonly MenuTopping[]): Record<string, ToppingAmount | "off"> {
  const amounts: Record<string, ToppingAmount | "off"> = {};
  for (const topping of toppings) {
    amounts[topping.id] = isIncludedTopping(topping.id) ? "normal" : "off";
  }
  return amounts;
}

/** Ids sent with an order. Included toppings stay listed, including when they are taken off. */
export function choiceIds(
  toppings: readonly MenuTopping[],
  amounts: Record<string, ToppingAmount | "off">,
): string[] {
  const ids: string[] = [];
  for (const topping of toppings) {
    const amount = amounts[topping.id] ?? "off";
    if (amount === "off") {
      if (isIncludedTopping(topping.id)) ids.push(`${topping.id}@none`);
      continue;
    }
    ids.push(`${topping.id}@${amount}`);
  }
  return ids;
}

export function resolveToppingId(
  toppings: readonly MenuTopping[],
  rawId: string,
): { baseId: string; topping: OrderTopping } | { error: string } {
  const splitAt = rawId.lastIndexOf("@");
  const baseId = splitAt === -1 ? rawId : rawId.slice(0, splitAt);
  const suffix = splitAt === -1 ? "normal" : rawId.slice(splitAt + 1);
  const topping = toppings.find((entry) => entry.id === baseId);
  if (!topping) return { error: "Unknown topping." };

  const included = isIncludedTopping(topping.id);
  if (suffix === "none") {
    if (!included) return { error: "Unknown topping." };
    return {
      baseId,
      topping: { id: `${baseId}@none`, name: `No ${topping.name}`, price: 0 },
    };
  }
  if (!isToppingAmount(suffix)) return { error: "Unknown topping." };

  const price = amountPrice(topping.price, included, suffix);
  const name = suffix === "normal" ? topping.name : `${topping.name}, ${AMOUNT_LABEL[suffix]}`;
  return {
    baseId,
    topping: { id: `${baseId}@${suffix}`, name, price },
  };
}

function isToppingAmount(value: string): value is ToppingAmount {
  return (TOPPING_AMOUNTS as readonly string[]).includes(value);
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}
