// CATALOGUE RULES – stock status, units & weights, links (slugs), specifications, search, filters, sorting.
// Plain functions with no database or browser code, so they work everywhere and are unit-tested
// (tests/unit/productRules.test.ts). The pages and the server both use these, so they always agree.
import type { Product } from "./types";

// ---------------------------------------------------------------------------
// Stock & availability
// ---------------------------------------------------------------------------

/** At or below this many left, a product shows "Low stock – only N left". */
export const LOW_STOCK_AT = 10;

export const AVAILABILITY = ["AVAILABLE", "COMING_SOON", "UNAVAILABLE"] as const;
export type Availability = (typeof AVAILABILITY)[number];

export type StockCode = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "COMING_SOON" | "UNAVAILABLE";
export const STOCK_LABEL: Record<StockCode, string> = {
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  OUT_OF_STOCK: "Out of stock",
  COMING_SOON: "Coming soon",
  UNAVAILABLE: "Temporarily unavailable",
};

/**
 * What customers see, and whether it can be bought. Uses only the real stock number from the database.
 *  - COMING_SOON / UNAVAILABLE are set by the seller or admin and always block buying.
 *  - Otherwise: 0 → Out of stock, 1–10 → Low stock ("Only N left"), more → In stock.
 */
export function stockStatus(p: { stock: number; availability: string }): { code: StockCode; label: string; buyable: boolean } {
  if (p.availability === "COMING_SOON") return { code: "COMING_SOON", label: STOCK_LABEL.COMING_SOON, buyable: false };
  if (p.availability === "UNAVAILABLE") return { code: "UNAVAILABLE", label: STOCK_LABEL.UNAVAILABLE, buyable: false };
  if (p.stock <= 0) return { code: "OUT_OF_STOCK", label: STOCK_LABEL.OUT_OF_STOCK, buyable: false };
  if (p.stock <= LOW_STOCK_AT) return { code: "LOW_STOCK", label: `Only ${p.stock} left`, buyable: true };
  return { code: "IN_STOCK", label: STOCK_LABEL.IN_STOCK, buyable: true };
}

// ---------------------------------------------------------------------------
// Units & weight (read from the seller's own unit text, e.g. "500 g" – never guessed)
// ---------------------------------------------------------------------------

export const UNIT_TYPES = ["kg", "litre", "piece", "dozen", "bunch", "pack"] as const;
export type UnitType = (typeof UNIT_TYPES)[number];
export const UNIT_TYPE_LABEL: Record<string, string> = {
  kg: "By weight (g / kg)",
  litre: "By volume (ml / litre)",
  piece: "Per piece",
  dozen: "Per dozen",
  bunch: "Per bunch",
  pack: "Per pack",
};

/** "500 g" → { unitType: "kg", weightGrams: 500 }; "1 dozen" → { unitType: "dozen", weightGrams: null }. Unknown → "". */
export function parseUnit(label: string): { unitType: UnitType | ""; weightGrams: number | null } {
  const s = label.toLowerCase().replace(/,/g, ".").trim();
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kgs?|kilo(?:gram)?s?|g|gms?|grams?|ml|millilitres?|milliliters?|l|ltrs?|litres?|liters?)\b/);
  if (m) {
    const n = parseFloat(m[1]);
    const u = m[2];
    if (/^(kg|kgs|kilo)/.test(u)) return { unitType: "kg", weightGrams: Math.round(n * 1000) };
    if (/^(g|gm|gms|gram)/.test(u)) return { unitType: "kg", weightGrams: Math.round(n) };
    return { unitType: "litre", weightGrams: null };
  }
  if (/\bdozen\b/.test(s)) return { unitType: "dozen", weightGrams: null };
  if (/\bbunch(es)?\b/.test(s)) return { unitType: "bunch", weightGrams: null };
  if (/\b(pcs?|pieces?|nos?|units?|eggs?)\b/.test(s)) return { unitType: "piece", weightGrams: null };
  if (/\b(packs?|packets?|box(es)?)\b/.test(s)) return { unitType: "pack", weightGrams: null };
  return { unitType: "", weightGrams: null };
}

