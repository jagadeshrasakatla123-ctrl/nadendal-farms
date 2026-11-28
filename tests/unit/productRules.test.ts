// Unit tests for the catalogue rules in src/lib/productRules.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyFilters, checkBatchInput, checkCategoryInput, checkProductInput, EMPTY_FILTERS, filtersFromParams, filtersToParams,
  onePerFamily, parseSpecs, parseUnit, searchProducts, slugify, sortProducts, stockStatus, LOW_STOCK_AT,
} from "../../src/lib/productRules.ts";
import type { Product } from "../../src/lib/types.ts";

const P = (o: Partial<Product>): Product => ({
  id: "p", slug: "p", sku: null, name: "Product", summary: "", category: "vegetables", subcategoryId: null, price: 10, mrp: 10,
  unit: "500 g", unitType: "kg", weightGrams: 500, stock: 50, availability: "AVAILABLE", farmerId: "f", imageUrl: null, images: [],
  emoji: "🌱", organic: false, tags: [], harvestedDaysAgo: 0, perishable: true, isSample: false, parentId: null, createdAt: 0, ...o,
});
const ctx = { categoryName: (id: string) => ({ vegetables: "Vegetables", grains: "Grains" } as Record<string, string>)[id] ?? "", subcategoryName: (id: string | null) => (id === "s1" ? "Millets" : "") };

test("stock status: in / low / out / coming soon / unavailable, and what can be bought", () => {
  assert.deepEqual(stockStatus({ stock: 50, availability: "AVAILABLE" }), { code: "IN_STOCK", label: "In stock", buyable: true });
  assert.equal(stockStatus({ stock: LOW_STOCK_AT, availability: "AVAILABLE" }).code, "LOW_STOCK");
  assert.equal(stockStatus({ stock: 3, availability: "AVAILABLE" }).label, "Only 3 left");
  assert.deepEqual(stockStatus({ stock: 0, availability: "AVAILABLE" }), { code: "OUT_OF_STOCK", label: "Out of stock", buyable: false });
  assert.equal(stockStatus({ stock: 99, availability: "COMING_SOON" }).buyable, false, "coming soon never buyable, even with stock");
  assert.equal(stockStatus({ stock: 99, availability: "UNAVAILABLE" }).code, "UNAVAILABLE");
});

test("units and weights are read from the seller's unit text, never guessed", () => {
  assert.deepEqual(parseUnit("500 g"), { unitType: "kg", weightGrams: 500 });
  assert.deepEqual(parseUnit("1 kg"), { unitType: "kg", weightGrams: 1000 });
  assert.deepEqual(parseUnit("1.5kg"), { unitType: "kg", weightGrams: 1500 });
  assert.deepEqual(parseUnit("250gms"), { unitType: "kg", weightGrams: 250 });
  assert.deepEqual(parseUnit("500 ml"), { unitType: "litre", weightGrams: null });
  assert.deepEqual(parseUnit("1 dozen"), { unitType: "dozen", weightGrams: null });
  assert.deepEqual(parseUnit("12 pcs"), { unitType: "piece", weightGrams: null });
  assert.deepEqual(parseUnit("1 bunch"), { unitType: "bunch", weightGrams: null });
  assert.deepEqual(parseUnit("family size"), { unitType: "", weightGrams: null });
});

test("slugs are link-safe", () => {
  assert.equal(slugify("Fresh Tomatoes (500 g)"), "fresh-tomatoes-500-g");
  assert.equal(slugify("Salt & Pepper"), "salt-and-pepper");
  assert.equal(slugify("!!!"), "product");
  assert.ok(slugify("x".repeat(200)).length <= 80);
});

test("specifications: only well-formed entries are shown", () => {
  assert.deepEqual(parseSpecs('[{"label":"Variety","value":"Desi"},{"label":"","value":"x"},{"oops":1}]'), [{ label: "Variety", value: "Desi" }]);
  assert.deepEqual(parseSpecs("not json"), []);
  assert.deepEqual(parseSpecs(null), []);
});

test("one card per pack-size family; main product preferred", () => {
  const main = P({ id: "m" }), big = P({ id: "b", parentId: "m" }), other = P({ id: "o" });
  assert.deepEqual(onePerFamily([big, other, main]).map((p) => p.id), ["m", "o"], "family keeps the place of its first member");
  assert.deepEqual(onePerFamily([big, other]).map((p) => p.id), ["b", "o"], "main switched off → a size still shows");
});

test("search: name, category, subcategory, tags and description; every word must match", () => {
  const list = [
    P({ id: "t", name: "Tomatoes", tags: ["featured"] }),
    P({ id: "r", name: "Ragi", category: "grains", subcategoryId: "s1", summary: "Finger millet flour grade" }),
    P({ id: "h", name: "Honey", tags: ["forest", "raw"] }),
  ];
  assert.deepEqual(searchProducts(list, "tom", ctx).map((p) => p.id), ["t"]);
  assert.deepEqual(searchProducts(list, "millets", ctx).map((p) => p.id), ["r"], "by subcategory");
  assert.deepEqual(searchProducts(list, "grains", ctx).map((p) => p.id), ["r"], "by category");
  assert.deepEqual(searchProducts(list, "forest", ctx).map((p) => p.id), ["h"], "by tag");
  assert.deepEqual(searchProducts(list, "finger", ctx).map((p) => p.id), ["r"], "by description keyword");
  assert.deepEqual(searchProducts(list, "ragi honey", ctx), [], "all words must match");
  assert.deepEqual(searchProducts(list, "   ", ctx), []);
});

