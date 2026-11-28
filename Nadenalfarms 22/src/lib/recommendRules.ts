// RECOMMENDATION RULES (Phase 8, module 2) – plain functions, unit tested in tests/unit/recommend.test.ts.
// Recommendations are learned from REAL orders only ("people who bought X also bought Y").
// They can only ever point at products that exist; the server then keeps only ones that can be bought right now.
//
// Privacy: a pair of products is only called "bought together" when at least MIN_CUSTOMERS DIFFERENT customers
// bought both – so a suggestion can never reveal what one particular person bought.

export const MIN_CUSTOMERS = 2;

/** What the shop screens receive: a heading, why these were chosen, and product ids (nothing else). */
export interface Recommendation { title: string; reason: "bought_together" | "also_bought" | "best_sellers" | "buy_again"; ids: string[] }

/** One checkout: who bought (an id, never shown) and which product families were in it. */
export interface Basket { customer: string; items: string[] }

/**
 * Products bought in the same checkout as any of `seeds`, counted in DIFFERENT customers.
 * Seeds themselves are left out. Highest count first; ties by id so the result is stable.
 */
export function boughtTogether(baskets: Basket[], seeds: string[], minCustomers = MIN_CUSTOMERS): { id: string; customers: number }[] {
  const seedSet = new Set(seeds);
  const who = new Map<string, Set<string>>();
  for (const b of baskets) {
    const items = new Set(b.items);
    if (![...items].some((i) => seedSet.has(i))) continue;
    for (const i of items) {
      if (seedSet.has(i)) continue;
      if (!who.has(i)) who.set(i, new Set());
      who.get(i)!.add(b.customer);
    }
  }
  return [...who.entries()]
    .map(([id, c]) => ({ id, customers: c.size }))
    .filter((x) => x.customers >= minCustomers)
    .sort((a, b) => b.customers - a.customers || a.id.localeCompare(b.id));
}

/** "Buy again": what this customer ordered most often, then most recently. */
export function buyAgainOrder(lines: { id: string; orderedAt: number }[]): string[] {
  const m = new Map<string, { times: number; last: number }>();
  for (const l of lines) {
    const cur = m.get(l.id) ?? { times: 0, last: 0 };
    m.set(l.id, { times: cur.times + 1, last: Math.max(cur.last, l.orderedAt) });
  }
  return [...m.entries()].sort((a, b) => b[1].times - a[1].times || b[1].last - a[1].last || a[0].localeCompare(b[0])).map(([id]) => id);
}

/** First `limit` ids that are allowed and not excluded, without repeats. */
export function pick(ids: string[], allowed: (id: string) => boolean, exclude: Iterable<string>, limit: number): string[] {
  const seen = new Set(exclude);
  const out: string[] = [];
  for (const id of ids) {
    if (out.length >= limit) break;
    if (seen.has(id) || !allowed(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
