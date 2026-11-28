import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { cancelMyPreorder } from "@/lib/actions/preorder";
import { customerCanCancel, PENDING_ADVANCE_MINUTES, PREORDER_STATUS_LABEL } from "@/lib/preorderRules";
import { rupees } from "@/lib/rules";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, Icon } from "@/components/kit";

export const metadata: Metadata = { title: "My pre-orders", robots: { index: false } };

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null);
const CLS: Record<string, string> = { ADVANCE_PAID: "bg-turmeric-50 text-turmeric-ink", ADVANCE_PENDING: "bg-page text-muted", CONVERTED: "bg-brand-50 text-brand-dark", CANCELLED: "bg-page text-muted" };

// MY PRE-ORDERS – bookings for coming harvests. Cancel any time before the harvest is ready (full advance → wallet).
export default async function MyPreordersPage() {
  const user = await requireUser(undefined, "/preorders");
  const rows = await db.preorderRecord.findMany({
    where: { userId: user.id, status: { not: "DRAFT" } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { product: { select: { name: true, unit: true, slug: true, farmer: { select: { farmName: true, name: true } } } } },
  });
  const stale = (r: { status: string; createdAt: Date }) => r.status === "ADVANCE_PENDING" && r.createdAt < new Date(Date.now() - PENDING_ADVANCE_MINUTES * 60_000);

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h-page">My pre-orders</h1>
        <Link href="/pre-order" className="btn-outline h-10 min-h-0 text-sm">How pre-orders work</Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon="calendar" title="No pre-orders yet" text="Book produce before it is harvested with a 20% advance – the rest is paid on delivery." action={{ label: "See what's open for pre-order", href: "/pre-order" }} />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="card space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/product/${r.product.slug}`} className="font-extrabold hover:text-brand">{r.qty} × {r.product.name} <span className="font-normal text-muted">({r.product.unit})</span></Link>
                  <p className="text-xs text-muted">From {r.product.farmer.farmName ?? r.product.farmer.name} · booked {day(r.createdAt)}{r.expectedAvailableAt && ` · expected ${day(r.expectedAvailableAt)}`}</p>
                </div>
                <span className={`chip ${CLS[r.status] ?? "bg-page text-muted"}`}>{stale(r) ? "Not paid – not booked" : PREORDER_STATUS_LABEL[r.status] ?? r.status}</span>
              </div>
              <p className="tnum text-sm">Total {rupees(r.total)} · advance {rupees(r.advanceAmount)} {r.status === "ADVANCE_PENDING" ? "(not paid)" : "paid"} · <b>{rupees(r.remainingAmount)} on delivery</b>{r.deliveryFee === 0 ? " · free delivery" : ""}</p>
              <p className="text-xs text-muted">Deliver to: {r.address}</p>
              {r.status === "CANCELLED" && <p className="text-xs text-muted">{r.cancelReason}{r.refundedAmount > 0 && ` – ${rupees(r.refundedAmount)} back in your wallet.`}</p>}
              {r.status === "CONVERTED" && r.orderId && <Link href={`/orders/${r.orderId}`} className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"><Icon name="receipt" className="h-4 w-4" /> Track the order</Link>}
              {customerCanCancel(r.status) && (
                <ActionForm action={cancelMyPreorder} okText="Cancelled – advance back in your wallet">
                  <input type="hidden" name="id" value={r.id} />
                  <SubmitButton className="btn-outline h-10 min-h-0 text-sm text-danger" pendingText="Cancelling…" confirm={`Cancel this pre-order? ${rupees(r.advanceAmount)} goes back to your wallet.`}>Cancel pre-order</SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
