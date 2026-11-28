// SMALL SHARED PIECES used on many pages. No browser-only code here,
// so they work in both server and client components.
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { COD_TEXT, FREE_DELIVERY_TEXT } from "@/lib/rules";

export { Icon, type IconName } from "./Icon";

/** Text box style used by every form (46 px tall, clear focus ring, red border when invalid). */
export const inputCls =
  "w-full min-h-[46px] rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/15 aria-[invalid=true]:border-danger";

/** Marks something that is NOT built yet. Plain text – never clickable – so nothing pretends to work. */
export function PendingTag({ children = "Coming soon", className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full bg-turmeric-50 px-2 py-0.5 text-[10.5px] font-bold text-turmeric-ink ${className}`}>
      {children}
    </span>
  );
}

/** Green tick shown next to admin-verified farmers. */
export function VerifiedTick({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label="Verified farmer" className={`shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="10" fill="#476E19" />
      <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Selling price with the crossed-out MRP when there is a discount. */
export function PriceTag({ price, mrp, size = "md" }: { price: number; mrp?: number; size?: "sm" | "md" | "lg" }) {
  const big = size === "lg" ? "text-2xl" : size === "sm" ? "text-[15px]" : "text-base";
  const small = size === "lg" ? "text-sm" : "text-xs";
  return (
    <span className="tnum inline-flex items-baseline gap-1.5">
      <span className={`${big} font-extrabold text-ink`}>₹{price.toLocaleString("en-IN")}</span>
      {mrp !== undefined && mrp > price && <s className={`${small} text-muted`}>₹{mrp.toLocaleString("en-IN")}</s>}
    </span>
  );
}

/** Heading row for a page section, with an optional "See all" link. */
export function SectionHeader({ title, subtitle, href, linkLabel = "See all", badge }: {
  title: string; subtitle?: string; href?: string; linkLabel?: string; badge?: ReactNode;
}) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3 md:mb-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="h-section">{title}</h2>
          {badge}
        </div>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {href && (
        <Link href={href} className="inline-flex min-h-[44px] shrink-0 items-center gap-0.5 text-sm font-bold text-brand hover:text-brand-dark">
          {linkLabel}
          <Icon name="next" className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

/** Friendly "nothing here" message with an optional next step. */
export function EmptyState({ icon = "box", title, text, action }: {
  icon?: IconName; title: string; text?: string; action?: { label: string; href: string };
}) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand">
        <Icon name={icon} className="h-7 w-7" />
      </span>
      <p className="mt-1 font-bold">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action && <Link href={action.href} className="btn-primary mt-3">{action.label}</Link>}
    </div>
  );
}

/** The three real store rules, read from src/lib/rules.ts so the numbers are always right. */
export const TRUST_POINTS: { icon: IconName; short: string; title: string; text: string }[] = [
  {
    icon: "truck",
    short: FREE_DELIVERY_TEXT.short,
    title: FREE_DELIVERY_TEXT.short,
    text: FREE_DELIVERY_TEXT.rule,
  },
  {
    icon: "card",
    short: COD_TEXT.short,
    title: COD_TEXT.title,
    text: COD_TEXT.how,
  },
  {
    icon: "refund",
    short: "Instant wallet refunds",
    title: "Cancel free until harvesting starts",
    text: "Full refund to your wallet, instantly.",
  },
];
