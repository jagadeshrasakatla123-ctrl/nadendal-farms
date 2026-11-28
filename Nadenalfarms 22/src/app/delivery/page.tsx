import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { rupees } from "@/lib/rules";
import { acceptDelivery, markDelivered, pickUpOrder, releaseDelivery } from "@/lib/actions/delivery";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, Icon } from "@/components/kit";
import AutoRefresh from "@/components/AutoRefresh";

export const metadata: Metadata = { title: "Delivery panel" };

// The last part of the address ("Guntur - 522001"). Before pickup we show only this, so the
// full home address is seen only by the delivery partner who actually takes the order.
const area = (address: string) => address.split(",").pop()?.trim() || address;
const mapsLink = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

// DELIVERY PANEL – my deliveries first, then orders I accepted (to pick up), then orders ready for dispatch.
// Flow: Ready for dispatch → Accept (Assigned) → Picked up (Out for delivery) → Delivered.
export default async function DeliveryPanel() {
  const user = await requireUser(["DELIVERY"], "/delivery");
  if (!user.approved) {
    return (
      <div className="container-x max-w-xl py-10">
        <EmptyState icon="clock" title="Your delivery account is waiting for approval" text="Our team will approve it soon. You'll see orders here once approved." action={{ label: "Back to the shop", href: "/" }} />
      </div>
    );
  }

  const include = { items: true, farmer: { select: { farmName: true, name: true, location: true, phone: true } }, customer: { select: { name: true } } } as const;
  const [available, accepted, mine, deliveredToday] = await Promise.all([
    db.order.findMany({ where: { status: "READY_FOR_DISPATCH", deliveryBoyId: null }, include, orderBy: { updatedAt: "asc" } }),
    db.order.findMany({ where: { status: "ASSIGNED", deliveryBoyId: user.id }, include, orderBy: { updatedAt: "asc" } }),
    db.order.findMany({ where: { status: "OUT_FOR_DELIVERY", deliveryBoyId: user.id }, include, orderBy: { updatedAt: "asc" } }),
    db.order.count({ where: { deliveryBoyId: user.id, status: "DELIVERED", deliveredAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
  ]);
  const cashToCollect = mine.reduce((s, o) => s + o.balanceDue, 0);

  return (
    <div className="container-x space-y-6 py-5 md:py-8">
      <AutoRefresh seconds={15} />
      <div>
        <h1 className="h-page">Delivery panel</h1>
        <p className="text-sm text-muted">Updates by itself every 15 seconds.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="With me" value={mine.length} />
        <Stat label="Cash to collect" value={rupees(cashToCollect)} highlight={cashToCollect > 0} />
        <Stat label="Delivered today" value={deliveredToday} />
      </div>

      <section className="space-y-3">
        <h2 className="h-section">My deliveries ({mine.length})</h2>
        {mine.length === 0 && <EmptyState icon="truck" title="Nothing to deliver right now" text="Accept an order below, then pick it up from the farmer." />}
        {mine.map((o) => (
          <article key={o.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-extrabold">#{o.id.slice(-6).toUpperCase()} → {o.customer.name}</p>
              <span className="text-xs text-muted">From {o.farmer.farmName ?? o.farmer.name}</span>
            </div>
            <p className="flex items-start gap-2 text-sm"><Icon name="pin" className="mt-0.5 h-5 w-5 shrink-0 text-brand" /> {o.address}</p>
            {o.instructions && <p className="rounded-xl bg-cream p-2.5 text-sm"><b>Instructions:</b> {o.instructions}</p>}
            {o.slotLabel && <p className="text-sm font-semibold text-brand-dark">Scheduled: {o.slotLabel}</p>}
            <div className="flex flex-wrap gap-2">
              <a href={`tel:${o.phone}`} className="btn-outline h-11 min-h-0 px-4 text-sm"><Icon name="phone" className="h-4 w-4" /> Call {o.phone}</a>
              <a href={mapsLink(o.address)} target="_blank" rel="noopener noreferrer" className="btn-outline h-11 min-h-0 px-4 text-sm"><Icon name="map" className="h-4 w-4" /> Open in Maps</a>
            </div>
            <ul className="rounded-xl bg-page p-3 text-sm">{o.items.map((i) => <li key={i.id} className="flex justify-between"><span>{i.name}</span><b className="tnum">× {i.qty}</b></li>)}</ul>
            {o.balanceDue > 0 ? (
              <p className="tnum rounded-xl bg-turmeric-50 p-3 text-lg font-extrabold text-turmeric-ink">Collect cash: {rupees(o.balanceDue)}</p>
            ) : (
              <p className="flex items-center gap-2 text-sm font-bold text-brand-dark"><Icon name="check" className="h-5 w-5" /> Already paid – collect nothing</p>
            )}
            <ActionForm action={markDelivered}>
              <input type="hidden" name="id" value={o.id} />
              <SubmitButton className="btn-primary h-12 w-full" pendingText="Saving…" confirm={o.balanceDue > 0 ? `Did you collect ${rupees(o.balanceDue)} in cash?` : "Mark this order as delivered?"}>
                Mark delivered{o.balanceDue > 0 ? " & cash collected" : ""}
              </SubmitButton>
            </ActionForm>
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="h-section">Accepted – pick up from the farmer ({accepted.length})</h2>
        {accepted.length === 0 && <p className="text-sm text-muted">Orders you accept appear here until you pick them up.</p>}
        {accepted.map((o) => (
          <article key={o.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-sm">
              <p className="font-extrabold">#{o.id.slice(-6).toUpperCase()} · pick up from {o.farmer.farmName ?? o.farmer.name}</p>
              {o.farmer.location && <p className="text-muted">{o.farmer.location}</p>}
              <a href={`tel:${o.farmer.phone}`} className="font-semibold text-brand underline-offset-2 hover:underline">Call farmer · {o.farmer.phone}</a>
              <p className="text-muted">Deliver to: <b className="text-ink">{o.address}</b>{o.slotLabel && <> · {o.slotLabel}</>}</p>
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              <ActionForm action={pickUpOrder}>
                <input type="hidden" name="id" value={o.id} />
                <SubmitButton className="btn-primary h-12 w-full sm:w-auto" pendingText="Saving…" confirm="Confirm you have collected this order from the farmer?">
                  Picked up from farmer
                </SubmitButton>
              </ActionForm>
              <ActionForm action={releaseDelivery}>
                <input type="hidden" name="id" value={o.id} />
                <SubmitButton className="btn-ghost h-10 min-h-0 text-xs" pendingText="Saving…" confirm="Give this order back so another partner can take it?">Give back</SubmitButton>
              </ActionForm>
            </div>
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="h-section">Ready for dispatch ({available.length})</h2>
        {available.length === 0 && <EmptyState icon="box" title="No orders waiting" text="Orders the farmer marks “Ready for dispatch” show up here." />}
        {available.map((o) => (
          <article key={o.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-sm">
              <p className="font-extrabold">Pick up from {o.farmer.farmName ?? o.farmer.name}</p>
              {o.farmer.location && <p className="text-muted">{o.farmer.location}</p>}
              <a href={`tel:${o.farmer.phone}`} className="font-semibold text-brand underline-offset-2 hover:underline">Call farmer · {o.farmer.phone}</a>
              <p className="text-muted">Deliver to: <b className="text-ink">{area(o.address)}</b> · {o.items.length} {o.items.length === 1 ? "item" : "items"}{o.balanceDue > 0 && <> · COD <span className="tnum">{rupees(o.balanceDue)}</span></>}</p>
            </div>
            <ActionForm action={acceptDelivery}>
              <input type="hidden" name="id" value={o.id} />
              <SubmitButton className="btn-primary h-12 w-full sm:w-auto" pendingText="Saving…">
                Accept this delivery
              </SubmitButton>
            </ActionForm>
          </article>
        ))}
      </section>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number | string; highlight?: boolean }) {
  return (
    <div className={`card p-3 sm:p-4 ${highlight ? "border-turmeric bg-turmeric-50" : ""}`}>
      <p className="text-[11px] font-semibold text-muted sm:text-xs">{label}</p>
      <p className="tnum text-xl font-extrabold sm:text-2xl">{value}</p>
    </div>
  );
}
