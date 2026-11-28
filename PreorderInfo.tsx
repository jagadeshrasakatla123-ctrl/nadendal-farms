import { PREORDER_ADVANCE_PERCENT, preorderSplit, rupees } from "@/lib/rules";
import { Icon } from "@/components/kit";
import type { Product } from "@/lib/types";
import PreorderBookForm from "./PreorderBookForm";

// PRE-ORDER BOX – shown on a product the seller opened for pre-order (book before harvest).
// Shows only what the seller entered (expected date, note), the 20% advance / rest-on-delivery split for one pack,
// and – on the product page – the booking form (src/components/PreorderBookForm.tsx).
export default function PreorderInfo({ product, compact = false }: { product: Pick<Product, "id" | "slug" | "price" | "unit" | "preorder">; compact?: boolean }) {
  const po = product.preorder;
  if (!po) return null;
  const { advance, remaining } = preorderSplit(product.price);
  const when = po.availableFrom ? new Date(po.availableFrom).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }) : null;
  return (
    <div className={`rounded-2xl border border-dashed border-turmeric bg-turmeric-50/60 ${compact ? "p-3" : "p-4"} space-y-2 text-sm`}>
      <p className="flex flex-wrap items-center gap-2 font-extrabold text-turmeric-ink">
        <Icon name="calendar" className="h-4 w-4" /> Pre-order – book before harvest
      </p>
      <p className="text-ink">
        {when ? <>Expected from <b>{when}</b>.</> : "Expected date not announced yet."}
        {po.note && <> {po.note}</>}
      </p>
      <p className="tnum text-muted">
        Per {product.unit}: pay {PREORDER_ADVANCE_PERCENT}% now <b className="text-ink">{rupees(advance)}</b> · the rest <b className="text-ink">{rupees(remaining)}</b> on delivery.
      </p>
      {!compact && <PreorderBookForm productId={product.id} slug={product.slug} />}
    </div>
  );
}