/** Weight bands used by the Weight filter. */
export const WEIGHT_BANDS = [
  { id: "w250", label: "Up to 250 g", min: 0, max: 250 },
  { id: "w500", label: "251 g – 500 g", min: 251, max: 500 },
  { id: "w1000", label: "501 g – 1 kg", min: 501, max: 1000 },
  { id: "w1000p", label: "Above 1 kg", min: 1001, max: Infinity },
] as const;

// ---------------------------------------------------------------------------
// Links, tags, specifications
// ---------------------------------------------------------------------------

/** "Fresh Tomatoes (500 g)" → "fresh-tomatoes-500-g". Letters and numbers only, max 80 characters. */
export function slugify(s: string): string {
  return s
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "") || "product";
}

/** Tags are stored lower-case, trimmed, 1–30 characters, letters/numbers/spaces/hyphens. */
export function normaliseTag(t: string): string | null {
  const s = t.trim().toLowerCase().replace(/\s+/g, " ");
  return /^[a-z0-9][a-z0-9 -]{0,29}$/.test(s) ? s : null;
}

export interface Spec { label: string; value: string }

/** Reads the specifications saved by the seller. Anything malformed is ignored (never invented). */
export function parseSpecs(json: string | null | undefined): Spec[] {
  try {
    const v = JSON.parse(json ?? "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((x) => x && typeof x.label === "string" && typeof x.value === "string" && x.label.trim() && x.value.trim())
      .slice(0, 30)
      .map((x) => ({ label: x.label.trim().slice(0, 60), value: x.value.trim().slice(0, 300) }));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Pack sizes: one card per product "family" (main product + its other sizes)
// ---------------------------------------------------------------------------

export const familyId = (p: { id: string; parentId: string | null }) => p.parentId ?? p.id;

/** Keeps one product per family (the main product when it is on sale, otherwise the first size). */
export function onePerFamily<T extends { id: string; parentId: string | null }>(list: T[]): T[] {
  const chosen = new Map<string, T>();
  for (const p of list) {
    const key = familyId(p);
    const cur = chosen.get(key);
    if (!cur || (cur.parentId !== null && p.parentId === null)) chosen.set(key, p);
  }
  // Each family appears where its FIRST member was in the list (keeps sorting by price, name…).
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of list) {
    const key = familyId(p);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(chosen.get(key)!);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Search (product name, category, subcategory, tags, keywords in the description)
// ---------------------------------------------------------------------------

export interface SearchContext {
  categoryName: (id: string) => string;
  subcategoryName: (id: string | null) => string;
}

/** 0 = no match. Higher = better. Every word typed must appear somewhere. */
export function searchScore(p: Product, query: string, ctx: SearchContext): number {
  const words = query.toLowerCase().split(/\s+/).map((w) => w.trim()).filter(Boolean).slice(0, 8);
  if (words.length === 0) return 0;
  const name = p.name.toLowerCase();
  const cat = ctx.categoryName(p.category).toLowerCase();
  const sub = ctx.subcategoryName(p.subcategoryId).toLowerCase();
  const tags = p.tags.join(" ").toLowerCase();
  const text = `${p.summary} ${p.unit}`.toLowerCase();
  let score = 0;
  for (const w of words) {
    let s = 0;
    if (name.startsWith(w)) s = 100;
    else if (name.split(/[^a-z0-9]+/).some((x) => x.startsWith(w))) s = 80;
    else if (name.includes(w)) s = 60;
    else if (sub.includes(w)) s = 45;
    else if (cat.includes(w)) s = 40;
    else if (tags.includes(w)) s = 30;
    else if (text.includes(w)) s = 15;
    if (s === 0) return 0;
    score += s;
  }
  return score;
}

export function searchProducts(list: Product[], query: string, ctx: SearchContext): Product[] {
  return list
    .map((p) => ({ p, s: searchScore(p, query, ctx) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name))
    .map((x) => x.p);
}

/** Percent below MRP (0 when not on offer). */
export const discountPercent = (p: { price: number; mrp: number }) => (p.mrp > p.price && p.mrp > 0 ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0);

// ---- Typo tolerance ("tomatos" → "tomatoes", "onoin" → "onion") ----
/** Edit distance with swapped neighbours counted as one change; gives up early above `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** The words customers can search for, taken only from real product names, tags, categories and subcategories. */
export function searchVocabulary(list: Product[], ctx: SearchContext): string[] {
  const words = new Set<string>();
  const add = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3).forEach((w) => words.add(w));
  for (const p of list) { add(p.name); p.tags.forEach(add); add(ctx.categoryName(p.category)); add(ctx.subcategoryName(p.subcategoryId)); }
  return [...words];
}

/**
 * "Did you mean …?" – fixes small typos word by word, using only words that exist in the catalogue.
 * Words of 4+ letters may differ by 1 letter (7+ letters: 2). Returns null when nothing needed fixing.
 */
export function correctQuery(query: string, vocabulary: string[]): string | null {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const vocab = new Set(vocabulary);
  let changed = false;
  const fixed = words.map((w) => {
    if (w.length < 4 || vocab.has(w) || vocabulary.some((v) => v.startsWith(w))) return w;
    const max = w.length >= 7 ? 2 : 1;
    let best: string | null = null, bestD = max + 1;
    for (const v of vocabulary) {
      // compare with the whole word, and (for words of 5+ letters) with its start ("onoin" ≈ "onion…" → "onions").
      // Short words only match whole words, so a short word is never stretched into a longer one ("rag" ≠ "ragi…").
      const d = Math.min(editDistance(w, v, max), w.length >= 5 && v.length > w.length ? editDistance(w, v.slice(0, w.length), max) : max + 1);
      if (d < bestD || (d === bestD && best !== null && v.length < best.length)) { best = v; bestD = d; }
    }
    if (best && bestD <= max) { changed = true; return best; }
    return w;
  });
  return changed ? fixed.join(" ") : null;
}

/**
 * Search with typo help: exact results first; if there are none, try the corrected words.
 * `correctedTo` is set when the results are for the corrected words (so the page can say so).
 */
export function searchWithCorrection(list: Product[], query: string, ctx: SearchContext): { results: Product[]; correctedTo: string | null } {
  const exact = searchProducts(list, query, ctx);
  if (exact.length) return { results: exact, correctedTo: null };
  const fixed = correctQuery(query, searchVocabulary(list, ctx));
  if (!fixed) return { results: [], correctedTo: null };
  const results = searchProducts(list, fixed, ctx);
  return { results, correctedTo: results.length ? fixed : null };
}

// ---------------------------------------------------------------------------
// Filters & sorting (listing pages). All filters work together.
// ---------------------------------------------------------------------------

export const SORTS = [
  { id: "relevance", label: "Relevance" },
  { id: "price_asc", label: "Price: Low to High" },
  { id: "price_desc", label: "Price: High to Low" },
  { id: "name_asc", label: "Name: A to Z" },
  { id: "name_desc", label: "Name: Z to A" },
  { id: "newest", label: "Newest First" },
  { id: "popular", label: "Best Selling" },
  { id: "discount", label: "Biggest Discount" },
] as const;
export type SortId = (typeof SORTS)[number]["id"];

export const PRODUCT_TYPES = [
  { id: "organic", label: "Organic" },
  { id: "regular", label: "Not marked organic" },
] as const;

export interface ListFilters {
  categories: string[];
  subcategories: string[];
  minPrice: number | null;
  maxPrice: number | null;
  availability: StockCode[];
  types: string[]; // organic | regular
  weights: string[]; // WEIGHT_BANDS ids
  units: string[]; // UNIT_TYPES
  farmers: string[]; // farmer ids
  offer: boolean; // only products sold below MRP
  sort: SortId;
}

export const EMPTY_FILTERS: ListFilters = {
  categories: [], subcategories: [], minPrice: null, maxPrice: null,
  availability: [], types: [], weights: [], units: [], farmers: [], offer: false, sort: "relevance",
};

/** How many filters are switched on (for the "Filters (3)" button). Sorting is not counted. */
export function activeFilterCount(f: ListFilters): number {
  return f.categories.length + f.subcategories.length + f.availability.length + f.types.length + f.weights.length + f.units.length +
    (f.farmers?.length ?? 0) + (f.offer ? 1 : 0) + (f.minPrice !== null || f.maxPrice !== null ? 1 : 0);
}

export function applyFilters(list: Product[], f: ListFilters): Product[] {
  return list.filter((p) => {
    if (f.categories.length && !f.categories.includes(p.category)) return false;
    if (f.subcategories.length && !(p.subcategoryId && f.subcategories.includes(p.subcategoryId))) return false;
    if (f.minPrice !== null && p.price < f.minPrice) return false;
    if (f.maxPrice !== null && p.price > f.maxPrice) return false;
    if (f.availability.length && !f.availability.includes(stockStatus(p).code)) return false;
    if (f.types.length && !f.types.includes(p.organic ? "organic" : "regular")) return false;
    if (f.units.length && !f.units.includes(p.unitType)) return false;
    if (f.farmers?.length && !f.farmers.includes(p.farmerId)) return false;
    if (f.offer && !(p.mrp > p.price)) return false;
    if (f.weights.length) {
      if (p.weightGrams === null) return false;
      const g = p.weightGrams;
      if (!WEIGHT_BANDS.some((b) => f.weights.includes(b.id) && g >= b.min && g <= b.max)) return false;
    }
    return true;
  });
}

/** Sorts a copy. Items that cannot be bought always go after the ones that can. */
export function sortProducts(list: Product[], sort: SortId): Product[] {
  const l = [...list];
  if (sort === "price_asc") l.sort((a, b) => a.price - b.price);
  else if (sort === "price_desc") l.sort((a, b) => b.price - a.price);
  else if (sort === "name_asc") l.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "name_desc") l.sort((a, b) => b.name.localeCompare(a.name));
  else if (sort === "newest") l.sort((a, b) => b.createdAt - a.createdAt);
  else if (sort === "popular") l.sort((a, b) => (a.salesRank ?? Infinity) - (b.salesRank ?? Infinity) || a.name.localeCompare(b.name));
  else if (sort === "discount") l.sort((a, b) => discountPercent(b) - discountPercent(a) || a.price - b.price);
  return l.sort((a, b) => Number(!stockStatus(a).buyable) - Number(!stockStatus(b).buyable)); // stable sort keeps the order above
}

// ---- Filters ⇄ link (so a filtered page can be shared or refreshed) ----
const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(",") : v ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 30);
const num = (v: string | string[] | undefined) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 && String(Array.isArray(v) ? v[0] : v ?? "").trim() !== "" ? Math.floor(n) : null;
};

export function filtersFromParams(sp: Record<string, string | string[] | undefined>): ListFilters {
  const sort = (Array.isArray(sp.sort) ? sp.sort[0] : sp.sort) as SortId;
  return {
    categories: list(sp.cat),
    subcategories: list(sp.sub),
    minPrice: num(sp.min),
    maxPrice: num(sp.max),
    availability: list(sp.avail).filter((x): x is StockCode => x in STOCK_LABEL),
    types: list(sp.type).filter((x) => PRODUCT_TYPES.some((t) => t.id === x)),
    weights: list(sp.w).filter((x) => WEIGHT_BANDS.some((b) => b.id === x)),
    units: list(sp.unit).filter((x) => (UNIT_TYPES as readonly string[]).includes(x)),
    farmers: list(sp.farmer).filter((x) => /^[a-z0-9]{10,40}$/i.test(x)),
    offer: (Array.isArray(sp.offer) ? sp.offer[0] : sp.offer) === "1",
    sort: SORTS.some((s) => s.id === sort) ? sort : "relevance",
  };
}

export function filtersToParams(f: ListFilters, keep: Record<string, string> = {}): string {
  const p = new URLSearchParams(keep);
  const set = (k: string, v: string[]) => { if (v.length) p.set(k, v.join(",")); };
  set("cat", f.categories); set("sub", f.subcategories); set("avail", f.availability);
  set("type", f.types); set("w", f.weights); set("unit", f.units); set("farmer", f.farmers ?? []);
  if (f.offer) p.set("offer", "1");
  if (f.minPrice !== null) p.set("min", String(f.minPrice));
  if (f.maxPrice !== null) p.set("max", String(f.maxPrice));
  if (f.sort !== "relevance") p.set("sort", f.sort);
  return p.toString();
}

// ---------------------------------------------------------------------------
// INPUT CHECKS for the admin APIs and the farmer forms.
// Never trust what is sent: every field is checked and cleaned here. Returns either the clean
// values or a plain-English error. (Category / subcategory / farmer existence is checked in the database.)
// ---------------------------------------------------------------------------

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
type Raw = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : null);
const multiline = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim() : null);
const whole = (v: unknown, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const bool = (v: unknown) => v === true || v === "true" || v === "on" || v === 1 || v === "1";
const has = (o: Raw, k: string) => Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined;
/** Photos may come from our own uploads ("/api/uploads/…") or a secure https link. */
export const isImageUrl = (u: string) => /^\/api\/uploads\/[\w-]+\.(jpg|png|webp)$/.test(u) || /^https:\/\/[^\s"'<>]{4,500}$/.test(u);
export const MAX_PRICE = 100_000;

export interface ProductInput {
  name: string; description: string; category: string; subcategoryId: string | null; sku: string | null;
  price: number; mrp: number; unit: string; unitType: string; weightGrams: number | null; stock: number;
  availability: Availability; specs: Spec[]; tags: string[]; organic: boolean; isActive: boolean;
  imageUrl: string | null; emoji: string; parentId: string | null; farmerId: string | null; harvestedAt: Date | null;
  /** PRE-ORDER (prepared in Phase 3; booking opens in Phase 6) – kept apart from `stock` */
  preorderEnabled: boolean; preorderAvailableFrom: Date | null; preorderLimit: number | null; preorderNote: string;
}

/**
 * Checks a product. `partial` = an update: only the fields that were sent are checked and returned.
 * When the unit text changes and no weight/unit type is given, they are read from the unit text.
 */
export function checkProductInput(raw: unknown, partial = false): Checked<Partial<ProductInput>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Send the product as a JSON object." };
  const o = raw as Raw;
  const out: Partial<ProductInput> = {};
  const need = (k: string) => !partial || has(o, k);

  if (need("name")) { const v = str(o.name); if (!v || v.length < 2 || v.length > 80) return { ok: false, error: "Name must be 2–80 characters." }; out.name = v; }
  if (need("category")) { const v = str(o.category); if (!v || !/^[a-z0-9-]{2,40}$/.test(v)) return { ok: false, error: "Choose a category." }; out.category = v; }
  if (need("unit")) { const v = str(o.unit); if (!v || v.length > 30) return { ok: false, error: "Enter the unit, e.g. 500 g or 1 kg (max 30 characters)." }; out.unit = v; }
  if (need("price")) { const v = whole(o.price, 1, MAX_PRICE); if (v === null) return { ok: false, error: "Price must be a whole number of rupees from ₹1 to ₹1,00,000." }; out.price = v; }
  if (!partial && !has(o, "stock")) out.stock = 0;
  if (has(o, "stock")) { const v = whole(o.stock, 0, 100_000); if (v === null) return { ok: false, error: "Stock must be a whole number from 0 to 1,00,000." }; out.stock = v; }

  if (has(o, "mrp") && !(o.mrp === null || o.mrp === "")) {
    const v = whole(o.mrp, 1, MAX_PRICE);
    if (v === null) return { ok: false, error: "Original price (MRP) must be a whole number of rupees." };
    out.mrp = v;
  } else if (!partial || has(o, "mrp")) out.mrp = out.price; // no discount
  if (out.mrp !== undefined && out.price !== undefined && out.mrp < out.price) return { ok: false, error: "Original price (MRP) cannot be lower than the selling price." };

  if (has(o, "description")) { const v = multiline(o.description) ?? ""; if (v.length > 3000) return { ok: false, error: "Description is too long (max 3000 characters)." }; out.description = v; }
  else if (!partial) out.description = "";
  if (has(o, "subcategoryId")) { const v = o.subcategoryId === null || o.subcategoryId === "" ? null : str(o.subcategoryId); if (v !== null && !/^[a-z0-9]{10,40}$/i.test(v)) return { ok: false, error: "Unknown subcategory." }; out.subcategoryId = v; }
  if (has(o, "sku")) { const v = o.sku === null || o.sku === "" ? null : str(o.sku); if (v !== null && !/^[A-Za-z0-9._-]{1,40}$/.test(v)) return { ok: false, error: "SKU may use letters, numbers, dot, dash and underscore (max 40)." }; out.sku = v; }
  if (has(o, "availability")) { const v = str(o.availability)?.toUpperCase(); if (!v || !(AVAILABILITY as readonly string[]).includes(v)) return { ok: false, error: "Availability must be AVAILABLE, COMING_SOON or UNAVAILABLE." }; out.availability = v as Availability; }
  else if (!partial) out.availability = "AVAILABLE";
  if (has(o, "organic")) out.organic = bool(o.organic); else if (!partial) out.organic = false;
  if (has(o, "isActive")) out.isActive = bool(o.isActive); else if (!partial) out.isActive = true;
  if (has(o, "imageUrl")) { const v = o.imageUrl === null || o.imageUrl === "" ? null : str(o.imageUrl); if (v !== null && !isImageUrl(v)) return { ok: false, error: "Photo link must be an uploaded photo or an https:// link." }; out.imageUrl = v; }
  if (has(o, "emoji")) { const v = str(o.emoji); if (!v || v.length > 8) return { ok: false, error: "Emoji must be one emoji." }; out.emoji = v; }
  if (has(o, "parentId")) { const v = o.parentId === null || o.parentId === "" ? null : str(o.parentId); if (v !== null && !/^[a-z0-9]{10,40}$/i.test(v)) return { ok: false, error: "Unknown main product for this pack size." }; out.parentId = v; }
  if (has(o, "farmerId")) { const v = str(o.farmerId); if (!v || !/^[a-z0-9]{10,40}$/i.test(v)) return { ok: false, error: "Unknown farmer." }; out.farmerId = v; }
  if (has(o, "harvestedAt")) { const d = new Date(String(o.harvestedAt)); if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 86_400_000) return { ok: false, error: "Harvest date is not valid." }; out.harvestedAt = d; }

  if (has(o, "preorderEnabled")) out.preorderEnabled = bool(o.preorderEnabled);
  if (has(o, "preorderAvailableFrom")) {
    if (o.preorderAvailableFrom === null || o.preorderAvailableFrom === "") out.preorderAvailableFrom = null;
    else { const d = new Date(String(o.preorderAvailableFrom)); if (Number.isNaN(d.getTime())) return { ok: false, error: "Expected availability date is not valid (use e.g. 2027-04-01)." }; out.preorderAvailableFrom = d; }
  }
  if (has(o, "preorderLimit")) { const v = o.preorderLimit === null || o.preorderLimit === "" ? null : whole(o.preorderLimit, 1, 100_000); if (v === null && !(o.preorderLimit === null || o.preorderLimit === "")) return { ok: false, error: "Pre-order limit must be a whole number from 1 to 1,00,000 (or empty)." }; out.preorderLimit = v; }
  if (has(o, "preorderNote")) { const v = multiline(o.preorderNote) ?? ""; if (v.length > 200) return { ok: false, error: "Pre-order note is too long (max 200)." }; out.preorderNote = v; }

  if (has(o, "specs")) {
    const arr = Array.isArray(o.specs) ? o.specs : null;
    if (!arr || arr.length > 30) return { ok: false, error: "Specifications must be a list of { label, value } (max 30)." };
    const specs: Spec[] = [];
    for (const x of arr) {
      const label = str((x as Raw)?.label), value = str((x as Raw)?.value);
      if (!label || !value || label.length > 60 || value.length > 300) return { ok: false, error: "Each specification needs a label (max 60) and a value (max 300)." };
      specs.push({ label, value });
    }
    out.specs = specs;
  } else if (!partial) out.specs = [];

  if (has(o, "tags")) {
    const arr = Array.isArray(o.tags) ? o.tags : typeof o.tags === "string" ? o.tags.split(",") : null;
    if (!arr) return { ok: false, error: "Tags must be a list of words." };
    const tags = [...new Set(arr.map((t) => normaliseTag(String(t))).filter((t): t is string => !!t))];
    if (tags.length > 20) return { ok: false, error: "At most 20 tags per product." };
    out.tags = tags;
  } else if (!partial) out.tags = [];

  // Weight and unit type: use the values sent, otherwise read them from the unit text.
  if (has(o, "unitType")) { const v = str(o.unitType) ?? ""; if (v && !(UNIT_TYPES as readonly string[]).includes(v)) return { ok: false, error: `Unit type must be one of: ${UNIT_TYPES.join(", ")}.` }; out.unitType = v; }
  if (has(o, "weightGrams")) { const v = o.weightGrams === null || o.weightGrams === "" ? null : whole(o.weightGrams, 1, 100_000); if (v === null && !(o.weightGrams === null || o.weightGrams === "")) return { ok: false, error: "Weight must be a whole number of grams (1 – 1,00,000)." }; out.weightGrams = v; }
  if (out.unit !== undefined) {
    const parsed = parseUnit(out.unit);
    if (out.unitType === undefined) out.unitType = parsed.unitType;
    if (out.weightGrams === undefined) out.weightGrams = parsed.weightGrams;
  }
  return { ok: true, value: out };
}

