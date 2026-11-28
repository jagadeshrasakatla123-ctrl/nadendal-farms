import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { orderScope } from "@/lib/orderAccess";
import { canCancel, cancelBlockedReason, CLOSED_STATUSES, STATUS_LABEL, type OrderStatus } from "@/lib/rules";
import { orderNumber, orderWhen } from "@/lib/orderDisplay";
import { Icon } from "@/components/kit";
import OrderTimeline from "@/components/OrderTimeline";
import OrderReceipt from "@/components/OrderReceipt";
import PrintButton from "@/components/PrintButton";
import AutoRefresh from "@/components/AutoRefresh";
import CancelButton from "../CancelButton";
import FeedbackForm from "../FeedbackForm";
import { feedbackProblem } from "@/lib/supportRules";

export const metadata: Metadata = { title: "Track order" };

const WHO: Record<string, string> = { CUSTOMER: "You", FARMER: "Farmer", DELIVERY: "Delivery partner", ADMIN: "Nadendla Farms", SYSTEM: "System" };

// ORDER TRACKING – progress bar, the full status history (from the OrderEvent table, with date and time),
// and the receipt. Only the customer, the farm, the assigned delivery partner and the admin can open it
// (orderScope); anyone else gets "not found".
export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(undefined, `/orders/${id}`);
  const o = await db.order.findFirst({
    where: { AND: [{ id }, orderScope(user)] },
    include: {
      items: true,
      customer: { select: { name: true, phone: true } },
      farmer: { select: { farmName: true, name: true, location: true } },
      deliveryBoy: { select: { name: true, phone: true } },
      events: { orderBy: { createdAt: "asc" } },
      feedback: { select: { rating: true, comment: true } },
    },
  });
  if (!o) notFound();
  const mine = o.customerId === user.id;
  const closed = CLOSED_STATUSES.includes(o.status as OrderStatus);
  const canRate = mine && !feedbackProblem(o, user.id); // delivered, own order, within 30 days

  return (
    <div className="container-x max-w-3xl space-y-4 py-5 md:py-8">
      {!closed && <AutoRefresh seconds={15} />}
      <Link href="/orders" className="no-print inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"><Icon name="back" className="h-4 w-4" /> My orders</Link>

      <section className="no-print card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold">Order #{orderNumber(o.id)}</h1>
            <p className="text-sm text-muted">From {o.farmer.farmName ?? o.farmer.name}{o.farmer.location && ` · ${o.farmer.location}`}</p>
            <p className="text-xs text-muted">Placed {orderWhen(o.createdAt)} · Order ID {o.groupId}</p>
          </div>
        </div>
        <OrderTimeline status={o.status} />
        {o.deliveryBoy && (o.status === "ASSIGNED" || o.status === "OUT_FOR_DELIVERY") && (
          <a href={`tel:${o.deliveryBoy.phone}`} className="btn-outline w-full sm:w-auto"><Icon name="phone" className="h-5 w-5" /> Call {o.deliveryBoy.name}</a>
        )}
        {o.status === "CANCELLED" && o.cancelReason && <p className="text-sm text-danger">Cancelled: {o.cancelReason}</p>}
        {mine && (canCancel(o.status) ? <CancelButton orderId={o.id} amountPaid={o.amountPaid - o.amountRefunded} /> :
          !closed && <p className="flex items-start gap-1.5 text-xs text-muted"><Icon name="clock" className="h-4 w-4 shrink-0" /> {cancelBlockedReason(o.status)}</p>)}
      </section>

      <section className="no-print card p-4 sm:p-5">
        <h2 className="h-section mb-3">Status history</h2>
        {o.events.length === 0 ? (
          <p className="text-sm text-muted">Step-by-step history is recorded for orders placed after the latest update.</p>
        ) : (
          <ol className="relative space-y-4 border-l-2 border-brand-50 pl-5">
            {o.events.map((e) => (
              <li key={e.id} className="relative">
                <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white ${e.status === "CANCELLED" ? "bg-danger" : "bg-brand"}`} aria-hidden="true" />
                <p className="text-sm font-bold">{STATUS_LABEL[e.status as OrderStatus] ?? e.status}</p>
                <p className="text-xs text-muted"><time dateTime={e.createdAt.toISOString()}>{orderWhen(e.createdAt)}</time> · {WHO[e.actorRole ?? "SYSTEM"] ?? e.actorRole}</p>
                {e.note && <p className="mt-0.5 text-sm">{e.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      {canRate && (
        <section className="no-print card p-4 sm:p-5">
          <FeedbackForm orderId={o.id} rating={o.feedback?.rating} comment={o.feedback?.comment} />
        </section>
      )}
      {mine && (
        <Link href={`/account/support?order=${o.id}`} className="no-print card flex min-h-[56px] items-center gap-3 p-4 font-bold hover:shadow-card">
          <Icon name="chat" className="h-5 w-5 text-brand" /> Need help with this order? <span className="text-sm font-normal text-muted">Question, complaint or refund request</span>
          <Icon name="next" className="ml-auto h-5 w-5 text-muted" />
        </Link>
      )}

      <OrderReceipt orders={[o]} customer={{ name: o.customer.name, phone: o.customer.phone }} />
      {o.items.length > 0 && (
        <p className="no-print flex flex-wrap gap-x-3 gap-y-1 text-xs">
          <span className="text-muted">Trace where it was grown:</span>
          {o.items.map((i) => (
            <Link key={i.id} href={`/trace/${i.productId}`} className="inline-flex min-h-[32px] items-center gap-0.5 font-bold text-brand hover:underline"><Icon name="qr" className="h-3.5 w-3.5" /> {i.name}</Link>
          ))}
        </p>
      )}
      <div className="no-print grid gap-2 sm:grid-cols-2">
        <PrintButton />
        <Link href="/products" className="btn-outline h-12">Continue shopping</Link>
      </div>
    </div>
  );
}
