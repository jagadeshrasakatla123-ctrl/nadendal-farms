import { Icon, TRUST_POINTS } from "@/components/kit";

// "GOOD TO KNOW" – the store's real rules (from src/lib/rules.ts).
// The old coupon cards (FRESH20, MILLET10…) were removed because no coupon logic exists.
// When real offers are built, add them here.
export default function OfferCards() {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {TRUST_POINTS.map((t) => (
        <div key={t.title} className="card flex items-start gap-3 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
            <Icon name={t.icon} className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-extrabold">{t.title}</p>
            <p className="mt-0.5 text-sm text-muted">{t.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
