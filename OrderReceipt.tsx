import { SITE, hasValue } from "@/lib/site";
import { PAYMENT_LABEL, rupees } from "@/lib/rules";
import { deliveryInfo, lineValue, orderAddress, orderBillLines, orderNumber, orderWhen, paymentStatusText, type OrderMoney } from "@/lib/orderDisplay";

// ORDER RECEIPT – everything about one checkout (one or more farm orders) on one printable card.
// It is a receipt, NOT a tax invoice: a GST invoice needs the client's legal name, GSTIN and tax rules first.

export interface ReceiptOrder extends OrderMoney {
  id: string;
  groupId: string;
  createdAt: Date;
  customerName: string;
  address: string;
  addressJson: string;
  phone: string;
  instructions: string;
  deliveryType: string;
  slotLabel: string | null;
  deliveryEstimate: string | null;
  items: { id: string; name: string; unit: string; price: number; qty: number }[];
  farmer: { farmName: string | null; name: string };
}

export default function OrderReceipt({ orders, customer }: { orders: ReceiptOrder[]; customer: { name: string; phone: string } }) {
  const first = orders[0];
  const addr = orderAddress(first);
  const total = orders.reduce((s, o) => s + o.total, 0);
  const due = orders.reduce((s, o) => s + (o.status === "CANCELLED" ? 0 : o.balanceDue), 0);
  const delivery = deliveryInfo(first);
  // Payment status for the whole checkout (the open orders decide; refunds are added up).
  const open = orders.find((o) => !["CANCELLED", "REFUND_PROCESSING", "REFUNDED"].includes(o.status)) ?? first;
  const pay = paymentStatusText({
    ...open,
    amountPaid: orders.reduce((s, o) => s + o.amountPaid, 0),
    amountRefunded: orders.reduce((s, o) => s + o.amountRefunded, 0),
    balanceDue: due,
  });

  return (
    <section className="print-area card space-y-4 p-4 sm:p-5" aria-labelledby="receipt-title">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-dashed border-line pb-3">
        <div>
          <h2 id="receipt-title" className="h-section">Order receipt</h2>
          <p className="text-xs text-muted">{hasValue(SITE.legal.businessName) ? SITE.legal.businessName : SITE.name} · not a tax invoice</p>
        </div>
        <div className="text-right text-xs">
          <p className="text-muted">Order ID</p>
          <p className="font-mono text-sm font-bold">{first.groupId}</p>
          <p className="mt-1 text-muted">{orderWhen(first.createdAt)}</p>
        </div>
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-muted">Customer</p>
          <p className="font-semibold">{customer.name}</p>
          <p className="tnum text-muted">{customer.phone}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-muted">Delivery address</p>
          {addr.name && <p className="font-semibold">{addr.name} <span className="tnum font-normal text-muted">· {addr.phone}</span></p>}
          <p>{addr.line}</p>
          {addr.instructions && <p className="text-xs text-muted">Instructions: {addr.instructions}</p>}
        </div>
      </div>

      {orders.map((o) => (
        <div key={o.id} className="rounded-xl bg-page p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">#{orderNumber(o.id)} · from {o.farmer.farmName ?? o.farmer.name}</p>
          <table className="tnum mt-1.5 w-full text-sm">
            <thead className="sr-only"><tr><th>Item, price and quantity</th><th>Amount</th></tr></thead>
            <tbody className="divide-y divide-line">
              {o.items.map((i) => (
                <tr key={i.id}>
                  <td className="py-1.5 pr-2">{i.name}{i.unit && <span className="text-muted"> · {i.unit}</span>}<span className="block text-xs text-muted">{rupees(i.price)} × {i.qty}</span></td>
                  <td className="py-1.5 text-right align-top font-semibold">{rupees(i.price * i.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="tnum mt-2 space-y-1 border-t border-dashed border-line pt-2 text-sm">
            {orderBillLines(o).map((l, i) => (
              <div key={i} className={`flex justify-between gap-3 ${l.amount < 0 ? "font-semibold text-brand-dark" : ""}`}><span>{l.label}</span><span>{lineValue(l)}</span></div>
            ))}
            {orders.length > 1 && <div className="flex justify-between gap-3 font-bold"><span>This order</span><span>{rupees(o.total)}</span></div>}
          </div>
        </div>
      ))}

      <div className="tnum space-y-1.5 text-sm">
        <div className="flex justify-between text-base font-extrabold"><span>Order total</span><span>{rupees(total)}</span></div>
        {due > 0 && <div className="flex justify-between font-semibold"><span>Cash to pay at delivery</span><span>{rupees(due)}</span></div>}
      </div>

      <div className="grid gap-3 rounded-xl bg-page p-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-muted">Payment method</p>
          <p className="font-semibold">{PAYMENT_LABEL[first.paymentMethod] ?? first.paymentMethod}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-muted">Payment status</p>
          <p className={`font-semibold ${pay.tone === "ok" ? "text-brand-dark" : pay.tone === "bad" ? "text-danger" : "text-turmeric-ink"}`}>{pay.label}</p>
          {pay.detail && <p className="text-xs text-muted">{pay.detail}</p>}
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs font-semibold text-muted">Delivery</p>
          <p>{delivery ?? "Standard delivery – we'll update you as your order is harvested and packed. No fixed time has been promised."}</p>
        </div>
      </div>
    </section>
  );
}
