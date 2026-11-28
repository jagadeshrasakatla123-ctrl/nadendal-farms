import type { Metadata } from "next";
import Link from "next/link";
import { PREORDER_ADVANCE_PERCENT, rupees } from "@/lib/rules";
import { getCatalog } from "@/lib/catalog";
import ProductImage from "@/components/ProductImage";
import PreorderInfo from "@/components/PreorderInfo";
import { Icon, type IconName } from "@/components/kit";
import PreorderCalculator from "./PreorderCalculator";

export const metadata: Metadata = { title: "Pre-orders" };

// PRE-ORDERS – how pre-orders work and the products open for booking (a farmer or the admin opens them in the
// product's Edit form). Customers book on the product page: 20% advance now (wallet or online), the rest on delivery.
// Rules: src/lib/preorderRules.ts. Bookings are kept apart from today's stock until the harvest is ready.
export default async function PreorderPage() {
  const open = (await getCatalog()).products.filter((p) => p.preorder);
  const remainingPercent = 100 - PREORDER_ADVANCE_PERCENT;
  const steps: { icon: IconName; title: string; text: string }[] = [
    { icon: "calendar", title: "Choose an upcoming harvest", text: "Open a product below and choose how many and where to deliver." },
    { icon: "card", title: `Pay ${PREORDER_ADVANCE_PERCENT}% to book`, text: "From your wallet or online (UPI / card). This reserves your share of the harvest." },
    { icon: "leaf", title: "The farmer harvests for you", text: "When the harvest is ready, your booking becomes an order – follow it in My orders." },
    { icon: "wallet", title: `Pay the remaining ${remainingPercent}% on delivery`, text: "In cash, to the delivery partner." },
  ];

  return (
    <div className="container-x max-w-3xl space-y-5 py-5 md:py-8">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="h-page">Pre-orders</h1>
          <Link href="/preorders" className="btn-outline h-10 min-h-0 text-sm">My pre-orders</Link>
        </div>
        <p className="mt-1 text-muted">Book produce before it is harvested, with a {PREORDER_ADVANCE_PERCENT}% advance.</p>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.title} className="card flex gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand"><Icon name={s.icon} className="h-5 w-5" /></span>
            <span>
              <span className="block text-xs font-extrabold uppercase tracking-wide text-brand-dark">Step {i + 1}</span>
              <span className="block font-extrabold">{s.title}</span>
              <span className="block text-sm text-muted">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>

      <section className="card space-y-3 p-5" aria-labelledby="po-open">
        <h2 id="po-open" className="h-section">Open for pre-order</h2>
        {open.length === 0 ? (
          <p className="text-sm text-muted">No products are open for pre-order right now. Products appear here when a farmer opens an upcoming harvest for booking.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {open.map((p) => (
              <li key={p.id} className="space-y-2 rounded-2xl border border-line p-3">
                <Link href={`/product/${p.slug}`} className="flex items-center gap-3">
                  <ProductImage src={p.imageUrl} alt="" emoji={p.emoji} sizes="48px" className="h-12 w-12 shrink-0 rounded-xl text-2xl" />
                  <span className="min-w-0"><span className="block truncate font-bold">{p.name}</span><span className="tnum text-xs text-muted">{p.unit} · {rupees(p.price)}</span></span>
                </Link>
                <PreorderInfo product={p} compact />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="h-section">See the split</h2>
        <p className="text-sm text-muted">Type an order amount to see the advance and the remaining amount. This is a calculator only – book on the product&apos;s page.</p>
        <PreorderCalculator />
      </section>

      <section className="card space-y-2 p-5 text-sm">
        <h2 className="h-section">The rules</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>You pay {PREORDER_ADVANCE_PERCENT}% when you book. The price and the delivery charge are fixed when you book.</li>
          <li>The remaining {remainingPercent}% is paid <b className="text-ink">on delivery</b>, after the harvest, in cash to the delivery partner.</li>
          <li>You can cancel any time before the harvest is ready: the <b className="text-ink">full advance goes back to your wallet</b>.</li>
          <li>If the harvest fails, your booking is cancelled and the <b className="text-ink">full advance is refunded to your wallet</b>.</li>
          <li>Once the harvest is ready your booking becomes a normal order, with the same cancellation rules as any order.</li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/products" className="btn-primary">Shop what&apos;s available now</Link>
        <Link href="/faq" className="btn-outline">Read the FAQ</Link>
      </div>
    </div>
  );
}
