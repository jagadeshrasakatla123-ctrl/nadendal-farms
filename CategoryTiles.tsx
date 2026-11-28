"use client";
import Link from "next/link";
import { useCatalog } from "@/context/CatalogContext";
import { categoryBg } from "@/lib/rules";
import { onePerFamily } from "@/lib/productRules";
import ProductImage from "./ProductImage";

// CATEGORY TILES – the categories on sale (their own photo, else a real product photo, else their emoji)
// followed by the "Coming soon" ones (greyed, labelled, no products).
// `variant="compact"` = small round-cornered tiles for the home page; "card" = bigger cards for /categories.
export default function CategoryTiles({ variant = "compact" }: { variant?: "compact" | "card" }) {
  const { products, activeCategories: CATEGORIES, comingSoonCategories: COMING_SOON_CATEGORIES } = useCatalog();
  // A tile shows the category's own photo, else the first real product photo in it, else its emoji.
  const tilePhoto = (id: string) => products.find((p) => p.category === id && p.imageUrl)?.imageUrl ?? null;
  const photoFor = (c: { id: string; imageUrl: string | null }) => c.imageUrl ?? tilePhoto(c.id);
  const countOf = (id: string) => onePerFamily(products.filter((p) => p.category === id)).length;

  if (variant === "card") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-4">
        {CATEGORIES.map((c) => {
          const photo = photoFor(c);
          const n = countOf(c.id);
          return (
            <Link key={c.id} href={`/category/${c.id}`} className="card group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:shadow-card">
              <span className={`relative block aspect-[4/3] w-full overflow-hidden ${categoryBg(c.id)}`}>
                {photo ? (
                  <ProductImage src={photo} alt="" emoji={c.emoji} sizes="(max-width: 640px) 48vw, 300px" className="h-full w-full text-5xl transition duration-300 group-hover:scale-105" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-5xl" aria-hidden="true">{c.emoji}</span>
                )}
              </span>
              <span className="flex items-center justify-between gap-2 p-3">
                <span className="min-w-0">
                  <span className="block font-extrabold">{c.name}</span>
                  <span className="block text-xs text-muted">{n === 0 ? "None on sale right now" : `${n} ${n === 1 ? "product" : "products"}`}</span>
                </span>
              </span>
            </Link>
          );
        })}
        {COMING_SOON_CATEGORIES.map((c) => (
          <Link key={c.id} href={`/category/${c.id}`} className="card flex flex-col overflow-hidden border-dashed opacity-90 transition hover:opacity-100">
            <span className={`relative flex aspect-[4/3] w-full items-center justify-center ${categoryBg(c.id)}`}>
              <span className="text-5xl grayscale-[40%]" aria-hidden="true">{c.emoji}</span>
              <ComingSoonRibbon />
            </span>
            <span className="p-3">
              <span className="block font-extrabold text-muted">{c.name}</span>
              <span className="block text-xs text-muted">Coming soon – nothing to order yet</span>
            </span>
          </Link>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 lg:grid-cols-[repeat(auto-fill,minmax(88px,1fr))]">
      {CATEGORIES.map((c) => {
        const photo = photoFor(c);
        return (
          <Link key={c.id} href={`/category/${c.id}`} className="group flex flex-col items-center gap-1.5 text-center">
            <span className={`block aspect-square w-full overflow-hidden rounded-2xl ${categoryBg(c.id)} transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-card`}>
              {photo ? (
                <ProductImage src={photo} alt="" emoji={c.emoji} sizes="96px" className="h-full w-full text-3xl transition duration-300 group-hover:scale-105" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-3xl" aria-hidden="true">{c.emoji}</span>
              )}
            </span>
            <span className="text-[11.5px] font-bold leading-tight sm:text-xs">{c.name}</span>
          </Link>
        );
      })}
      {COMING_SOON_CATEGORIES.map((c) => (
        <Link key={c.id} href={`/category/${c.id}`} className="group flex flex-col items-center gap-1.5 text-center" aria-label={`${c.name} – coming soon`}>
          <span className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line ${categoryBg(c.id)}`}>
            <span className="text-3xl opacity-70 grayscale-[40%]" aria-hidden="true">{c.emoji}</span>
            <span className="absolute inset-x-0 bottom-0 bg-turmeric py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-ink">Coming soon</span>
          </span>
          <span className="text-[11.5px] font-bold leading-tight text-muted sm:text-xs">{c.name}</span>
        </Link>
      ))}
    </div>
  );
}

export function ComingSoonRibbon() {
  return (
    <span className="absolute right-2 top-2 rounded-full bg-turmeric px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-ink shadow-card">Coming soon</span>
  );
}