test("filters combine; sorting keeps unbuyable items last", () => {
  const list = [
    P({ id: "a", name: "Apple", price: 120, organic: true, weightGrams: 1000 }),
    P({ id: "b", name: "Banana", price: 40, unitType: "dozen", weightGrams: null }),
    P({ id: "c", name: "Carrot", price: 30, stock: 0 }),
    P({ id: "d", name: "Dates", price: 300, category: "grains", availability: "COMING_SOON" }),
  ];
  const f = (o: Partial<typeof EMPTY_FILTERS>) => applyFilters(list, { ...EMPTY_FILTERS, ...o }).map((p) => p.id);
  assert.deepEqual(f({ categories: ["vegetables"] }), ["a", "b", "c"]);
  assert.deepEqual(f({ minPrice: 35, maxPrice: 150 }), ["a", "b"]);
  assert.deepEqual(f({ availability: ["OUT_OF_STOCK", "COMING_SOON"] }), ["c", "d"]);
  assert.deepEqual(f({ types: ["organic"] }), ["a"]);
  assert.deepEqual(f({ units: ["dozen"] }), ["b"]);
  assert.deepEqual(f({ weights: ["w1000"] }), ["a"]);
  assert.deepEqual(f({ categories: ["vegetables"], types: ["regular"], maxPrice: 35 }), ["c"], "several at once");
  assert.deepEqual(sortProducts(list, "price_asc").map((p) => p.id), ["b", "a", "c", "d"], "cheapest first, unbuyable last");
  assert.deepEqual(sortProducts(list, "name_desc").map((p) => p.id), ["b", "a", "d", "c"]);
});

test("filters survive a round trip through the page link, junk is ignored", () => {
  const f = { ...EMPTY_FILTERS, categories: ["fruits", "grains"], minPrice: 10, availability: ["IN_STOCK" as const], sort: "price_desc" as const };
  const back = filtersFromParams(Object.fromEntries(new URLSearchParams(filtersToParams(f))));
  assert.deepEqual(back, f);
  const junk = filtersFromParams({ sort: "hack", avail: "BOGUS,IN_STOCK", min: "-5", w: "w250,zzz", unit: "kg,lightyear" });
  assert.equal(junk.sort, "relevance");
  assert.deepEqual(junk.availability, ["IN_STOCK"]);
  assert.equal(junk.minPrice, null);
  assert.deepEqual(junk.weights, ["w250"]);
  assert.deepEqual(junk.units, ["kg"]);
});

test("product input checks (admin API & farmer form)", () => {
  const ok = checkProductInput({ name: "Tomatoes", category: "vegetables", unit: "500 g", price: "32", stock: 10, tags: ["Featured", " seasonal "] });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.value.mrp, 32, "MRP defaults to the price");
    assert.equal(ok.value.weightGrams, 500, "weight read from the unit");
    assert.deepEqual(ok.value.tags, ["featured", "seasonal"]);
    assert.equal(ok.value.availability, "AVAILABLE");
  }
  assert.equal(checkProductInput({ name: "X", category: "vegetables", unit: "1 kg", price: 10 }).ok, false, "name too short");
  assert.equal(checkProductInput({ name: "Okra", category: "vegetables", unit: "1 kg", price: 10, mrp: 5 }).ok, false, "MRP below price");
  assert.equal(checkProductInput({ name: "Okra", category: "vegetables", unit: "1 kg", price: 1.5 }).ok, false, "whole rupees only");
  assert.equal(checkProductInput({ name: "Okra", category: "vegetables", unit: "1 kg", price: 10, imageUrl: "javascript:alert(1)" }).ok, false, "unsafe photo link");
  assert.equal(checkProductInput({ name: "Okra", category: "vegetables", unit: "1 kg", price: 10, availability: "MAYBE" }).ok, false);
  const partial = checkProductInput({ price: 45 }, true);
  assert.ok(partial.ok && Object.keys(partial.value).join() === "price", "update changes only what was sent");
});

test("category and batch input checks", () => {
  assert.ok(checkCategoryInput({ name: "Millets" }).ok, "id made from the name");
  assert.equal(checkCategoryInput({ status: "LIVE" }, true).ok, false);
  const now = new Date("2026-11-27T10:00:00Z");
  const b = checkBatchInput({ productId: "ckabc1234567", harvestDate: "2026-11-26", harvestTime: "06:30", farmLocation: "Tenali" }, false, now);
  assert.ok(b.ok && b.value.harvestDate?.toISOString() === "2026-11-26T00:00:00.000Z");
  assert.equal(checkBatchInput({ productId: "ckabc1234567", harvestDate: "2026-12-25", farmLocation: "Tenali" }, false, now).ok, false, "no future harvests");
  assert.equal(checkBatchInput({ productId: "ckabc1234567", harvestDate: "2026-02-30", farmLocation: "Tenali" }, false, now).ok, false, "no impossible dates");
  assert.equal(checkBatchInput({ productId: "ckabc1234567", harvestDate: "2026-11-26", harvestTime: "25:00", farmLocation: "Tenali" }, false, now).ok, false);
});

test("product policy: no dairy category can be created (by id or name)", () => {
  assert.match((checkCategoryInput({ id: "dairy", name: "Dairy Products" }) as any).error, /does not sell dairy/);
  assert.match((checkCategoryInput({ name: "Dairy" }) as any).error, /does not sell dairy/);
  assert.match((checkCategoryInput({ name: "Fresh Dairy Items" }) as any).error, /does not sell dairy/);
  assert.equal(checkCategoryInput({ name: "Millets" }).ok, true);
  assert.match((checkCategoryInput({ name: "Dairy Products", status: "ACTIVE" }, true) as any).error, /does not sell dairy/, "can't be opened");
  assert.equal(checkCategoryInput({ name: "Dairy Products", status: "HIDDEN" }, true).ok, true, "an old row can still be hidden");
});
