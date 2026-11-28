import Link from "next/link";
import { db } from "@/lib/db";
import { allBookings, cancelBooking, convertBooking } from "@/lib/actions/preorder";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, Icon } from "@/components/kit";
import { rupees } from "@/lib/rules";
import { unitsLeft } from "@/lib/preorderRules";

// PRE-ORDER BOOKINGS – for the farmer (their own products) and the admin team ("orders" permission).
//   Harvest ready  → each booking becomes a normal order (advance paid, the rest due on delivery).
//   Harvest failed → the booking is cancelled and the FULL advance goes back to the customer's wallet.
// Products are opened for pre-order in their Edit form (Pre-order part).

const day = (d: Date | null) => (d ? d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "not set");
const small = "h-9 min-h-0 px-3 text-xs";

export default async function PreorderBookings({ farmerId }: { farmerId?: string }) {
  const products = await db.product.findMany({
    where: { deletedAt: null, ...(farmerId ? { farmerId } : {}), OR: [{ preorderEnabled: true }, { preorders: { some: { status: "ADVANCE_PAID" } } }] },
    orderBy: [{ preorderAvailableFrom: "asc" }, { name: "asc" }],
    include: {
      farmer: { select: { farmName: true, name: true } },
      preorders: { where: { status: { in: ["ADVANCE_PAID", "ADVANCE_PENDING", "CONVERTED", "CANCELLED"] } }, orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } },
    },
  });
  if (products.length === 0) {
    return <EmptyState icon="calendar" title="No pre-orders yet" text="Open a product for pre-order in its Edit form (Pre-order part). Bookings appear here." />;
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">When the harvest is in, press <b>Harvest ready</b>: each booking becomes a normal order (20% already paid, the rest on delivery). If the harvest fails, press <b>Harvest failed</b>: the booking is cancelled and the full advance goes back to the customer&apos;s wallet.</p>
      {products.map((p) => {
        const paid = p.preorders.filter((r) => r.status === "ADVANCE_PAID");
        const held = paid.reduce((s, r) => s + r.qty, 0) + p.preorders.filter((r) => r.status === "ADVANCE_PENDING" && r.createdAt > new Date(Date.now() - 3_600_000)).reduce((s, r) => s + r.qty, 0);
        const left = unitsLeft(p.preorderLimit, held);
        const done = p.preorders.filter((r) => r.status === "CONVERTED");
        const cancelled = p.preorders.filter((r) => r.status === "CANCELLED");
        return (
          <section key={p.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-extrabold">{p.name} <span className="font-normal text-muted">· {p.unit} · {rupees(p.price)}</span></p>
                <p className="text-xs text-muted">{!farmerId && `${p.farmer.farmName ?? p.farmer.name} · `}Expected {day(p.preorderAvailableFrom)} · {p.preorderEnabled ? "open for booking" : "booking closed"}{left !== null && ` · ${left} of ${p.preorderLimit} left`}</p>
              </div>
              <span className="tnum chip bg-turmeric-50 text-turmeric-ink">{paid.reduce((s, r) => s + r.qty, 0)} booked · {paid.length} customer{paid.length === 1 ? "" : "s"}</span>
            </div>
            {paid.length === 0 ? <p className="text-sm text-muted">No paid bookings waiting.</p> : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-page text-xs text-muted"><tr><th className="p-2">Customer</th><th className="p-2">Qty</th><th className="p-2">PIN</th><th className="p-2">Advance paid</th><th className="p-2">On delivery</th><th className="p-2">Booked</th><th className="p-2">Actions</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {paid.map((r) => (
                        <tr key={r.id} className="align-top">
                          <td className="p-2 font-bold">{r.customerName || r.user.name}</td>
                          <td className="tnum p-2">{r.qty}</td>
                          <td className="p-2">{r.pin}</td>
                          <td className="tnum p-2">{rupees(r.advanceAmount)} <span className="text-xs text-muted">({r.payWith === "ONLINE" ? "online" : "wallet"})</span></td>
                          <td className="tnum p-2">{rupees(r.remainingAmount)}</td>
                          <td className="p-2 text-xs">{day(r.createdAt)}</td>
                          <td className="p-2">
                            <div className="flex flex-wrap gap-1">
                              <ActionForm action={convertBooking} okText="Order created">
                                <input type="hidden" name="id" value={r.id} />
                                <SubmitButton className={`btn-primary ${small}`} pendingText="…">Harvest ready</SubmitButton>
                              </ActionForm>
                              <ActionForm action={cancelBooking} okText="Cancelled, advance refunded">
                                <input type="hidden" name="id" value={r.id} />
                                <input type="hidden" name="reason" value="Harvest not available" />
                                <SubmitButton className={`btn-outline ${small} text-danger`} pendingText="…" confirm={`Harvest failed for this booking? ${rupees(r.advanceAmount)} goes back to the customer's wallet.`}>Harvest failed</SubmitButton>
                              </ActionForm>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {paid.length > 1 && (
                  <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                    <ActionForm action={allBookings} okText="Orders created">
                      <input type="hidden" name="productId" value={p.id} />
                      <input type="hidden" name="action" value="convert" />
                      <SubmitButton className={`btn-primary ${small}`} pendingText="Creating orders…" confirm={`Create orders for all ${paid.length} bookings of ${p.name}?`}>Harvest ready for all ({paid.length})</SubmitButton>
                    </ActionForm>
                    <ActionForm action={allBookings} okText="All cancelled and refunded">
                      <input type="hidden" name="productId" value={p.id} />
                      <input type="hidden" name="action" value="cancel" />
                      <input type="hidden" name="reason" value="Harvest not available" />
                      <SubmitButton className={`btn-outline ${small} text-danger`} pendingText="Refunding…" confirm={`Harvest failed for ALL ${paid.length} bookings of ${p.name}? Every advance goes back to the customers' wallets.`}>Harvest failed for all</SubmitButton>
                    </ActionForm>
                  </div>
                )}
              </>
            )}
            {(done.length > 0 || cancelled.length > 0) && (
              <p className="flex flex-wrap gap-3 text-xs text-muted">
                {done.length > 0 && <span><Icon name="check" className="inline h-3.5 w-3.5" /> {done.length} became orders{done.slice(-3).map((r) => r.orderId && <Link key={r.id} href={`/orders/${r.orderId}`} className="ml-1 font-mono font-bold text-brand hover:underline">#{r.orderId.slice(-6).toUpperCase()}</Link>)}</span>}
                {cancelled.length > 0 && <span>{cancelled.length} cancelled (advance refunded)</span>}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
