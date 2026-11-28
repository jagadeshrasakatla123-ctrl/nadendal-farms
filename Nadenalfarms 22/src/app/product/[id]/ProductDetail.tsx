"use client";
import Link from "next/link";
import { discountPercent, useCatalog } from "@/context/CatalogContext";
import { useCart } from "@/context/CartContext";
import { rupees } from "@/lib/rules";
import { freshness } from "@/lib/display";
import { onePerFamily, stockStatus } from "@/lib/productRules";
import type { ProductDetailData } from "@/lib/catalog";
import { Icon, PriceTag, TRUST_POINTS, VerifiedTick } from "@/components/kit";
import QuantityStepper from "@/components/kit/QuantityStepper";
import ImageGallery from "@/components/ImageGallery";
import ProductRow from "@/components/ProductRow";
import StockBadge from "@/components/StockBadge";
import PreorderInfo from "@/components/PreorderInfo";
import WishlistButton from "@/components/WishlistButton";
import AutoRefresh from "@/components/AutoRefresh";
import RecommendRow from "@/components/RecommendRow";
import BackInStock from "@/components/BackInStock";
import { recommendForProduct } from "@/lib/actions/recommend";

// PRODUCT DETAILS – gallery, price, pack sizes (unit selection), quantity, availability, description,
// specifications, verified origin, QR harvest batches, related products. Everything comes from the
// database; sections with no data are left out or say so (nothing is filled in for the seller).
// Stock and price refresh every 30 seconds.
export default function ProductDetail({ detail }: { detail: ProductDetailData }) {
  const { getProduct, getFarmer, products } = useCatalog();
  const { qty } = useCart();
  // Prefer the live copy from the catalogue (refreshed stock); fall back to the page's own copy.
  const p = getProduct(detail.product.id) ?? detail.product;
  const farmer = getFarmer(p.farmerId);
  const off = discountPercent(p);
  const fresh = freshness(p);
  const status = stockStatus(p);
  const inCart = qty(p.id);
  const family = p.parentId ?? p.id;
  const others = onePerFamily(products.filter((x) => (x.parentId ?? x.id) !== family));
  const related = [
    ...others.filter((x) => p.subcategoryId && x.subcategoryId === p.subcategoryId),
    ...others.filter((x) => x.category === p.category && !(p.subcategoryId && x.subcategoryId === p.subcategoryId)),
  ].slice(0, 12);
  const fromFarmer = others.filter((x) => x.farmerId === p.farmerId && !related.includes(x)).slice(0, 12);

  return (
    <div className="pb-24 md:pb-0">
      <AutoRefresh seconds={30} />
      <div className="container-x py-4 md:py-8">
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-xs text-muted">
          <Link href="/" className="hover:text-brand">Home</Link>
          <Icon name="next" className="h-3.5 w-3.5" />
          <Link href={`/category/${p.category}`} className="hover:text-brand">{detail.categoryName}</Link>
          {detail.subcategoryName && p.subcategoryId && <><Icon name="next" className="h-3.5 w-3.5" /><Link href={`/category/${p.category}?sub=${p.subcategoryId}`} className="hover:text-brand">{detail.subcategoryName}</Link></>}
          <Icon name="next" className="h-3.5 w-3.5" />
          <span className="truncate text-ink">{p.name}</span>
        </nav>

        <div className="grid gap-5 md:grid-cols-2 md:gap-10">
          <div className="relative md:sticky md:top-[calc(var(--hdr)+16px)] md:self-start">
            <ImageGallery images={p.images} alt={p.name} emoji={p.emoji} dim={!status.buyable} priority />
            <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
              {off > 0 && <span className="rounded-lg bg-chilli px-2 py-1 text-xs font-extrabold text-white">{off}% OFF</span>}
              {p.isSample && <span className="rounded-lg bg-turmeric px-2 py-1 text-xs font-extrabold uppercase text-ink">Sample product</span>}
            </div>
            <WishlistButton productId={p.id} productName={p.name} size="lg" className="absolute right-3 top-3" />
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <StockBadge product={p} />
              {p.organic && <span className="chip bg-brand-50 py-1 text-brand-dark">Organic</span>}
              {fresh && <span className={`chip py-1 ${fresh.today ? "bg-turmeric text-ink" : "bg-brand-50 text-brand-dark"}`}>{fresh.label}</span>}
            </div>

            <div>
              <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">{p.name}</h1>
              <p className="mt-1 text-muted">{p.unit}{p.sku && <span className="ml-2 text-xs">· SKU {p.sku}</span>}</p>
            </div>

            <div className="flex flex-wrap items-baseline gap-3">
              <PriceTag price={p.price} mrp={p.mrp} size="lg" />
              {p.mrp > p.price && <span className="text-sm font-extrabold text-chilli">You save {rupees(p.mrp - p.price)}</span>}
            </div>

            {detail.packOptions.length > 1 && (
              <div>
                <p className="mb-2 text-sm font-bold">Choose pack size</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Pack size">
                  {detail.packOptions.map((o) => {
                    const st = stockStatus(o);
                    return (
                      <Link key={o.id} href={`/product/${o.slug}`} replace scroll={false} role="radio" aria-checked={o.current}
                        className={`min-h-[52px] min-w-[96px] rounded-xl border px-3 py-1.5 transition ${o.current ? "border-brand bg-brand-50 ring-1 ring-brand" : "border-line bg-white hover:border-brand"}`}>
                        <span className="block text-sm font-bold">{o.unit}</span>
                        <span className="tnum block text-xs text-muted">{rupees(o.price)}{!st.buyable && ` · ${st.label}`}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="hidden items-center gap-3 md:flex">
              <QuantityStepper product={p} size="lg" />
              {inCart > 0 && <Link href="/cart" className="btn-outline h-12 animate-fade-in">Go to cart ({inCart})</Link>}
            </div>

            {status.code === "OUT_OF_STOCK" && <BackInStock productId={p.id} slug={p.slug} />}

            <PreorderInfo product={p} />

            {detail.description && (
              <section aria-labelledby="desc-h">
                <h2 id="desc-h" className="mb-1.5 font-extrabold">About this product</h2>
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink/85">{detail.description}</p>
              </section>
            )}

            {detail.specs.length > 0 && (
              <section aria-labelledby="spec-h">
                <h2 id="spec-h" className="mb-1.5 font-extrabold">Specifications</h2>
                <dl className="card divide-y divide-line text-sm">
                  {detail.specs.map((s) => (
                    <div key={s.label} className="grid grid-cols-[40%_1fr] gap-3 px-4 py-2.5">
                      <dt className="font-semibold text-muted">{s.label}</dt>
                      <dd>{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* ORIGIN – only shown when the farmer is verified by Nadendla Farms */}
            <section aria-labelledby="origin-h" className="card p-4">
              <h2 id="origin-h" className="mb-2 flex items-center gap-2 font-extrabold"><Icon name="pin" className="h-5 w-5 text-brand" /> Origin</h2>
              {detail.origin ? (
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-50 font-extrabold text-brand-dark" aria-hidden="true">
                    {detail.origin.farmerName.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 font-extrabold">{detail.origin.farmName} <VerifiedTick className="h-4 w-4" /></p>
                    <p className="text-sm text-muted">Grown by {detail.origin.farmerName}{detail.origin.location && ` · ${detail.origin.location}`}</p>
                    <p className="text-xs font-semibold text-brand-dark">Farm verified by Nadendla Farms</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {farmer ? <>Sold by <b className="text-ink">{farmer.farm}</b>. </> : null}
                  The farm&apos;s location is shown once Nadendla Farms has verified it.
                </p>
              )}
            </section>

            {/* QR TRACEABILITY – real harvest batches only */}
            <section aria-labelledby="trace-h" className="card p-4">
              <h2 id="trace-h" className="mb-2 flex items-center gap-2 font-extrabold"><Icon name="qr" className="h-5 w-5 text-brand" /> Harvest batches (QR traceability)</h2>
              {detail.batches.length === 0 ? (
                <p className="text-sm text-muted">No harvest batches have been recorded for this product yet. When a batch is recorded, its QR code shows the harvest date, time and farm location. <Link href="/trace" className="font-semibold text-brand underline">How it works</Link></p>
              ) : (
                <ul className="divide-y divide-line">
                  {detail.batches.map((b) => (
                    <li key={b.qrCode}>
                      <Link href={`/trace/${b.qrCode}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand">
                        <Icon name="calendar" className="h-4 w-4 shrink-0 text-muted" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">{new Date(b.harvestDate).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "UTC" })}{b.harvestTime && ` · ${b.harvestTime}`}</span>
                          <span className="block truncate text-xs text-muted">{b.farmLocation} · Batch {b.qrCode}</span>
                        </span>
                        <Icon name="next" className="h-4 w-4 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="card divide-y divide-line">
              {TRUST_POINTS.map((t) => (
                <div key={t.title} className="flex items-start gap-3 p-4">
                  <Icon name={t.icon} className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                  <div>
                    <p className="text-sm font-bold">{t.title}</p>
                    <p className="text-sm text-muted">{t.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <RecommendRow load={() => recommendForProduct(p.id)} depKey={p.id} className="container-x py-5" />
      {related.length > 0 && (
        <section className="container-x py-5">
          <h2 className="h-section mb-3">Related products</h2>
          <ProductRow items={related} />
        </section>
      )}
      {fromFarmer.length > 0 && (
        <section className="container-x py-5">
          <h2 className="h-section mb-3">More from {farmer?.farm ?? "this farm"}</h2>
          <ProductRow items={fromFarmer} />
        </section>
      )}

      {/* Phone: price and quantity stay at the bottom, above the bottom bar */}
      <div className="fixed inset-x-0 bottom-[66px] z-30 border-t border-line bg-white px-4 py-3 shadow-bar md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <PriceTag price={p.price} mrp={p.mrp} size="md" />
            <p className="truncate text-xs text-muted">{p.unit}{inCart > 0 && <> · <Link href="/cart" className="font-bold text-brand underline">{inCart} in cart – view</Link></>}</p>
          </div>
          <QuantityStepper product={p} size="lg" />
        </div>
      </div>
    </div>
  );
}

