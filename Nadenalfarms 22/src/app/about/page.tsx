import type { Metadata } from "next";
import Link from "next/link";
import { getCatalog } from "@/lib/catalog";
import { SITE, hasValue } from "@/lib/site";
import { Icon } from "@/components/kit";
import { InfoPage, ToBeProvided } from "@/components/InfoPage";
import { FarmToHome } from "@/components/HomeSections";
import FarmerCard from "@/components/FarmerCard";
import Logo from "@/components/Logo";

export const metadata: Metadata = { title: "About us" };

// ABOUT US – how Nadendla Farms works (true for the website today) and the farmers from the database.
// The company's own story comes from src/lib/site.ts (about.story); until it is filled in, the page says so.
export default async function AboutPage() {
  const { farmers, products } = await getCatalog();
  const count = (id: string) => products.filter((p) => p.farmerId === id).length;
  const a = SITE.about;

  return (
    <InfoPage title="About us">
      <section className="card flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:text-left">
        <Logo height={120} />
        <div className="space-y-2">
          <p className="text-xl font-extrabold">{SITE.name}</p>
          <p className="text-muted">{SITE.tagline}</p>
          <p className="text-sm text-muted">
            {hasValue(a.region) && <>Farms in {a.region}</>}
            {hasValue(a.founded) && <> · Since {a.founded}</>}
          </p>
        </div>
      </section>

      <section className="card prose-nf p-5 sm:p-6">
        <h2>Our story</h2>
        {hasValue(a.story) ? <p>{a.story}</p> : <p><ToBeProvided what="the Nadendla Farms story" /></p>}
      </section>

      <section className="space-y-3">
        <h2 className="h-section">How it works</h2>
        <div className="rounded-3xl bg-cream p-4 sm:p-6"><FarmToHome /></div>
      </section>

      <section className="space-y-3">
        <h2 className="h-section">Our farmers</h2>
        {farmers.length === 0 ? (
          <p className="card p-5 text-sm text-muted">Farmers will appear here once they are approved.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {farmers.map((f) => <FarmerCard key={f.id} farmer={f} productCount={count(f.id)} />)}
          </div>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Link href="/register?role=FARMER" className="card flex items-center gap-3 p-4 font-bold transition hover:shadow-card"><Icon name="leaf" className="h-6 w-6 text-brand" /> Sell as a farmer <Icon name="next" className="ml-auto h-5 w-5 text-muted" /></Link>
        <Link href="/contact" className="card flex items-center gap-3 p-4 font-bold transition hover:shadow-card"><Icon name="chat" className="h-6 w-6 text-brand" /> Contact us <Icon name="next" className="ml-auto h-5 w-5 text-muted" /></Link>
      </section>
    </InfoPage>
  );
}
