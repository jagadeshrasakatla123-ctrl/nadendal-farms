"use client";
// WISHLIST – products saved for later.
// Phase 1: kept in this browser only (localStorage), so it survives a refresh and works without logging in.
// Later phase: also save it to the account (a Wishlist table), the same way the cart is synced.
// Only product ids are stored; names, prices and stock always come fresh from the catalogue.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useCatalog } from "./CatalogContext";

interface WishlistCtx {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => boolean; // returns true if it is now saved
  remove: (id: string) => void;
  clear: () => void;
  count: number;
}

const Ctx = createContext<WishlistCtx | null>(null);
const KEY = "nadendlafarms-wishlist";
const MAX = 100;

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const { products } = useCatalog();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      if (Array.isArray(saved)) setIds(saved.filter((x): x is string => typeof x === "string").slice(0, MAX));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch {}
  }, [ids, ready]);

  const toggle = useCallback((id: string) => {
    const adding = !ids.includes(id);
    setIds((prev) => (adding ? [id, ...prev.filter((x) => x !== id)].slice(0, MAX) : prev.filter((x) => x !== id)));
    return adding;
  }, [ids]);
  const remove = useCallback((id: string) => setIds((prev) => prev.filter((x) => x !== id)), []);
  const clear = useCallback(() => setIds([]), []);

  const value = useMemo<WishlistCtx>(() => {
    // Products that were switched off by the farmer stay in the list but are not counted.
    const live = new Set(products.map((p) => p.id));
    return { ids, has: (id) => ids.includes(id), toggle, remove, clear, count: ids.filter((id) => live.has(id)).length };
  }, [ids, toggle, remove, clear, products]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWishlist() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWishlist must be used inside WishlistProvider");
  return c;
}
