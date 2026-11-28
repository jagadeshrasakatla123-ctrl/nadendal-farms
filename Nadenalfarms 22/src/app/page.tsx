"use client";
import Link from "next/link";
import { useCatalog } from "@/context/CatalogContext";
import { isHarvestedToday } from "@/lib/display";
import type { Tag } from "@/lib/types";
import { onePerFamily } from "@/lib/productRules";
import { EmptyState, Icon } from "@/components/kit";
import HeroBanners from "@/components/HeroBanners";
import DeliveryCheck from "@/components/DeliveryCheck";
import Section from "@/components/Section";
import ProductRow from "@/components/ProductRow";
import FarmerCard from "@/components/FarmerCard";
import CategoryTiles from "@/components/CategoryTiles";
import { CustomerBenefits, FarmToHome, PromoStrip, TraceabilityPromo } from "@/components/HomeSections";
import AutoRefresh from "@/components/AutoRefresh";
import RecommendRow from "@/components/RecommendRow";
import { recommendBuyAgain } from "@/lib/actions/recommend";

// HOME PAGE – every product, price and farmer shown comes from the database
// (products switched ON by approved farmers). Stock and prices refresh by themselves every 30 seconds.
// Empty sections say so plainly instead of showing made-up items.

export default function Home() {
  const { products: all, farmers, activeCategories, user } = useCatalog();
  const products = onePerFamily(all); // one card per product (other pack sizes are inside the card)

  const byTag = (t: Tag) => products.filter((p) => p.tags.includes(t.toLowerCase()));
  const byCat = (...c: string[]) => products.filter((p) => c.includes(p.category));
  const today = products.filter(isHarvestedToday);
  const countFor = (farmerId: string) => products.filter((p) => p.farmerId === farmerId).length;

  // Fresh produce first (vegetables + leafy, fruits), then a row for every other category on sale,
  // in the admin's order. A category the admin switches on later gets its own row automatically.
  const has = (id: string) => activeCategories.some((c) => c.id === id);
  const rows: { id: string; cat: string; title: string; subtitle: string; extra?: string[] }[] = [
    ...(has("vegetables") ? [{ id: "fresh-vegetables", cat: "vegetables", extra: has("leafy") ? ["leafy"] : [], title: "Fresh vegetables", subtitle: "Vegetables and leafy greens from our farms" }] : []),
    ...(has("fruits") ? [{ id: "fresh-fruits", cat: "fruits", title: "Fresh fruits", subtitle: "Seasonal fruits, picked ripe" }] : []),
  ];
  const pantryRows: typeof rows = activeCategories
    .filter((c) => !["vegetables", "leafy", "fruits"].includes(c.id))
    .map((c) => ({ id: c.id, cat: c.id, title: c.name, subtitle: c.description.length > 0 && c.description.length <= 80 ? c.description : "" }));

  return (
    <>
      <AutoRefresh seconds={30} />
      <HeroBanners />

      <section aria-label="Offers and services" className="container-x pt-4 md:pt-6">
        <PromoStrip />
      </section>

      <Section title="Shop by category" href="/categories" linkLabel="All categories">
        <CategoryTiles />
      </Section>

      {/* Signed-in customers: their own earlier products that are on sale now (module 2) */}
      {user?.role === "CUSTOMER" && <RecommendRow load={recommendBuyAgain} depKey={user.id} className="container-x py-5" />}

      {today.length > 0 && (
        <Section
          title="Harvested today"
          subtitle="Picked this morning by our farmers"
          badge={<span className="chip bg-turmeric text-ink">FRESH</span>}
        >
          <ProductRow items={today} />
        </Section>
      )}

      {products.length === 0 && (
        <section className="container-x py-5 md:py-7">
          <EmptyState icon="leaf" title="Our farmers are listing their first harvest" text="There are no products on sale yet. Please check back soon – new products appear here as soon as farmers add them." />
        </section>
      )}

      {products.length > 0 && <>
      <Section title="Featured" subtitle="Our most loved picks" href="/products">
        <ProductRow items={byTag("featured")} emptyText="Featured products will appear here once our farmers add them." />
      </Section>

      {rows.map((r) => (
        <Section key={r.id} id={r.id} title={r.title} subtitle={r.subtitle} href={`/category/${r.cat}`}>
          <ProductRow items={byCat(r.cat, ...(r.extra ?? []))} />
        </Section>
      ))}
      </>}

      {/* FARM TO HOME */}
      <section id="farm-to-home" className="container-x py-5 md:py-7">
        <div className="rounded-3xl bg-cream p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="h-section">Farm to home</h2>
              <p className="mt-0.5 text-sm text-muted">No middlemen: the farmer who grows it packs it for you</p>
            </div>
            <Link href="/about" className="inline-flex min-h-[44px] items-center gap-0.5 text-sm font-bold text-brand hover:text-brand-dark">
              About us <Icon name="next" className="h-4 w-4" />
            </Link>
          </div>
          <FarmToHome />
          {byTag("farmDirect").length > 0 && (
            <div className="mt-6">
              <h3 className="mb-3 font-extrabold">Sold straight by the farmer</h3>
              <ProductRow items={byTag("farmDirect")} />
            </div>
          )}
          <div id="farmers" className="mt-6 scroll-mt-[calc(var(--hdr)+12px)]">
            <h3 className="font-extrabold">Meet your farmers</h3>
            <p className="mb-3 mt-0.5 text-sm text-muted">The people who grow your food</p>
            {farmers.length === 0 ? (
              <p className="text-sm text-muted">Farmers will appear here once they are approved.</p>
            ) : (
              <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
                {farmers.map((f) => <FarmerCard key={f.id} farmer={f} productCount={countFor(f.id)} />)}
              </div>
            )}
          </div>
        </div>
      </section>

      {products.length > 0 && pantryRows.map((r) => (
        <Section key={r.id} id={r.id} title={r.title} subtitle={r.subtitle || undefined} href={`/category/${r.cat}`}>
          <ProductRow items={byCat(r.cat)} emptyText={`No ${r.title.toLowerCase()} on sale right now – check back after the next harvest.`} />
        </Section>
      ))}

      <section className="container-x py-5 md:py-7">
        <TraceabilityPromo />
      </section>

      <Section title="Why shop with Nadendla Farms">
        <CustomerBenefits />
      </Section>

      <Section title="Good to know">
        <DeliveryCheck />
      </Section>

      <div className="container-x pb-4 pt-2 text-center">
        <Link href="/products" className="btn-outline">
          Browse all {products.length} products <Icon name="next" className="h-4 w-4" />
        </Link>
      </div>
    </>
  );
}
