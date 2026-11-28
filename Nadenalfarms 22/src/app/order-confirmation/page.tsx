import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { STATUS_LABEL, type OrderStatus } from "@/lib/rules";
import { orderNumber } from "@/lib/orderDisplay";
import { EmptyState, Icon } from "@/components/kit";
import OrderReceipt from "@/components/OrderReceipt";
import PrintButton from "@/components/PrintButton";

export const metadata: Metadata = { title: "Order placed" };

// ORDER CONFIRMATION – shown right after checkout: /order-confirmation?group=<order ID>
// Reads the REAL orders saved by the server for THIS customer (one per farm). Nothing here is simulated:
// if no order exists for this ID and this person, it says so. Another person's order ID shows nothing.
// Payment status comes from the order: an online order is only "Paid" after the server verified the payment.
export default async function OrderConfirmationPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const { group } = await searchParams;
  const user = await requireUser(undefined, `/order-confirmation${group ? `?group=${encodeURIComponent(group)}` : ""}`);
  const ref = typeof group === "string" ? group.trim().slice(0, 64) : "";

  const orders = ref
    ? await db.order.findMany({
        where: { groupId: ref, customerId: user.id },
        include: { items: true, farmer: { select: { farmName: true, name: true } }, events: { orderBy: { createdAt: "asc" }, take: 1 } },
        orderBy: { createdAt: "asc" },
      })
    : [];

  if (orders.length === 0) {
    return (
      <div className="container-x max-w-xl py-10">
        <EmptyState icon="receipt" title="We couldn't find that order" text="The link may be incomplete. All your orders are listed under My orders." action={{ label: "Go to My orders", href: "/orders" }} />
      </div>
    );
  }

  const waitingForArea = orders.some((o) => o.events[0]?.note?.startsWith("Waiting for Nadendla Farms to confirm delivery"));

  return (
    <div className="container-x max-w-2xl space-y-4 py-6 md:py-10">
      <section className="no-print card flex flex-col items-center gap-2 px-6 py-8 text-center">
        <span className="flex h-16 w-16 animate-pop items-center justify-center rounded-full bg-brand text-white shadow-card">
          <Icon name="check" className="h-8 w-8" strokeWidth={2.8} />
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Order placed</h1>
        <p className="max-w-md text-sm text-muted">
          {orders.length > 1
            ? `Your items come from ${orders.length} farms, so you will see ${orders.length} orders. Each farmer confirms, harvests and packs their part.`
            : "Your farmer will confirm the order, then harvest and pack it for you."}
        </p>
        <p className="mt-1 rounded-full bg-page px-3 py-1 text-xs text-muted">Order ID <span className="font-mono font-bold text-ink">{ref}</span></p>
      </section>

      {waitingForArea && (
        <p className="no-print flex items-start gap-2 rounded-2xl bg-turmeric-50 p-3.5 text-sm text-turmeric-ink">
          <Icon name="clock" className="mt-0.5 h-4 w-4 shrink-0" />
          <span><b>Pending confirmation.</b> Our delivery areas are still being set up, so our team will confirm we can deliver to your PIN code before the order is prepared. If we can&apos;t, the order is cancelled and you are told.</span>
        </p>
      )}

      <OrderReceipt orders={orders} customer={{ name: user.name, phone: user.phone }} />

      <section className="no-print card space-y-2 p-4 sm:p-5">
        <h2 className="h-section">Track each part</h2>
        <ul className="divide-y divide-line">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-sm"><b>#{orderNumber(o.id)}</b> <span className="text-muted">· {o.farmer.farmName ?? o.farmer.name} · {STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span></span>
              <Link href={`/orders/${o.id}`} className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand hover:underline">
                View order <Icon name="next" className="h-4 w-4" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="flex items-start gap-2 text-xs text-muted">
          <Icon name="refund" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          You can cancel from the order page until the farmer starts harvesting.
        </p>
      </section>

      <div className="no-print grid gap-2 sm:grid-cols-3">
        <Link href={orders.length === 1 ? `/orders/${orders[0].id}` : "/orders"} className="btn-primary h-12"><Icon name="receipt" className="h-5 w-5" /> View order</Link>
        <Link href="/products" className="btn-outline h-12">Continue shopping</Link>
        <PrintButton label="Download receipt" />
      </div>
    </div>
  );
}
