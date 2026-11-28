// Unit tests for Phase 8 module 1 (search): typo help, best-selling / discount sorting, farmer + offer filters,
// filters in the link, and the anonymous search insights. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyFilters, correctQuery, discountPercent, editDistance, EMPTY_FILTERS, filtersFromParams, filtersToParams, searchVocabulary,
  searchWithCorrection, sortProducts,
} from "../../src/lib/productRules.ts";
import { searchInsights } from "../../src/lib/searchInsights.ts";
import type { Product } from "../../src/lib/types.ts";

const P = (o: Partial<Product>): Product => ({
  id: "p", slug: "p", sku: null, name: "Product", summary: "", category: "vegetables", subcategoryId: null, price: 10, mrp: 10,
  unit: "500 g", unitType: "kg", weightGrams: 500, stock: 50, availability: "AVAILABLE", farmerId: "f", imageUrl: null, images: [],
  emoji: "🌱", organic: false, tags: [], harvestedDaysAgo: 0, perishable: true, isSample: false, parentId: null, createdAt: 0, ...o,
});
const ctx = { categoryName: (id: string) => ({ vegetables: "Vegetables", fruits: "Fruits" } as Record<string, string>)[id] ?? "", subcategoryName: () => "" };
const list = [
  P({ id: "t", name: "Tomatoes", price: 32, mrp: 40, farmerId: "f1", salesRank: 2 }),
  P({ id: "o", name: "Onions", price: 45, mrp: 45, farmerId: "f2", salesRank: 1 }),
  P({ id: "b", name: "Country Brinjal", price: 28, mrp: 35, farmerId: "f1", salesRank: null }),
  P({ id: "m", name: "Banganapalli Mango", category: "fruits", price: 120, mrp: 150, farmerId: "f2", tags: ["mamidi"] }),
];

test("edit distance: one typo, swapped letters, gives up early when too different", () => {
  assert.equal(editDistance("tomatos", "tomatoes"), 1);
  assert.equal(editDistance("onoin", "onion"), 1, "two swapped letters count as one change");
  assert.equal(editDistance("brinjl", "brinjal"), 1);
  assert.equal(editDistance("apple", "onions", 2), 3, "far apart → stops at max + 1");
});

test("typo correction uses only words that exist in the catalogue", () => {
  const vocab = searchVocabulary(list, ctx);
  assert.ok(vocab.includes("tomatoes") && vocab.includes("mamidi") && vocab.includes("fruits"));
  assert.equal(correctQuery("tomatos", vocab), "tomatoes");
  assert.equal(correctQuery("onoin", vocab), "onions", "typo in the singular still finds the plural name");
  assert.equal(correctQuery("brinjl", vocab), "brinjal");
  assert.equal(correctQuery("tomato", vocab), null, "a correct start of a word is not 'corrected'");
  assert.equal(correctQuery("xyzzy", vocab), null, "nothing close → no made-up suggestion");
  assert.equal(correctQuery("ab", vocab), null, "very short words are left alone");
  assert.equal(correctQuery("rage", [...vocab, "ragimalt"]), null, "a short word is never stretched into a longer one");
});

test("search with correction: exact results first; corrected only when nothing matched; says when it corrected", () => {
  assert.deepEqual(searchWithCorrection(list, "tomato", ctx), { results: [list[0]], correctedTo: null });
  const r = searchWithCorrection(list, "tomatos", ctx);
  assert.deepEqual([r.results.map((p) => p.id), r.correctedTo], [["t"], "tomatoes"]);
  assert.deepEqual(searchWithCorrection(list, "mango", ctx).results.map((p) => p.id), ["m"]);
  assert.deepEqual(searchWithCorrection(list, "pineapple", ctx), { results: [], correctedTo: null });
});

test("best selling and biggest discount sorting; products without sales go last; sold-out last of all", () => {
  // best selling: rank 1, rank 2, then the ones with no sales by name (Banganapalli Mango, Country Brinjal)
  assert.deepEqual(sortProducts(list, "popular").map((p) => p.id), ["o", "t", "m", "b"]);
  // discount: all three offers are 20 % off → cheaper first; Onions (no offer) last
  assert.deepEqual(sortProducts(list, "discount").map((p) => p.id), ["b", "t", "m", "o"]);
  assert.equal(discountPercent({ price: 32, mrp: 40 }), 20);
  assert.equal(discountPercent({ price: 45, mrp: 45 }), 0);
  const withSoldOut = [...list, P({ id: "z", name: "Zucchini", price: 1, mrp: 100, stock: 0, salesRank: 1 })];
  assert.equal(sortProducts(withSoldOut, "discount").at(-1)!.id, "z");
  assert.equal(sortProducts(withSoldOut, "popular").at(-1)!.id, "z");
});

test("farmer and 'on offer' filters, and they survive the page link", () => {
  assert.deepEqual(applyFilters(list, { ...EMPTY_FILTERS, farmers: ["f1"] }).map((p) => p.id), ["t", "b"]);
  assert.deepEqual(applyFilters(list, { ...EMPTY_FILTERS, offer: true }).map((p) => p.id), ["t", "b", "m"]);
  assert.deepEqual(applyFilters(list, { ...EMPTY_FILTERS, offer: true, farmers: ["f2"] }).map((p) => p.id), ["m"]);
  const f = { ...EMPTY_FILTERS, farmers: ["cfarmer0000000001"], offer: true, sort: "popular" as const };
  const qs = filtersToParams(f);
  assert.equal(qs, "farmer=cfarmer0000000001&offer=1&sort=popular");
  assert.deepEqual(filtersFromParams(Object.fromEntries(new URLSearchParams(qs))), f);
  assert.deepEqual(filtersFromParams({ farmer: "<script>", offer: "yes", sort: "hacked" }).farmers, []);
  assert.equal(filtersFromParams({ offer: "yes" }).offer, false);
  assert.equal(filtersFromParams({ sort: "hacked" }).sort, "relevance");
});

test("search insights: most searched, found-nothing and typo lists from the anonymous log", () => {
  const s = searchInsights([
    { query: "tomato", results: 3, correctedTo: null }, { query: "tomato", results: 3, correctedTo: null },
    { query: "dragon fruit", results: 0, correctedTo: null }, { query: "tomatos", results: 1, correctedTo: "tomatoes" },
  ]);
  assert.equal(s.total, 4);
  assert.deepEqual(s.topSearches[0], { query: "tomato", count: 2 });
  assert.deepEqual(s.notFound, [{ query: "dragon fruit", count: 1 }]);
  assert.deepEqual(s.typosFixed, [{ query: "tomatos → tomatoes", count: 1 }]);
});

test("search filters are PostgreSQL-ready: case is ignored on PostgreSQL too", async () => {
  const file = "../../src/lib/dbText.ts"; // loaded twice (fresh copies) to read DATABASE_URL each time
  const sqlite = await import(`${file}?sqlite`);
  assert.deepEqual(sqlite.textMatch("tom"), { contains: "tom" }, "SQLite: plain contains (LIKE already ignores case)");
  const before = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/nadendla";
  const pg = await import(`${file}?postgres`);
  process.env.DATABASE_URL = before;
  assert.deepEqual(pg.textMatch("tom"), { contains: "tom", mode: "insensitive" });
});
