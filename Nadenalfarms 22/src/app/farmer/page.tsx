import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canCancel, FARMER_NEXT, PAYMENT_LABEL, rupees, STATUS_LABEL, type OrderStatus } from "@/lib/rules";
import { advanceOrder, rejectOrder } from "@/lib/actions/farmer";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, Icon } from "@/components/kit";
import AutoRefresh from "@/components/AutoRefresh";
import ProductEditor from "@/components/ProductEditor";
import AddProductForm from "./AddProductForm";
import PreorderBookings from "@/components/PreorderBookings";
import { getCatalog } from "@/lib/catalog";

export const metadata: Metadata = { title: "Farmer panel" };

// FARMER PANEL – Orders (accept → start harvesting → packed → ready for dispatch, or reject) | My products |
// Pre-orders (bookings for coming harvests: harvest ready → order, or harvest failed → refund).
export default async function FarmerPanel({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser(["FARMER"], "/farmer");
  const t = (await searchParams).tab;
  const tab = t === "products" ? "products" : t === "preorders" ? "preorders" : "orders";

  if (!user.approved) {
    return (
      <div className="container-x max-w-xl py-10">
        <EmptyState icon="clock" title="Your farmer account is waiting for approval" text="Our team checks every farm before it can sell. You can add products as soon as you are approved – this usually takes a day." action={{ label: "Back to the shop", href: "/" }} />
      </div>
    );
  }

  const categories = (await getCatalog()).categories.filter((c) => c.status === "ACTIVE").map((c) => ({ id: c.id, name: c.name }));
  const [orders, products, counts, earned, booked] = await Promise.all([
    db.order.findMany({
      where: { farmerId: user.id, status: { notIn: ["DELIVERED", "CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } },
      include: { items: true, customer: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.product.findMany({ where: { farmerId: user.id, deletedAt: null }, orderBy: { createdAt: "desc" } }),
    db.order.groupBy({ by: ["status"], where: { farmerId: user.id }, _count: true }),
    db.order.aggregate({ where: { farmerId: user.id, status: "DELIVERED" }, _sum: { subtotal: true } }),
    db.preorderRecord.count({ where: { status: "ADVANCE_PAID", product: { farmerId: user.id } } }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <div className="container-x space-y-5 py-5 md:py-8">
      {tab === "orders" && <AutoRefresh seconds={15} />}
      <div>
        <h1 className="h-page">Namaste, {user.name.split(" ")[0]}</h1>
        <p className="text-sm text-muted">New orders appear here automatically.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="New orders" value={count("PLACED")} highlight={count("PLACED") > 0} />
        <Stat label="In progress" value={count("CONFIRMED") + count("HARVESTING") + count("PACKED") + count("OUT_FOR_DELIVERY")} />
        <Stat label="Delivered" value={count("DELIVERED")} />
        <Stat label="Earned (delivered)" value={rupees(earned._sum.subtotal ?? 0)} />
      </div>

      <nav aria-label="Farmer panel sections" className="inline-flex rounded-2xl border border-line bg-white p-1">
        <Tab href="/farmer?tab=orders" active={tab === "orders"}>Orders ({orders.length})</Tab>
        <Tab href="/farmer?tab=products" active={tab === "products"}>My products ({products.length})</Tab>
        <Tab href="/farmer?tab=preorders" active={tab === "preorders"}>Pre-orders ({booked})</Tab>
      </nav>

      {tab === "preorders" ? <PreorderBookings farmerId={user.id} /> : tab === "orders" ? (
        <div className="space-y-3">
          {orders.length === 0 && <EmptyState icon="box" title="No open orders right now" text="When a customer orders your produce it shows up here within seconds." />}
          {orders.map((o) => {
            const step = FARMER_NEXT[o.status as OrderStatus];
            return (
              <article key={o.id} className={`card space-y-3 p-4 ${o.status === "PLACED" ? "border-brand ring-1 ring-brand" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold">#{o.id.slice(-6).toUpperCase()} · {o.customer.name}</p>
                    <p className="text-xs text-muted">{o.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} · {PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}</p>
                    {o.slotLabel && <p className="text-xs font-bold text-brand-dark">Scheduled delivery: {o.slotLabel}</p>}
                  </div>
                  <span className="chip bg-brand-50 py-1 text-brand-dark">{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span>
                </div>
                <ul className="rounded-xl bg-page p-3 text-sm">
                  {o.items.map((i) => <li key={i.id} className="flex justify-between gap-2 py-0.5"><span>{i.name}</span><b className="tnum">× {i.qty}</b></li>)}
                </ul>
                <p className="tnum text-sm">Your amount: <b>{rupees(o.subtotal)}</b></p>

                {step || canCancel(o.status) ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    {step && (
                      <ActionForm action={advanceOrder} className="sm:w-auto">
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="from" value={o.status} />
                        <SubmitButton
                          className="btn-primary h-12 w-full sm:w-auto"
                          pendingText="Saving…"
                          confirm={step.next === "HARVESTING" ? "Once harvesting starts, the customer can NOT cancel this order. Start harvesting?" : undefined}
                        >
                          {step.label}
                        </SubmitButton>
                      </ActionForm>
                    )}
                    {canCancel(o.status) && (
                      <ActionForm action={rejectOrder}>
                        <input type="hidden" name="id" value={o.id} />
                        <SubmitButton className="btn-danger h-12 w-full sm:w-auto" pendingText="Rejecting…" confirm="Reject this order? The customer gets a full refund.">Reject</SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Icon name={o.status === "READY_FOR_DISPATCH" ? "clock" : "truck"} className="h-5 w-5" />
                    {o.status === "READY_FOR_DISPATCH" ? "Ready for dispatch – waiting for a delivery partner." : o.status === "ASSIGNED" ? "A delivery partner is coming to pick it up." : "With the delivery partner."}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <AddProductForm categories={categories} />
          {products.length === 0 && <EmptyState icon="leaf" title="No products yet" text="Add your first product above. Take a photo of today's harvest with your phone." />}
          {products.map((p) => <ProductEditor key={p.id} p={p} categories={categories} />)}
        </div>
      )}
    </div>
  );
}

function Tab({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-[44px] items-center rounded-xl px-4 text-sm font-bold ${active ? "bg-brand text-white" : "text-ink hover:bg-brand-50"}`}>
      {children}
    </Link>
  );
}
function Stat({ label, value, highlight }: { label: string; value: number | string; highlight?: boolean }) {
  return (
    <div className={`card p-4 ${highlight ? "border-turmeric bg-turmeric-50" : ""}`}>
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className="tnum text-2xl font-extrabold">{value}</p>
    </div>
  );
}
