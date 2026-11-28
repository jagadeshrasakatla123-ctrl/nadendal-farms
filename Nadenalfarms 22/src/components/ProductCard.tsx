"use client";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { discountPercent, productHref, useCatalog } from "@/context/CatalogContext";
import { useQuickView } from "@/context/QuickViewContext";
import { freshness } from "@/lib/display";
import { stockStatus } from "@/lib/productRules";
import { Icon, PriceTag, VerifiedTick } from "@/components/kit";
import QuantityStepper from "@/components/kit/QuantityStepper";
import ProductImage from "./ProductImage";
import WishlistButton from "./WishlistButton";
import StockBadge from "./StockBadge";

// PRODUCT CARD – the most-seen element on the site. Reused on every list (home rows, grids, wishlist).
// Photo, discount, organic, wishlist heart, Quick view, name, unit, pack sizes, freshness, farmer,
// availability, price and ADD / − qty +. Every value comes from the database – nothing here is made up.
// `fixed` = fixed width for sideways-scrolling rows; otherwise it fills its grid cell.
export default function ProductCard({ product: p, fixed = false, priority = false }: { product: Product; fixed?: boolean; priority?: boolean }) {
  const { getFarmer, packSizesOf } = useCatalog();
  const quick = useQuickView();
  const farmer = getFarmer(p.farmerId);
  const off = discountPercent(p);
  const fresh = freshness(p);
  const status = stockStatus(p);
  const sizes = packSizesOf(p).length;
  const href = productHref(p);

  return (
    <article className={`card group relative flex flex-col overflow-hidden bg-white transition duration-200 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-card ${fixed ? "w-[158px] shrink-0 sm:w-[190px]" : "w-full"}`}>
      <div className="relative">
        <Link href={href} className="block" tabIndex={-1} aria-hidden="true">
          <ProductImage
            src={p.imageUrl}
            alt=""
            emoji={p.emoji}
            dim={!status.buyable}
            priority={priority}
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 30vw, 220px"
            className="aspect-square w-full text-6xl transition duration-300 group-hover:scale-[1.03]"
          />
        </Link>
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">
          {off > 0 && <span className="rounded-md bg-chilli px-1.5 py-0.5 text-[11px] font-extrabold text-white">{off}% OFF</span>}
          {p.isSample && <span className="rounded-md bg-turmeric px-1.5 py-0.5 text-[10.5px] font-extrabold uppercase text-ink">Sample</span>}
        </div>
        {p.organic && <span className="chip pointer-events-none absolute bottom-2 left-2 bg-white text-brand-dark">Organic</span>}
        <WishlistButton productId={p.id} productName={p.name} className="absolute right-2 top-2 z-10" />
        <button
          type="button"
          onClick={() => quick.open(p.id)}
          aria-label={`Quick view: ${p.name}`}
          className="absolute bottom-2 right-2 z-10 flex h-9 items-center gap-1 rounded-full bg-white/95 px-2.5 text-[11.5px] font-bold text-ink shadow-card transition hover:bg-white hover:text-brand md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:focus-visible:translate-y-0 md:focus-visible:opacity-100"
        >
          <Icon name="eye" className="h-4 w-4" /> <span className="hidden sm:inline">Quick view</span>
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1 p-2.5 sm:p-3">
        {fresh && (
          <span className={`chip self-start ${fresh.today ? "bg-turmeric text-ink" : "bg-brand-50 text-brand-dark"}`}>{fresh.label}</span>
        )}
        <h3 className="line-clamp-2 min-h-[2.5em] text-[13.5px] font-bold leading-tight sm:text-sm">
          <Link href={href} className="hover:text-brand-dark">{p.name}</Link>
        </h3>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          {p.unit}
          {sizes > 1 && <button type="button" onClick={() => quick.open(p.id)} className="-my-1 inline-flex min-h-[26px] items-center rounded-md bg-page px-2 text-[10.5px] font-bold text-brand hover:bg-brand-50">{sizes} sizes</button>}
        </p>
        {farmer && (
          <p className="flex min-w-0 items-center gap-1 text-[11.5px] font-semibold text-brand-dark">
            <span className="truncate">{farmer.farm}</span>
            {farmer.verified && <VerifiedTick />}
          </p>
        )}
        <StockBadge product={p} variant="text" />

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-1 gap-y-1.5 pt-1.5">
          <PriceTag price={p.price} mrp={p.mrp} size="sm" />
          <QuantityStepper product={p} />
        </div>
        <Link href={href} className="mt-1 hidden text-center text-[11.5px] font-bold text-brand hover:underline sm:block">View details</Link>
      </div>
    </article>
  );
}