export interface CategoryInput { id: string; name: string; description: string; emoji: string; status: string; perishable: boolean; sortOrder: number; imageUrl: string | null }

// PRODUCT POLICY: Nadendla Farms does not sell dairy. No dairy category may be created, shown or used.
export const EXCLUDED_CATEGORY_IDS = ["dairy"];
export const isExcludedCategory = (c: { id?: string | null; name?: string | null }) =>
  EXCLUDED_CATEGORY_IDS.includes(c.id ?? "") || /\bdairy\b/i.test(`${c.id ?? ""} ${c.name ?? ""}`);

export function checkCategoryInput(raw: unknown, partial = false): Checked<Partial<CategoryInput>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Send the category as a JSON object." };
  const o = raw as Raw;
  const out: Partial<CategoryInput> = {};
  if (!partial) { const v = str(o.id) ?? (str(o.name) ? slugify(str(o.name)!) : null); if (!v || !/^[a-z0-9-]{2,40}$/.test(v)) return { ok: false, error: "Category id must be 2–40 lower-case letters, numbers or dashes." }; out.id = v; }
  if (!partial || has(o, "name")) { const v = str(o.name); if (!v || v.length < 2 || v.length > 40) return { ok: false, error: "Category name must be 2–40 characters." }; out.name = v; }
  if (has(o, "description")) { const v = multiline(o.description) ?? ""; if (v.length > 500) return { ok: false, error: "Description is too long (max 500)." }; out.description = v; }
  if (has(o, "emoji")) { const v = str(o.emoji); if (!v || v.length > 8) return { ok: false, error: "Emoji must be one emoji." }; out.emoji = v; }
  if (has(o, "status")) { const v = str(o.status)?.toUpperCase(); if (!v || !["ACTIVE", "COMING_SOON", "HIDDEN"].includes(v)) return { ok: false, error: "Status must be ACTIVE, COMING_SOON or HIDDEN." }; out.status = v; }
  if (has(o, "perishable")) out.perishable = bool(o.perishable);
  if (has(o, "sortOrder")) { const v = whole(o.sortOrder, 0, 100_000); if (v === null) return { ok: false, error: "Sort order must be a whole number." }; out.sortOrder = v; }
  if (has(o, "imageUrl")) { const v = o.imageUrl === null || o.imageUrl === "" ? null : str(o.imageUrl); if (v !== null && !isImageUrl(v)) return { ok: false, error: "Photo link must be an uploaded photo or an https:// link." }; out.imageUrl = v; }
  // (hiding an old dairy row is still allowed, so an older database can be tidied up in Admin → Categories)
  if (isExcludedCategory({ id: out.id, name: out.name }) && out.status !== "HIDDEN") return { ok: false, error: "Nadendla Farms does not sell dairy products." };
  return { ok: true, value: out };
}

