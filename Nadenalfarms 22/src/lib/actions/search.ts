"use server";
import { db } from "@/lib/db";
import { getCatalog } from "@/lib/catalog";
import { onePerFamily, searchWithCorrection } from "@/lib/productRules";
import { allow, clientIp, MINUTES } from "@/lib/ratelimit";

// SEARCH LOG (module 1) – called when a search results page opens.
// Saves only the words and how many products matched. No user id, phone or IP address is stored.
// The number of results is worked out here on the server (the browser's count is not trusted).
export async function logSearch(queryIn: unknown): Promise<void> {
  if (typeof queryIn !== "string") return;
  const query = queryIn.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 60);
  if (query.length < 2) return;
  try {
    if (!(await allow(`search:${await clientIp()}`, 30, MINUTES(1)))) return; // a person typing normally never hits this
    const cat = await getCatalog();
    const names = new Map(cat.categories.flatMap((c) => [[c.id, c.name], ...c.subcategories.map((s) => [s.id, s.name])] as [string, string][]));
    const r = searchWithCorrection(cat.products, query, { categoryName: (id) => names.get(id) ?? "", subcategoryName: (id) => (id ? names.get(id) ?? "" : "") });
    // results = product cards the customer saw (pack sizes of one product share a card)
    await db.searchLog.create({ data: { query, results: onePerFamily(r.results).length, correctedTo: r.correctedTo } });
  } catch {
    // logging must never break searching
  }
}
