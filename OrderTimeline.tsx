import { ORDER_STEPS, STATUS_LABEL, type OrderStatus } from "@/lib/rules";

// ORDER PROGRESS:
// Pending confirmation → Confirmed → Processing → Packed → Ready for dispatch → Assigned → Out for delivery → Delivered
// A bar on phones (with the current step written out) and labelled steps on wider screens.
// Cancelled / refund steps are shown as a coloured label instead of the bar.
const SHORT: Record<(typeof ORDER_STEPS)[number], string> = {
  PLACED: "Placed",
  CONFIRMED: "Confirmed",
  HARVESTING: "Processing",
  PACKED: "Packed",
  READY_FOR_DISPATCH: "Ready",
  ASSIGNED: "Assigned",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
};

export default function OrderTimeline({ status }: { status: string }) {
  if (status === "CANCELLED" || status === "REFUND_PROCESSING" || status === "REFUNDED") {
    const cls = status === "REFUNDED" ? "bg-brand-50 text-brand-dark" : status === "REFUND_PROCESSING" ? "bg-turmeric-50 text-turmeric-ink" : "bg-danger-50 text-danger";
    return <p className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${cls}`}>{STATUS_LABEL[status as OrderStatus]}</p>;
  }
  const at = Math.max(0, ORDER_STEPS.indexOf(status as (typeof ORDER_STEPS)[number]));
  const pct = Math.round((at / (ORDER_STEPS.length - 1)) * 100);

  return (
    <div>
      <p className="text-sm font-bold text-brand-dark">{STATUS_LABEL[status as OrderStatus] ?? status}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-50" role="progressbar" aria-valuemin={1} aria-valuemax={ORDER_STEPS.length} aria-valuenow={at + 1} aria-label={`Step ${at + 1} of ${ORDER_STEPS.length}`}>
        <div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${Math.max(pct, 6)}%` }} />
      </div>
      <ol className="mt-2 hidden grid-cols-8 gap-1 text-[11px] sm:grid">
        {ORDER_STEPS.map((s, i) => (
          <li key={s} className={`${i <= at ? "font-bold text-brand-dark" : "text-muted"} ${i === ORDER_STEPS.length - 1 ? "text-right" : i === 0 ? "" : "text-center"}`}>
            {SHORT[s]}
          </li>
        ))}
      </ol>
    </div>
  );
}
