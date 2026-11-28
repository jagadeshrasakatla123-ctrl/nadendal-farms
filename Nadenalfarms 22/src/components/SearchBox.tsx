"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { productHref, useCatalog } from "@/context/CatalogContext";
import { onePerFamily, searchProducts, searchWithCorrection } from "@/lib/productRules";
import { addSearch, useSearchHistory } from "@/lib/searchHistory";
import { Icon, PriceTag } from "@/components/kit";
import { Spinner } from "@/components/ui";
import QuantityStepper from "@/components/kit/QuantityStepper";
import ProductImage from "./ProductImage";

// SEARCH BOX (header)
// - Empty and focused: recent searches (this device) and category shortcuts.
// - Typing: matching categories / subcategories and products, searched in product names, categories,
//   subcategories, tags and descriptions – only real products on sale.
// - ↑ ↓ to move, Enter to open, Esc to close. Enter on the text opens the full results (/search?q=…).

/** Kept for older imports: same search the results page uses. */
export function matchProducts<T extends { name: string; category: string }>(list: T[], query: string) {
  const q = query.trim().toLowerCase();
  return q ? list.filter((p) => p.name.toLowerCase().includes(q)) : [];
}

type Suggestion = { key: string; href: string; label: string; onPick?: () => void };

export default function SearchBox({ autoFocus = false }: { tone?: "light" | "dark"; autoFocus?: boolean }) {
  const { products, search, categories } = useCatalog();
  const router = useRouter();
  const history = useSearchHistory();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Wait a moment after typing stops (keeps typing smooth on slow phones).
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 150);
    return () => clearTimeout(t);
  }, [query]);
  const searching = query.trim() !== debounced;

  const { productHits, categoryHits } = useMemo(() => {
    const q = debounced.toLowerCase();
    if (!q) return { productHits: [], categoryHits: [] };
    const productHits = onePerFamily(searchWithCorrection(products, debounced, search).results).slice(0, 6); // forgives small typos
    const categoryHits: { key: string; label: string; sub?: string; href: string; soon: boolean }[] = [];
    for (const c of categories) {
      if (c.name.toLowerCase().includes(q)) categoryHits.push({ key: c.id, label: c.name, href: `/category/${c.id}`, soon: c.status === "COMING_SOON" });
      for (const s of c.subcategories) {
        if (s.name.toLowerCase().includes(q)) categoryHits.push({ key: `${c.id}-${s.id}`, label: s.name, sub: c.name, href: `/category/${c.id}?sub=${s.id}`, soon: false });
      }
    }
    return { productHits, categoryHits: categoryHits.slice(0, 4) };
  }, [debounced, products, search, categories]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => setActive(-1), [debounced, open]);

  const goSearch = (q: string) => {
    const t = q.trim();
    if (!t) return;
    addSearch(t);
    setOpen(false);
    setQuery(t);
    router.push(`/search?q=${encodeURIComponent(t)}`);
  };

  // Everything the arrow keys can move through, in screen order.
  const items: Suggestion[] = query.trim()
    ? [
        ...categoryHits.map((c) => ({ key: `c-${c.key}`, href: c.href, label: c.label })),
        ...productHits.map((p) => ({ key: `p-${p.id}`, href: productHref(p), label: p.name, onPick: () => addSearch(query) })),
        { key: "all", href: `/search?q=${encodeURIComponent(query.trim())}`, label: `See all results for “${query.trim()}”`, onPick: () => addSearch(query) },
      ]
    : history.items.map((h) => ({ key: `h-${h}`, href: `/search?q=${encodeURIComponent(h)}`, label: h, onPick: () => addSearch(h) }));
  const optionProps = (key: string) => ({ id: `${listId}-${key}`, role: "option" as const, "aria-selected": items[active]?.key === key });

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") { setOpen(false); return; }
    if (!open || items.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % items.length); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)); }
    if (e.key === "Enter" && active >= 0 && !searching) { // never open a suggestion for words you are still typing
      e.preventDefault();
      const it = items[active];
      it.onPick?.();
      setOpen(false);
      router.push(it.href);
    }
  };
  const rowCls = (key: string) => `flex min-h-[44px] items-center gap-3 rounded-xl px-2 transition ${items[active]?.key === key ? "bg-brand-50" : "hover:bg-page"}`;

  return (
    <div ref={boxRef} className="relative w-full">
      <form role="search" onSubmit={(e) => { e.preventDefault(); if (active < 0) goSearch(query); }}
        className="flex h-12 items-center gap-2 rounded-xl border border-line bg-page px-3.5 transition focus-within:border-brand focus-within:bg-white">
        {searching ? <Spinner className="h-5 w-5 shrink-0 text-brand" /> : <Icon name="search" className="h-5 w-5 shrink-0 text-muted" />}
        <input
          type="search"
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => { setQuery(e.target.value.slice(0, 60)); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder="Search tomato, ragi, gongura, honey…"
          aria-label="Search products"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && items[active] ? `${listId}-${items[active].key}` : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); setDebounced(""); setOpen(true); }} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-line">
            <Icon name="close" className="h-4 w-4" />
          </button>
        )}
      </form>

      {open && (query.trim() || history.items.length > 0 || categories.length > 0) && (
        <div id={listId} role="listbox" aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] animate-toast-in overflow-y-auto rounded-2xl border border-line bg-white p-2 shadow-pop">
          {!query.trim() ? (
            <>
              {history.items.length > 0 && (
                <div className="mb-2">
                  <div className="flex items-center justify-between px-2 pb-1 pt-1">
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">Recent searches</p>
                    <button type="button" onClick={history.clear} className="text-xs font-bold text-brand hover:underline">Clear</button>
                  </div>
                  {history.items.map((h) => (
                    <div key={h} className={rowCls(`h-${h}`)}>
                      <Link {...optionProps(`h-${h}`)} href={`/search?q=${encodeURIComponent(h)}`} onClick={() => { addSearch(h); setOpen(false); setQuery(h); }} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                        <Icon name="history" className="h-4 w-4 shrink-0 text-muted" /> <span className="truncate">{h}</span>
                      </Link>
                      <button type="button" onClick={() => history.remove(h)} aria-label={`Remove “${h}” from recent searches`} className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-line">
                        <Icon name="close" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-wide text-muted">Browse categories</p>
              <div className="flex flex-wrap gap-2 px-2 pb-2">
                {categories.filter((c) => c.status === "ACTIVE").map((c) => (
                  <Link key={c.id} href={`/category/${c.id}`} onClick={() => setOpen(false)} className="flex h-9 items-center gap-1 rounded-full border border-line px-3 text-[13px] font-semibold hover:border-brand">
                    <span aria-hidden="true">{c.emoji}</span> {c.name}
                  </Link>
                ))}
              </div>
            </>
          ) : searching ? (
            <div className="space-y-2 p-2" aria-busy="true">
              <span className="sr-only">Searching…</span>
              {[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><div className="skeleton h-12 w-12" /><div className="flex-1 space-y-1.5"><div className="skeleton h-3.5 w-2/3" /><div className="skeleton h-3 w-1/3" /></div></div>)}
            </div>
          ) : (
            <>
              {categoryHits.length > 0 && (
                <div className="mb-1">
                  <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-wide text-muted">Categories</p>
                  {categoryHits.map((c) => (
                    <Link key={c.key} {...optionProps(`c-${c.key}`)} href={c.href} onClick={() => setOpen(false)} className={`${rowCls(`c-${c.key}`)} text-sm`}>
                      <Icon name="grid" className="h-4 w-4 shrink-0 text-brand" />
                      <span className="min-w-0 flex-1 truncate font-semibold">{c.label}{c.sub && <span className="font-normal text-muted"> in {c.sub}</span>}</span>
                      {c.soon && <span className="chip bg-turmeric-50 text-turmeric-ink">Coming soon</span>}
                    </Link>
                  ))}
                </div>
              )}
              {productHits.length === 0 && categoryHits.length === 0 ? (
                <p className="p-3 text-sm text-muted">No products found for “{query.trim()}”. Check the spelling or try a shorter word.</p>
              ) : productHits.length > 0 && (
                <>
                  <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-wide text-muted">Products</p>
                  <ul className="space-y-0.5">
                    {productHits.map((p) => (
                      <li key={p.id} className={`${rowCls(`p-${p.id}`)} py-1`}>
                        <Link {...optionProps(`p-${p.id}`)} href={productHref(p)} onClick={() => { addSearch(query); setOpen(false); }} className="flex min-w-0 flex-1 items-center gap-3">
                          <ProductImage src={p.imageUrl} alt={p.name} emoji={p.emoji} sizes="48px" className="h-12 w-12 shrink-0 rounded-lg text-2xl" />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-bold">{p.name}</span>
                            <span className="flex items-center gap-2 text-xs text-muted">{p.unit} · <PriceTag price={p.price} size="sm" /></span>
                          </span>
                        </Link>
                        <QuantityStepper product={p} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <Link {...optionProps("all")} href={`/search?q=${encodeURIComponent(query.trim())}`} onClick={() => { addSearch(query); setOpen(false); }}
                className={`mt-1 flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl text-sm font-bold text-brand ${items[active]?.key === "all" ? "bg-brand-50" : "hover:bg-brand-50"}`}>
                See all results for “{query.trim()}” <Icon name="next" className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
