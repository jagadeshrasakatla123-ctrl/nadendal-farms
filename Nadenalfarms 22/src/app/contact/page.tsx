import type { Metadata } from "next";
import Link from "next/link";
import { SITE, hasValue } from "@/lib/site";
import { CANCELLABLE_STATUSES, COD_TEXT, FREE_DELIVERY_TEXT, MIN_WALLET_TOPUP } from "@/lib/rules";
import { Icon, PendingTag, type IconName } from "@/components/kit";
import { getUser } from "@/lib/auth";
import ContactForm from "./ContactForm";

export const metadata: Metadata = { title: "Contact us" };

// CONTACT – details come from src/lib/site.ts. Empty ones show "Coming soon" instead of a fake number.
// The message form saves to the database; the admin reads it under Admin → Support.
export default async function ContactPage() {
  const c = SITE.contact;
  const user = await getUser();
  const items: { icon: IconName; label: string; value: string; href?: string }[] = [
    { icon: "phone", label: "Phone", value: c.phone, href: hasValue(c.phone) ? `tel:${c.phone.replace(/\s/g, "")}` : undefined },
    { icon: "chat", label: "WhatsApp", value: c.whatsapp ? `+${c.whatsapp}` : "", href: hasValue(c.whatsapp) ? `https://wa.me/${c.whatsapp}` : undefined },
    { icon: "mail", label: "Email", value: c.email, href: hasValue(c.email) ? `mailto:${c.email}` : undefined },
    { icon: "pin", label: "Address", value: c.address },
    { icon: "clock", label: "Support hours", value: c.hours },
  ];

  return (
    <div className="container-x max-w-3xl space-y-5 py-5 md:py-8">
      <div>
        <h1 className="h-page">Contact us</h1>
        <p className="mt-1 text-muted">Questions about an order, selling as a farmer, or delivering with us.</p>
      </div>

      <section className="card divide-y divide-line">
        {items.map((it) => (
          <div key={it.label} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
            <Icon name={it.icon} className="h-5 w-5 shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-muted">{it.label}</span>
              {hasValue(it.value) ? (
                it.href ? <a href={it.href} className="font-bold text-brand underline-offset-2 hover:underline">{it.value}</a> : <span className="font-bold">{it.value}</span>
              ) : (
                <span className="font-bold text-muted">Not added yet</span>
              )}
            </span>
            {!hasValue(it.value) && <PendingTag />}
          </div>
        ))}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="h-section">Send us a message</h2>
        <p className="text-sm text-muted">We read every message. Please include your order number if it is about an order.</p>
        <ContactForm name={user?.name} phone={user?.phone} />
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="h-section">Quick answers</h2>
        <Faq q="How much is delivery?" a={FREE_DELIVERY_TEXT.rule} />
        <Faq q="How does cash on delivery work?" a={COD_TEXT.how} />
        <Faq q="Can I cancel?" a={`Yes, while the order is ${CANCELLABLE_STATUSES.length === 2 ? "placed or accepted" : "not yet harvested"}. Once the farmer starts harvesting it can no longer be cancelled. Refunds go to your wallet instantly.`} />
        <Faq q="How do I add money to my wallet?" a={`From the Wallet page, from ₹${MIN_WALLET_TOPUP} at a time.`} />
        <Link href="/faq" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand hover:underline">All questions &amp; answers <Icon name="next" className="h-4 w-4" /></Link>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Link href="/register?role=FARMER" className="card flex items-center gap-3 p-4 font-bold hover:shadow-card"><Icon name="leaf" className="h-6 w-6 text-brand" /> Sell as a farmer <Icon name="next" className="ml-auto h-5 w-5 text-muted" /></Link>
        <Link href="/register?role=DELIVERY" className="card flex items-center gap-3 p-4 font-bold hover:shadow-card"><Icon name="truck" className="h-6 w-6 text-brand" /> Deliver with us <Icon name="next" className="ml-auto h-5 w-5 text-muted" /></Link>
      </section>
    </div>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="group rounded-xl bg-page p-3">
      <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-2 font-bold">
        {q}
        <Icon name="down" className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
      </summary>
      <p className="mt-2 text-sm text-muted">{a}</p>
    </details>
  );
}
