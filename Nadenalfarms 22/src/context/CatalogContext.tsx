"use client";
// Gives every component on the page access to the categories, products, farmers and
// the logged-in user that the server read from the database.
import { createContext, useContext, useMemo } from "react";
import type { CategoryInfo, Farmer, Product, SessionUser } from "@/lib/types";
import type { SearchContext } from "@/lib/productRules";

interface CatalogCtx {
  products: Product[];
  farmers: Farmer[];
  user: SessionUser | null;
  /** ACTIVE + COMING_SOON categories, in the admin's order. */
  categories: CategoryInfo[];
  activeCategories: CategoryInfo[];
  comingSoonCategories: CategoryInfo[];
  getProduct: (id: string) => Product | undefined;
  getFarmer: (id: string) => Farmer | undefined;
  getCategory: (id: string) => CategoryInfo | undefined;
  /** Other pack sizes of the same product (main product + sizes), cheapest first. */
  packSizesOf: (p: Product) => Product[];
  /** Names used by search ("Grains", "Millets"…). */
  search: SearchContext;
  /** True while the shop shows sample (demo) products. */
  hasSamples: boolean;
}

const Ctx = createContext<CatalogCtx | null>(null);

export function CatalogProvider({ products, farmers, user, categories, children }: {
  products: Product[]; farmers: Farmer[]; user: SessionUser | null; categories: CategoryInfo[]; children: React.ReactNode;
}) {
  const value = useMemo<CatalogCtx>(() => {
    const pMap = new Map(products.map((p) => [p.id, p]));
    const fMap = new Map(farmers.map((f) => [f.id, f]));
    const cMap = new Map(categories.map((c) => [c.id, c]));
    const subNames = new Map(categories.flatMap((c) => c.subcategories.map((s) => [s.id, s.name] as const)));
    const families = new Map<string, Product[]>();
    for (const p of products) {
      const key = p.parentId ?? p.id;
      families.set(key, [...(families.get(key) ?? []), p]);
    }
    return {
      products, farmers, user, categories,
      activeCategories: categories.filter((c) => c.status === "ACTIVE"),
      comingSoonCategories: categories.filter((c) => c.status === "COMING_SOON"),
      getProduct: (id) => pMap.get(id),
      getFarmer: (id) => fMap.get(id),
      getCategory: (id) => cMap.get(id),
      packSizesOf: (p) => [...(families.get(p.parentId ?? p.id) ?? [p])].sort((a, b) => a.price - b.price),
      search: { categoryName: (id) => cMap.get(id)?.name ?? "", subcategoryName: (id) => (id ? subNames.get(id) ?? "" : "") },
      hasSamples: products.some((p) => p.isSample),
    };
  }, [products, farmers, user, categories]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCatalog() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCatalog must be used inside CatalogProvider");
  return c;
}

export const discountPercent = (p: Product) =>
  p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;

/** Link to a product page (readable slug when there is one). */
export const productHref = (p: { id: string; slug?: string | null }) => `/product/${p.slug || p.id}`;
