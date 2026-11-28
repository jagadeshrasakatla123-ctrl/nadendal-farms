"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useCatalog } from "@/context/CatalogContext";
import { comingSoonFor } from "@/lib/rules";
import {
  activeFilterCount, applyFilters, EMPTY_FILTERS, filtersFromParams, filtersToParams, onePerFamily, PRODUCT_TYPES,
  searchProducts, searchWithCorrection, SORTS, sortProducts, STOCK_LABEL, stockStatus, UNIT_TYPE_LABEL, WEIGHT_BANDS,
  type ListFilters, type SortId, type StockCode,
} from "@/lib/productRules";
import type { Product } from "@/lib/types";
import { EmptyState, Icon, PendingTag, inputCls } from "@/components/kit";
import ProductCard from "./ProductCard";
import Sheet from "./Sheet";

// PRODUCT LISTING – used by All products, category pages and search results.
// Filters: category, subcategory, price range, availability, product type, weight, unit, farmer, on offer – all at once.
// Sorting: price, name, newest, best selling (real orders), biggest discount. Search forgives small typos. Filters are kept in the page link, so a filtered list can be refreshed or shared.
// Works on the products already loaded for the page; cards are added 24 at a time as you scroll.

const PAGE = 24;
type Params = Record<string, string | string[] | undefined>;

