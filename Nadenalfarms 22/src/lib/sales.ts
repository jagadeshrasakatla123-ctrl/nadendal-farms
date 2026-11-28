import "server-only";
import { db } from "./db";

// SALES SIGNALS – read from real orders only. Used for:
//   • "Best selling" sorting in the shop (module 1)
//   • recommendations (module 2)
//   • "days of stock left" (module 5)
// Cancelled / refunded orders don't count. Only product ids and quantities are read – no customer details.
// The result is kept for one minute so busy pages don't repeat the same query.

const COUNTED = { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] };
const CACHE_MS = 60_000;
let cache: { at: number; days: number; units: Map<string, number> } | null = null;

/** Units sold per product in the last `days` days (from real, not-cancelled orders). */
export async function unitsSold(days = 30): Promise<Map<string, number>> {
  if (cache && cache.days === days && Date.now() - cache.at < CACHE_MS) return cache.units;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await db.orderItem.groupBy({
    by: ["productId"],
    where: { order: { createdAt: { gte: since }, status: COUNTED } },
    _sum: { qty: true },
  });
  const units = new Map<string, number>();
  for (const r of rows) if (r.productId && (r._sum.qty ?? 0) > 0) units.set(r.productId, r._sum.qty ?? 0);
  cache = { at: Date.now(), days, units };
  return units;
}

/**
 * Best-seller rank (1 = sold the most units). Products with no sales get no rank.
 * Only the ORDER is shown to customers ("Best selling" sort), never the sales numbers.
 */
export async function salesRanks(days = 30): Promise<Map<string, number>> {
  const units = await unitsSold(days);
  const sorted = [...units.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return new Map(sorted.map(([id], i) => [id, i + 1]));
}

/** For tests: forget the one-minute memory. */
export function clearSalesCache() { cache = null; }
