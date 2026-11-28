import type { Metadata } from "next";
import Link from "next/link";
import { Icon, PendingTag, type IconName } from "@/components/kit";
import QrScanner from "./QrScanner";

export const metadata: Metadata = { title: "QR traceability" };

// QR TRACEABILITY – scanner + explanation. Batch QR codes are not issued yet (later phase:
// a Batch table with harvest date, time and place, and QR codes generated per batch).
// Until then a scanned or typed code opens /trace/<code>, which shows only what is really on record.
export default function TracePage() {
  const fields: { icon: IconName; title: string; text: string }[] = [
    { icon: "calendar", title: "Date of harvest", text: "The day this batch was harvested." },
    { icon: "clock", title: "Time of harvest", text: "When the farmer picked it." },
    { icon: "pin", title: "Place of origin", text: "The farm and village it comes from." },
  ];
  return (
    <div className="container-x max-w-3xl space-y-6 py-5 md:py-8">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="h-page">Scan. Know your farm.</h1>
          <PendingTag className="px-3 py-1 text-xs">Batch QR codes coming soon</PendingTag>
        </div>
        <p className="mt-1 text-muted">Scan the QR code on a Nadendla Farms pack to see where and when it was harvested.</p>
      </div>

      <section className="card p-4 sm:p-6">
        <QrScanner />
      </section>

      <section id="how" className="scroll-mt-[calc(var(--hdr)+16px)] space-y-3">
        <h2 className="h-section">What each QR code will show</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {fields.map((f) => (
            <li key={f.title} className="card p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand"><Icon name={f.icon} className="h-5 w-5" /></span>
              <p className="mt-2 font-extrabold">{f.title}</p>
              <p className="text-sm text-muted">{f.text}</p>
            </li>
          ))}
        </ul>
        <p className="rounded-2xl bg-cream p-4 text-sm text-muted">
          QR codes are not printed on packs yet. Meanwhile, every product page has a <b className="text-ink">“Where does this come from?”</b> link that shows the farm and the harvest date on record.
        </p>
      </section>

      <Link href="/products" className="btn-outline">Browse products <Icon name="next" className="h-4 w-4" /></Link>
    </div>
  );
}