export interface BatchInput { productId: string; qrCode: string | null; harvestDate: Date; harvestTime: string | null; farmLocation: string; originDetails: string; quantity: number | null }

/** Checks a harvest batch. The harvest date cannot be in the future; the time is optional ("06:30"). */
export function checkBatchInput(raw: unknown, partial = false, now = new Date()): Checked<Partial<BatchInput>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Send the batch as a JSON object." };
  const o = raw as Raw;
  const out: Partial<BatchInput> = {};
  if (!partial) { const v = str(o.productId); if (!v || !/^[a-z0-9]{10,40}$/i.test(v)) return { ok: false, error: "Choose the product this batch belongs to." }; out.productId = v; }
  if (has(o, "qrCode") && o.qrCode !== null && o.qrCode !== "") { const v = str(o.qrCode)?.toUpperCase(); if (!v || !/^[A-Z0-9-]{4,40}$/.test(v)) return { ok: false, error: "QR code must be 4–40 letters, numbers or dashes." }; out.qrCode = v; }
  else if (!partial) out.qrCode = null; // the server makes one
  if (!partial || has(o, "harvestDate")) {
    const v = str(o.harvestDate);
    const m = v?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
    if (!d || Number.isNaN(d.getTime()) || d.getUTCDate() !== +m![3]) return { ok: false, error: "Harvest date must be a real date like 2026-11-27." };
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + 86_400_000; // allow time-zone difference
    if (d.getTime() > today) return { ok: false, error: "Harvest date cannot be in the future." };
    out.harvestDate = d;
  }
  if (has(o, "harvestTime")) { const v = o.harvestTime === null || o.harvestTime === "" ? null : str(o.harvestTime); if (v !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return { ok: false, error: "Harvest time must look like 06:30 (24-hour)." }; out.harvestTime = v; }
  else if (!partial) out.harvestTime = null;
  if (!partial || has(o, "farmLocation")) { const v = str(o.farmLocation); if (!v || v.length < 2 || v.length > 120) return { ok: false, error: "Enter the farm location (village / district), 2–120 characters." }; out.farmLocation = v; }
  if (has(o, "originDetails")) { const v = multiline(o.originDetails) ?? ""; if (v.length > 500) return { ok: false, error: "Origin details are too long (max 500)." }; out.originDetails = v; }
  else if (!partial) out.originDetails = "";
  if (has(o, "quantity")) { const v = o.quantity === null || o.quantity === "" ? null : whole(o.quantity, 1, 1_000_000); if (v === null && !(o.quantity === null || o.quantity === "")) return { ok: false, error: "Quantity must be a whole number." }; out.quantity = v; }
  else if (!partial) out.quantity = null;
  return { ok: true, value: out };
}
