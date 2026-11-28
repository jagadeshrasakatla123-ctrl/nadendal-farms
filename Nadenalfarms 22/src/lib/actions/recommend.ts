"use server";
import { getUser } from "@/lib/auth";
import { buyAgain, forCart, forProduct } from "@/lib/recommend";
import type { Recommendation } from "@/lib/recommendRules";

// RECOMMENDATIONS for the shop screens (module 2). Inputs are checked; only product ids come back.
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{10,40}$/i.test(v);

export async function recommendForProduct(productId: unknown): Promise<Recommendation | null> {
  if (!isId(productId)) return null;
  return forProduct(productId).catch(() => null); // suggestions must never break the page
}

export async function recommendForCart(productIds: unknown): Promise<Recommendation | null> {
  if (!Array.isArray(productIds)) return null;
  const ids = productIds.filter(isId).slice(0, 50);
  if (!ids.length) return null;
  return forCart(ids).catch(() => null);
}

/** Only for the signed-in customer, from their own orders. */
export async function recommendBuyAgain(): Promise<Recommendation | null> {
  const user = await getUser();
  if (!user || user.role !== "CUSTOMER") return null;
  return buyAgain(user.id).catch(() => null);
}
