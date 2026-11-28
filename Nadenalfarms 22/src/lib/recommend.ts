import "server-only";
import { db } from "./db";
import { getCatalog } from "./catalog";
import { onePerFamily, stockStatus, familyId } from "./productRules";
import { salesRanks } from "./sales";
import { boughtTogether, buyAgainOrder, pick, type Basket, type Recommendation } from "./recommendRules";
import type { Product } from "./types";

// RECOMMENDATIONS (Phase 8, module 2) – learned from real orders, served from the server.
// Only product ids leave this file, and only for products that are on sale and in stock right now.
// No customer details are ever returned. Order data is read once and kept for 5 minutes.

export type { Recommendation } from "./recommendRules";

const COUNTED = { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] };
const DAYS = 180;
const MAX_ITEMS = 50_000; // enough history for a farm shop; keeps memory bounded as it grows
let basketCache: { at: number; baskets: Basket[] } | null = null;

/** Checkouts from the last 180 days (cancelled orders left out), as product families. */
async function baskets(): Promise<Basket[]> {
  if (basketCache && Date.now() - basketCache.at < 5 * 60_000) return basketCache.baskets;
  const rows = await db.orderItem.findMany({
    where: { order: { createdAt: { gte: new Date(Date.now() - DAYS * 86_400_000) }, status: COUNTED } },
    select: { productId: true, product: { select: { parentId: true } }, order: { select: { groupId: true, customerId: true } } },
    orderBy: { id: "desc" },
    take: MAX_ITEMS,
  });
  const byGroup = new Map<string, Basket>();
  for (const r of rows) {
    if (!r.productId) continue;
    const b: Basket = byGroup.get(r.order.groupId) ?? { customer: r.order.customerId, items: [] };
    b.items.push(r.product?.parentId ?? r.productId);
    byGroup.set(r.order.groupId, b);
  }
  basketCache = { at: Date.now(), baskets: [...byGroup.values()] };
  return basketCache.baskets;
}

/** For tests: forget the 5-minute memory. */
export function clearRecommendationCache() { basketCache = null; }

/** Products customers can buy right now, one card per family, keyed by family id. */
async function buyableFamilies(): Promise<Map<string, Product>> {
  const { products } = await getCatalog();
  const m = new Map<string, Product>();
  for (const p of onePerFamily(products)) if (stockStatus(p).buyable) m.set(familyId(p), p);
  return m;
}

/** Product page: "Frequently bought together" – only when real orders show it (else null; the page has its own related rows). */
export async function forProduct(productId: string, limit = 8): Promise<Recommendation | null> {
  const { products } = await getCatalog();
  const p = products.find((x) => x.id === productId);
  if (!p) return null;
  const fam = familyId(p);
  const buyable = await buyableFamilies();
  const together = boughtTogether(await baskets(), [fam]).map((x) => x.id);
  const ids = pick(together, (id) => buyable.has(id), [fam], limit).map((id) => buyable.get(id)!.id);
  return ids.length ? { title: "Frequently bought together", reason: "bought_together", ids } : null;
}

/** Cart: what other customers bought with these items; if there's no such data yet, current best sellers. */
export async function forCart(productIds: string[], limit = 8): Promise<Recommendation | null> {
  const { products } = await getCatalog();
  const fams = [...new Set(productIds.map((id) => products.find((x) => x.id === id)).filter((x): x is Product => !!x).map(familyId))];
  const buyable = await buyableFamilies();
  const together = boughtTogether(await baskets(), fams).map((x) => x.id);
  const ids = pick(together, (id) => buyable.has(id), fams, limit).map((id) => buyable.get(id)!.id);
  if (ids.length) return { title: "Customers also bought", reason: "also_bought", ids };
  const ranks = await salesRanks();
  const best = [...buyable.keys()].filter((f) => ranks.has(buyable.get(f)!.id)).sort((a, b) => ranks.get(buyable.get(a)!.id)! - ranks.get(buyable.get(b)!.id)!);
  const top = pick(best, () => true, fams, limit).map((id) => buyable.get(id)!.id);
  return top.length ? { title: "Popular right now", reason: "best_sellers", ids: top } : null;
}

/** "Buy again": this customer's own earlier orders (most often, then most recent) that are on sale now. */
export async function buyAgain(userId: string, limit = 12): Promise<Recommendation | null> {
  const rows = await db.orderItem.findMany({
    where: { order: { customerId: userId, status: COUNTED } },
    select: { productId: true, product: { select: { parentId: true } }, order: { select: { createdAt: true } } },
    orderBy: { id: "desc" },
    take: 500,
  });
  const buyable = await buyableFamilies();
  const order = buyAgainOrder(rows.filter((r) => r.productId).map((r) => ({ id: r.product?.parentId ?? r.productId!, orderedAt: r.order.createdAt.getTime() })));
  const ids = pick(order, (id) => buyable.has(id), [], limit).map((id) => buyable.get(id)!.id);
  return ids.length ? { title: "Buy again", reason: "buy_again", ids } : null;
}
