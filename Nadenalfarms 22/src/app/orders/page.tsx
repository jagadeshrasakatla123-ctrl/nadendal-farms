import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canCancel, cancelBlockedReason, PAYMENT_LABEL, rupees } from "@/lib/rules";
import { EmptyState, Icon } from "@/components/kit";
import OrderTimeline from "@/components/OrderTimeline";
import AutoRefresh from "@/components/AutoRefresh";
import CancelButton from "./CancelButton";

export const metadata: Metadata = { title: "My orders" };

// MY ORDERS – newest first. Updates by itself every 15 seconds.
export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ placed?: string }> }) {
  const user = await requireUser(undefined, "/orders");
  const { placed } = await searchParams;
  const orders = await db.order.findMany({
    where: { customerId: user.id },
    include: { items: true, farmer: { select: { farmName: true, name: true } }, deliveryBoy: { select: { name: true, phone: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="container-x max-w-3xl space-y-4 py-5 md:py-8">
      <AutoRefresh seconds={15} />
      <h1 className="h-page">My orders</h1>

      {placed && (
        <div className="card flex items-start gap-3 border-brand bg-brand-50 p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-white"><Icon name="check" className="h-5 w-5" strokeWidth={2.6} /></span>
          <div>
            <p className="font-extrabold text-brand-dark">Order placed!</p>
            <p className="text-sm text-ink">Reference <span className="font-mono font-bold">{placed}</span>. The farmer will accept it soon – this page updates by itself.</p>
          </div>
        </div>
      )}

      {orders.length === 0 ? (
        <EmptyState icon="receipt" title="No orders yet" text="Your orders will appear here, with live progress from harvest to delivery." action={{ label: "Start shopping", href: "/" }} />
      ) : (
        orders.map((o) => (
          <article key={o.id} className="card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link href={`/orders/${o.id}`} className="font-extrabold hover:text-brand-dark">Order #{o.id.slice(-6).toUpperCase()}</Link>
                <p className="text-sm text-muted">{o.farmer.farmName ?? o.farmer.name}</p>
                <p className="text-xs text-muted">{o.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}</p>
              </div>
              <div className="tnum text-right">
                <p className="text-lg font-extrabold">{rupees(o.total)}</p>
                {o.status !== "CANCELLED" && o.balanceDue > 0 && <p className="text-xs text-muted">Paid {rupees(o.amountPaid)} · <b className="text-ink">{rupees(o.balanceDue)} cash at door</b></p>}
              </div>
            </div>

            <OrderTimeline status={o.status} />
            <Link href={`/orders/${o.id}`} className="inline-flex min-h-[40px] items-center gap-1 text-sm font-bold text-brand hover:underline">
              Track order &amp; history <Icon name="next" className="h-4 w-4" />
            </Link>

            <ul className="divide-y divide-line rounded-xl bg-page px-3 text-sm">
              {o.items.map((i) => (
                <li key={i.id} className="tnum flex justify-between gap-3 py-2">
                  <span>{i.name} <span className="text-muted">× {i.qty}</span></span>
                  <span className="font-semibold">{rupees(i.price * i.qty)}</span>
                </li>
              ))}
              {o.deliveryFee > 0 && <li className="tnum flex justify-between gap-3 py-2 text-muted"><span>Delivery fee</span><span>{rupees(o.deliveryFee)}</span></li>}
            </ul>

            {o.deliveryBoy && o.status === "OUT_FOR_DELIVERY" && (
              <a href={`tel:${o.deliveryBoy.phone}`} className="btn-outline w-full sm:w-auto">
                <Icon name="phone" className="h-5 w-5" /> Call {o.deliveryBoy.name} ({o.deliveryBoy.phone})
              </a>
            )}

            {o.status === "CANCELLED" && (
              <p className="text-sm text-danger">
                {o.cancelReason ? `Reason: ${o.cancelReason}` : "Cancelled"}
                {o.amountPaid > 0 && <> · <span className="tnum">{rupees(o.amountPaid)}</span> refunded to your <Link href="/wallet" className="font-bold underline">wallet</Link></>}
              </p>
            )}

            {canCancel(o.status) ? (
              <CancelButton orderId={o.id} amountPaid={o.amountPaid} />
            ) : (
              o.status !== "CANCELLED" && o.status !== "DELIVERED" && (
                <p className="flex items-start gap-1.5 text-xs text-muted"><Icon name="clock" className="h-4 w-4 shrink-0" /> {cancelBlockedReason(o.status)}</p>
              )
            )}
          </article>
        ))
      )}
    </div>
  );
}
