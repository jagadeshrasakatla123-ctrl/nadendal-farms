import Link from "next/link";
import { COD_TEXT, DELIVERY_FEE, FREE_DELIVERY_ABOVE, FREE_DELIVERY_FIRST_ORDER_ONLY, FREE_DELIVERY_TEXT, MIN_WALLET_TOPUP, PREORDER_ADVANCE_PERCENT } from "@/lib/rules";
import { Icon, PendingTag, type IconName } from "@/components/kit";

// HOME PAGE BLOCKS that explain how the shop works.
// Every sentence describes something the website really does today (rules from src/lib/rules.ts),
// or is clearly marked "Coming soon". No invented offers, numbers or claims.

/** Colourful promo tiles (swipe on phones). Each links to the real page about it. */
export function PromoStrip() {
  const tiles: { href: string; title: string; text: string; icon: IconName; cls: string; soon?: boolean }[] = [
    { href: "/products", title: FREE_DELIVERY_FIRST_ORDER_ONLY ? "First order: free delivery" : `Free delivery above ₹${FREE_DELIVERY_ABOVE}`, text: FREE_DELIVERY_FIRST_ORDER_ONLY ? `On ₹${FREE_DELIVERY_ABOVE} or more · ₹${DELIVERY_FEE} after that` : `₹${DELIVERY_FEE} on smaller orders`, icon: "truck", cls: "from-[#476E19] to-[#2F4A10] text-white" },
    { href: "/wallet", title: "Nadendla wallet", text: `Add from ₹${MIN_WALLET_TOPUP} · instant refunds`, icon: "wallet", cls: "from-[#F7B500] to-[#E59A00] text-ink" },
    { href: "/faq", title: "Cash on delivery", text: COD_TEXT.tagline, icon: "card", cls: "from-[#FBF6EA] to-[#F1E8D0] text-ink" },
    { href: "/pre-order", title: "Pre-order the harvest", text: `${PREORDER_ADVANCE_PERCENT}% advance to book, rest on delivery`, icon: "calendar", cls: "from-[#EFF5E4] to-[#DCEAC6] text-ink" },
  ];
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
      {tiles.map((t) => (
        <Link key={t.title} href={t.href}
          className={`group relative flex min-h-[112px] w-[250px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-card lg:w-auto ${t.cls}`}>
          <span className="flex items-start justify-between gap-2">
            <span className="text-[15px] font-extrabold leading-tight">{t.title}</span>
            <Icon name={t.icon} className="h-7 w-7 shrink-0 opacity-80 transition group-hover:scale-110" />
          </span>
          <span className="flex flex-wrap items-center gap-2 text-[13px] font-semibold opacity-90">
            {t.text}
            {t.soon && <PendingTag />}
          </span>
        </Link>
      ))}
    </div>
  );
}

/** "Farm to home" – the real order journey (same steps as order tracking). */
export function FarmToHome() {
  const steps: { icon: IconName; title: string; text: string }[] = [
    { icon: "sprout", title: "Farmers list their harvest", text: "Each product shows the farm that grows it and when it was harvested." },
    { icon: "cart", title: "You place an order", text: "Pay online, from your wallet, or cash on delivery with a small advance." },
    { icon: "leaf", title: "The farmer harvests & packs", text: "Your farmer accepts the order, harvests and packs it." },
    { icon: "truck", title: "Delivered to your door", text: "A delivery partner brings it to you. Track every step live." },
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.title} className="relative rounded-2xl bg-white/80 p-4 shadow-[0_1px_0_rgba(23,36,27,0.05)]">
          <span className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white"><Icon name={s.icon} className="h-5 w-5" /></span>
            <span className="text-xs font-extrabold uppercase tracking-wide text-brand-dark">Step {i + 1}</span>
          </span>
          <p className="mt-3 font-extrabold">{s.title}</p>
          <p className="mt-0.5 text-sm text-muted">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** QR traceability promotion – the feature is being prepared, and says so. */
export function TraceabilityPromo() {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-forest p-6 text-white sm:p-8">
      <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/5" aria-hidden="true" />
      <div className="absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/5" aria-hidden="true" />
      <div className="relative grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-2"><PendingTag>Coming soon</PendingTag></span>
          <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">Scan. Know your farm.</h2>
          <p className="max-w-xl text-sm leading-relaxed text-[#DDE8CF] sm:text-base">
            Each batch will carry a QR code. Scan it to see the <b className="text-white">date of harvest</b>, the <b className="text-white">time of harvest</b> and the <b className="text-white">place of origin</b>.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/trace" className="btn-secondary"><Icon name="scan" className="h-5 w-5" /> Open the QR scanner</Link>
            <Link href="/trace#how" className="inline-flex min-h-[44px] items-center rounded-xl border-[1.5px] border-white/70 px-5 text-sm font-bold text-white hover:bg-white/10">How it works</Link>
          </div>
        </div>
        <div className="hidden h-36 w-36 items-center justify-center rounded-3xl bg-white text-forest md:flex" aria-hidden="true">
          <Icon name="qr" className="h-24 w-24" strokeWidth={1.4} />
        </div>
      </div>
    </div>
  );
}

/** Why shop here – only things the site really does. */
export function CustomerBenefits() {
  const items: { icon: IconName; title: string; text: string }[] = [
    { icon: "users", title: "Straight from farmers", text: "Every product names the farm that grows it." },
    { icon: "clock", title: "Harvest dates shown", text: "Fresh produce shows how many days ago it was harvested." },
    { icon: "truck", title: FREE_DELIVERY_TEXT.short, text: FREE_DELIVERY_TEXT.rule },
    { icon: "refund", title: "Cancel until harvesting", text: "Full refund to your wallet, instantly." },
    { icon: "card", title: "Flexible payment", text: `Cash on delivery (${COD_TEXT.tagline.toLowerCase()}), wallet, and UPI / card once online payment is switched on.` },
    { icon: "receipt", title: "Live order tracking", text: "See each step: accepted, harvesting, packed, on the way." },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {items.map((b) => (
        <li key={b.title} className="card flex flex-col gap-2 p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-card">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand"><Icon name={b.icon} className="h-5 w-5" /></span>
          <p className="text-sm font-extrabold leading-tight">{b.title}</p>
          <p className="text-[13px] leading-snug text-muted">{b.text}</p>
        </li>
      ))}
    </ul>
  );
}