export default function ProductListing({ category, query, initialParams = {} }: {
  category?: string; // category page: only this category, subcategory filter shown
  query?: string; // search results page
  initialParams?: Params;
}) {
  const { products, search, activeCategories, categories, getCategory, getFarmer } = useCatalog();
  const pathname = usePathname();
  const [filters, setFilters] = useState<ListFilters>(() => filtersFromParams(initialParams));
  const [shown, setShown] = useState(PAGE);
  const [sheetOpen, setSheetOpen] = useState(false);

  // 1. The list before filters (one card per product, other pack sizes are inside the card).
  const soon = query !== undefined ? comingSoonFor(query, categories) : null;
  const { base, correctedTo } = useMemo(() => {
    let l = products;
    let fixed: string | null = null;
    if (category) l = l.filter((p) => p.category === category);
    if (query !== undefined) {
      // A word for a section that is "coming soon" (e.g. chicken → Non-Veg) is not a typo: show that note instead.
      const r = soon ? { results: searchProducts(l, query, search), correctedTo: null } : searchWithCorrection(l, query, search);
      l = r.results; fixed = r.correctedTo;
    }
    return { base: onePerFamily(l), correctedTo: fixed };
  }, [products, category, query, search, soon]);

  // 2. Filters and sorting.
  const list = useMemo(() => sortProducts(applyFilters(base, filters), filters.sort), [base, filters]);

  // Keep the link in step with the filters (no page reload).
  useEffect(() => {
    const keep: Record<string, string> = query ? { q: query } : {};
    const qs = filtersToParams(filters, keep);
    const url = qs ? `${pathname}?${qs}` : pathname;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", url);
  }, [filters, pathname, query]);
  useEffect(() => setShown(PAGE), [filters, category, query]);

  // Load more cards when the end of the list comes into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || shown >= list.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) setShown((n) => n + PAGE); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, list.length]);

  const count = activeFilterCount(filters);
  const set = (patch: Partial<ListFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const clearAll = () => setFilters((f) => ({ ...EMPTY_FILTERS, sort: f.sort }));
  const panel = <FilterPanel base={base} filters={filters} set={set} lockedCategory={category} />;
  const chips = activeChips(filters, set, getCategory, activeCategories, (id) => getFarmer(id)?.name);

  return (
    <div className="lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-6">
      {/* Computers: filters on the left */}
      {base.length > 0 && (
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-[calc(var(--hdr)+16px)] max-h-[calc(100vh-var(--hdr)-32px)] overflow-y-auto rounded-2xl border border-line bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-extrabold">Filters</h2>
              {count > 0 && <button type="button" onClick={clearAll} className="text-xs font-bold text-brand hover:underline">Clear all</button>}
            </div>
            {panel}
          </div>
        </aside>
      )}

      <div className="min-w-0">
        {/* Bar: filters button (phones), count, sort */}
        {base.length > 0 && (
          <div className="sticky top-[var(--hdr)] z-30 -mx-4 mb-3 flex items-center gap-2 border-b border-line bg-page/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <button type="button" onClick={() => setSheetOpen(true)} className="flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-sm font-bold transition hover:border-brand lg:hidden">
              <Icon name="filter" className="h-4 w-4" /> Filters{count > 0 && <span className="tnum rounded-full bg-brand px-1.5 text-[11px] text-white">{count}</span>}
            </button>
            <p className="hidden text-sm text-muted sm:block" aria-live="polite"><span className="tnum font-bold text-ink">{list.length}</span> {list.length === 1 ? "product" : "products"}</p>
            <label className="ml-auto flex items-center gap-2 text-sm">
              <span className="hidden text-muted sm:inline">Sort by</span>
              <select value={filters.sort} onChange={(e) => set({ sort: e.target.value as SortId })} aria-label="Sort products"
                className="h-10 rounded-xl border border-line bg-white px-2 text-sm font-semibold outline-none transition focus:border-brand">
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.id === "relevance" && query === undefined ? "Recommended" : s.label}</option>)}
              </select>
            </label>
          </div>
        )}

        {correctedTo && (
          <p className="mb-3 rounded-xl bg-turmeric-50 px-3 py-2 text-sm text-turmeric-ink" role="status">
            No exact match for “{query}”. Showing results for <b>“{correctedTo}”</b>.
          </p>
        )}

        {chips.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {chips.map((c) => (
              <button key={c.key} type="button" onClick={c.remove} aria-label={`Remove filter: ${c.label}`}
                className="flex h-8 animate-fade-in items-center gap-1 rounded-full bg-brand-50 pl-3 pr-2 text-xs font-bold text-brand-dark transition hover:bg-brand hover:text-white">
                {c.label} <Icon name="close" className="h-3.5 w-3.5" />
              </button>
            ))}
            <button type="button" onClick={clearAll} className="h-8 px-2 text-xs font-bold text-danger hover:underline">Clear all filters</button>
          </div>
        )}

        <p className="mb-3 text-sm text-muted sm:hidden" aria-live="polite"><span className="tnum font-bold text-ink">{list.length}</span> {list.length === 1 ? "product" : "products"}</p>

        {list.length === 0 ? (
          base.length === 0 ? (
            <div className="space-y-4">
              {soon && (
                <Link href={`/category/${soon.id}`} className="card flex items-center gap-3 border-turmeric bg-turmeric-50 p-4">
                  <span className="text-3xl" aria-hidden="true">{soon.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-extrabold">{soon.name} <PendingTag /></span>
                    <span className="block text-sm text-turmeric-ink">This section is not open yet, so nothing can be ordered from it.</span>
                  </span>
                </Link>
              )}
              <EmptyState
                icon="search"
                title={query !== undefined ? `Nothing found for “${query}”` : "No products here yet"}
                text={query !== undefined ? "Check the spelling, try a shorter word, or browse a category below." : "Our farmers haven't listed anything in this category yet. Check back after the next harvest."}
              />
              <div className="flex flex-wrap justify-center gap-2">
                {activeCategories.map((c) => (
                  <Link key={c.id} href={`/category/${c.id}`} className="flex h-10 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold transition hover:border-brand">{c.name}</Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand"><Icon name="sliders" className="h-7 w-7" /></span>
              <p className="mt-1 font-bold">No products match these filters</p>
              <p className="max-w-sm text-sm text-muted">Try removing a filter or widening the price range.</p>
              <button type="button" onClick={clearAll} className="btn-primary mt-3">Clear all filters</button>
            </div>
          )
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-4">
              {list.slice(0, shown).map((p, i) => <ProductCard key={p.id} product={p} priority={i < 4} />)}
            </div>
            {shown < list.length && (
              <div ref={sentinel} className="mt-6 flex flex-col items-center gap-3">
                <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 xl:grid-cols-4" aria-hidden="true">
                  {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton aspect-[3/4] rounded-2xl" />)}
                </div>
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn-outline">Show more ({list.length - shown} left)</button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Phones: filters slide up from the bottom */}
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters" labelId="filters-title"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={clearAll} disabled={count === 0} className="btn-outline flex-1">Clear all</button>
            <button type="button" onClick={() => setSheetOpen(false)} className="btn-primary flex-[2]">Show {list.length} {list.length === 1 ? "product" : "products"}</button>
          </div>
        }>
        {panel}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The filter controls (same in the sidebar and the phone sheet). Only options that exist in the list are shown.
// ---------------------------------------------------------------------------
function FilterPanel({ base, filters, set, lockedCategory }: { base: Product[]; filters: ListFilters; set: (p: Partial<ListFilters>) => void; lockedCategory?: string }) {
  const { getCategory, activeCategories, getFarmer } = useCatalog();
  const countBy = (fn: (p: Product) => string | null) => {
    const m = new Map<string, number>();
    for (const p of base) { const k = fn(p); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return m;
  };
  const cats = countBy((p) => p.category);
  const subs = countBy((p) => p.subcategoryId);
  const avail = countBy((p) => stockStatus(p).code);
  const types = countBy((p) => (p.organic ? "organic" : "regular"));
  const units = countBy((p) => p.unitType || null);
  const farmers = countBy((p) => p.farmerId);
  const onOffer = base.filter((p) => p.mrp > p.price).length;
  const weights = countBy((p) => (p.weightGrams === null ? null : WEIGHT_BANDS.find((b) => p.weightGrams! >= b.min && p.weightGrams! <= b.max)?.id ?? null));

  // Subcategories: of the locked category, or of the one category ticked.
  const subCatId = lockedCategory ?? (filters.categories.length === 1 ? filters.categories[0] : null);
  const subOptions = (subCatId ? getCategory(subCatId)?.subcategories ?? [] : []).filter((s) => subs.has(s.id));
  const prices = base.map((p) => p.price);
  const lo = prices.length ? Math.min(...prices) : 0, hi = prices.length ? Math.max(...prices) : 0;

  const toggle = (key: "categories" | "subcategories" | "availability" | "types" | "weights" | "units" | "farmers", v: string) => {
    const cur = filters[key] as string[];
    set({ [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v], ...(key === "categories" ? { subcategories: [] } : {}) } as Partial<ListFilters>);
  };

  return (
    <div className="divide-y divide-line">
      {!lockedCategory && cats.size > 1 && (
        <Group title="Category">
          {activeCategories.filter((c) => cats.has(c.id)).map((c) => (
            <Check key={c.id} label={c.name} count={cats.get(c.id)!} checked={filters.categories.includes(c.id)} onChange={() => toggle("categories", c.id)} />
          ))}
        </Group>
      )}
      {subOptions.length > 0 && (
        <Group title="Subcategory">
          {subOptions.map((s) => <Check key={s.id} label={s.name} count={subs.get(s.id)!} checked={filters.subcategories.includes(s.id)} onChange={() => toggle("subcategories", s.id)} />)}
        </Group>
      )}
      {hi > 0 && <PriceRange lo={lo} hi={hi} filters={filters} set={set} />}
      {(onOffer > 0 || filters.offer) && (
        <Group title="Offers">
          <Check label="On offer (below MRP)" count={onOffer} checked={filters.offer} onChange={() => set({ offer: !filters.offer })} />
        </Group>
      )}
      {farmers.size > 1 && (
        <Group title="Farmer">
          {[...farmers.keys()].map((id) => ({ id, name: getFarmer(id)?.name ?? "Farmer" })).sort((a, b) => a.name.localeCompare(b.name)).map((f) => (
            <Check key={f.id} label={f.name} count={farmers.get(f.id)!} checked={filters.farmers.includes(f.id)} onChange={() => toggle("farmers", f.id)} />
          ))}
        </Group>
      )}
      {avail.size > 0 && (
        <Group title="Availability">
          {(Object.keys(STOCK_LABEL) as StockCode[]).filter((c) => avail.has(c)).map((c) => (
            <Check key={c} label={STOCK_LABEL[c]} count={avail.get(c)!} checked={filters.availability.includes(c)} onChange={() => toggle("availability", c)} />
          ))}
        </Group>
      )}
      {types.size > 0 && (
        <Group title="Product type">
          {PRODUCT_TYPES.filter((t) => types.has(t.id)).map((t) => <Check key={t.id} label={t.label} count={types.get(t.id)!} checked={filters.types.includes(t.id)} onChange={() => toggle("types", t.id)} />)}
        </Group>
      )}
      {weights.size > 0 && (
        <Group title="Weight">
          {WEIGHT_BANDS.filter((b) => weights.has(b.id)).map((b) => <Check key={b.id} label={b.label} count={weights.get(b.id)!} checked={filters.weights.includes(b.id)} onChange={() => toggle("weights", b.id)} />)}
        </Group>
      )}
      {units.size > 0 && (
        <Group title="Unit">
          {[...units.keys()].map((u) => <Check key={u} label={UNIT_TYPE_LABEL[u] ?? u} count={units.get(u)!} checked={filters.units.includes(u)} onChange={() => toggle("units", u)} />)}
        </Group>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="py-3 first:pt-1">
      <legend className="mb-1.5 text-sm font-extrabold">{title}</legend>
      <div className="space-y-0.5">{children}</div>
    </fieldset>
  );
}

function Check({ label, count, checked, onChange }: { label: string; count: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg px-1 text-sm hover:bg-page">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-[18px] w-[18px] shrink-0 accent-[#476E19]" />
      <span className={`flex-1 ${checked ? "font-bold" : ""}`}>{label}</span>
      <span className="tnum text-xs text-muted">{count}</span>
    </label>
  );
}

function PriceRange({ lo, hi, filters, set }: { lo: number; hi: number; filters: ListFilters; set: (p: Partial<ListFilters>) => void }) {
  const [min, setMin] = useState(filters.minPrice?.toString() ?? "");
  const [max, setMax] = useState(filters.maxPrice?.toString() ?? "");
  useEffect(() => { setMin(filters.minPrice?.toString() ?? ""); setMax(filters.maxPrice?.toString() ?? ""); }, [filters.minPrice, filters.maxPrice]);
  const parse = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.floor(Number(v)) || 0));
  const a = parse(min), b = parse(max);
  const bad = a !== null && b !== null && a > b;
  const apply = () => { if (!bad) set({ minPrice: a, maxPrice: b }); };
  return (
    <fieldset className="py-3">
      <legend className="mb-1.5 text-sm font-extrabold">Price (₹)</legend>
      <form onSubmit={(e) => { e.preventDefault(); apply(); }} className="space-y-2">
        <div className="flex items-center gap-2">
          <input value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, "").slice(0, 6))} onBlur={apply} inputMode="numeric" placeholder={`Min ${lo}`} aria-label="Minimum price" className={`${inputCls} min-h-[40px] py-1.5 text-sm`} />
          <span className="text-muted">–</span>
          <input value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, "").slice(0, 6))} onBlur={apply} inputMode="numeric" placeholder={`Max ${hi}`} aria-label="Maximum price" aria-invalid={bad} className={`${inputCls} min-h-[40px] py-1.5 text-sm`} />
        </div>
        {bad && <p role="alert" className="text-xs font-semibold text-danger">Minimum is higher than maximum.</p>}
        <button type="submit" className="btn-outline min-h-[36px] w-full py-1 text-xs">Apply price</button>
      </form>
    </fieldset>
  );
}

/** The little "remove" chips above the list, one per active filter. */
function activeChips(f: ListFilters, set: (p: Partial<ListFilters>) => void, getCategory: (id: string) => { name: string; subcategories: { id: string; name: string }[] } | undefined, active: { id: string; subcategories: { id: string; name: string }[] }[], farmerName: (id: string) => string | undefined) {
  const out: { key: string; label: string; remove: () => void }[] = [];
  const without = (arr: string[], v: string) => arr.filter((x) => x !== v);
  const subName = (id: string) => active.flatMap((c) => c.subcategories).find((s) => s.id === id)?.name ?? "Subcategory";
  f.categories.forEach((c) => out.push({ key: `c-${c}`, label: getCategory(c)?.name ?? c, remove: () => set({ categories: without(f.categories, c), subcategories: [] }) }));
  f.subcategories.forEach((s) => out.push({ key: `s-${s}`, label: subName(s), remove: () => set({ subcategories: without(f.subcategories, s) }) }));
  if (f.minPrice !== null || f.maxPrice !== null) out.push({ key: "price", label: `₹${f.minPrice ?? 0} – ${f.maxPrice !== null ? `₹${f.maxPrice}` : "any"}`, remove: () => set({ minPrice: null, maxPrice: null }) });
  f.availability.forEach((a) => out.push({ key: `a-${a}`, label: STOCK_LABEL[a], remove: () => set({ availability: f.availability.filter((x) => x !== a) }) }));
  f.types.forEach((t) => out.push({ key: `t-${t}`, label: PRODUCT_TYPES.find((x) => x.id === t)?.label ?? t, remove: () => set({ types: without(f.types, t) }) }));
  f.weights.forEach((w) => out.push({ key: `w-${w}`, label: WEIGHT_BANDS.find((b) => b.id === w)?.label ?? w, remove: () => set({ weights: without(f.weights, w) }) }));
  f.units.forEach((u) => out.push({ key: `u-${u}`, label: UNIT_TYPE_LABEL[u] ?? u, remove: () => set({ units: without(f.units, u) }) }));
  f.farmers.forEach((id) => out.push({ key: `f-${id}`, label: farmerName(id) ?? "Farmer", remove: () => set({ farmers: without(f.farmers, id) }) }));
  if (f.offer) out.push({ key: "offer", label: "On offer", remove: () => set({ offer: false }) });
  return out;
}
