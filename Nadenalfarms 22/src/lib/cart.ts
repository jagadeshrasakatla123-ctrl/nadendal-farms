import "server-only";
import { db } from "./db";
import { BUYABLE_PRODUCT } from "./catalog";
import { isFirstOrder, loadCartItems } from "./checkout";
import { computeBill } from "./checkoutRules";
import { COD_ADVANCE_PERCENT, deliveryFeeFor, EXTRA_CHARGES, TAX_RULES } from "./rules";
import { cleanCartLines } from "./validate";

// SAVED CART for logged-in people (CartItem table), so it follows them between devices.
// Guests keep the cart in their browser only; it is merged into the account on login (src/context/CartContext.tsx).
// One row per product and pack size (the table's key), so the same item can never appear twice.

export type Lines = Record<string, number>;

/** The saved cart, keeping only products that can still be bought (on sale, available), capped to the stock left. */
export async function readCart(userId: string): Promise<Lines> {
  const rows = await db.cartItem.findMany({ where: { userId, product: BUYABLE_PRODUCT }, include: { product: { select: { stock: true } } } });
  const out: Lines = {};
  for (const r of rows) {
    const q = Math.min(r.qty, r.product.stock);
    if (q > 0) out[r.productId] = q;
  }
  return out;
}

/** Replaces the saved cart with `input` (cleaned and checked against real products). */
export async function writeCart(userId: string, input: unknown): Promise<Lines> {
  const lines = cleanCartLines(input);
  const ids = Object.keys(lines);
  const existing = ids.length ? await db.product.findMany({ where: { id: { in: ids } }, select: { id: true } }) : [];
  const valid = new Set(existing.map((p) => p.id));
  const keep = ids.filter((id) => valid.has(id));
  await db.$transaction([
    db.cartItem.deleteMany({ where: { userId } }),
    ...(keep.length ? [db.cartItem.createMany({ data: keep.map((productId) => ({ userId, productId, qty: lines[productId] })) })] : []),
  ]);
  return Object.fromEntries(keep.map((id) => [id, lines[id]]));
}

export interface CartCheck {
  /** Problems per product (sold out, not enough stock, no longer available) */
  issues: { productId: string; message: string }[];
  /** Current database price of each item that can be bought */
  prices: Record<string, number>;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

/**
 * Checks a cart against the database: availability, stock and today's prices (works for guests too).
 * With a userId the delivery charge follows the first-order rule; for guests it shows the normal fee.
 */
export async function checkCart(input: unknown, userId?: string | null): Promise<CartCheck> {
  const lines = cleanCartLines(input);
  const { items, issues } = await loadCartItems(lines);
  const bill = computeBill(items, {
    method: "ONLINE", codAdvancePercent: COD_ADVANCE_PERCENT, discount: 0,
    deliveryFee: deliveryFeeFor(items.reduce((s, i) => s + i.price * i.qty, 0), null, userId ? await isFirstOrder(db, userId) : null), slotFee: 0, extraCharges: EXTRA_CHARGES, tax: TAX_RULES,
  });
  return {
    issues,
    prices: Object.fromEntries(items.map((i) => [i.productId, i.price])),
    subtotal: bill.subtotal, deliveryFee: bill.deliveryFee, total: bill.total,
  };
}
