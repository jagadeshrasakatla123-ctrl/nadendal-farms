import type { Metadata } from "next";
import Link from "next/link";
import { COD_ADVANCE_PERCENT, PREORDER_ADVANCE_PERCENT, STATUS_LABEL } from "@/lib/rules";
import { SITE, hasValue } from "@/lib/site";
import { InfoPage, ToBeProvided } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Cancellation & refund policy" };

// CANCELLATION & REFUND POLICY – sections 1–4 describe the rules the website enforces today
// (src/lib/rules.ts, src/lib/orders.ts). Anything the client has not decided is marked "to be provided".
export default function RefundPolicyPage() {
  return (
    <InfoPage title="Cancellation & refund policy" draft intro={hasValue(SITE.legal.lastUpdated) ? `Last updated ${SITE.legal.lastUpdated}` : undefined}>
      <div className="card prose-nf p-5 sm:p-6">
        <h2>1. When you can cancel</h2>
        <ul>
          <li>You can cancel an order yourself from <Link href="/orders">My orders</Link> while it is <b>“{STATUS_LABEL.PLACED}”</b> or <b>“{STATUS_LABEL.CONFIRMED}”</b>.</li>
          <li>Once the farmer starts harvesting (<b>“{STATUS_LABEL.HARVESTING}”</b>), the order can no longer be cancelled, because the produce is being picked for you.</li>
          <li>Once the order is packed or with the delivery partner, it can no longer be cancelled.</li>
        </ul>

        <h2>2. Cancellations by the farmer or by us</h2>
        <p>A farmer may reject an order before harvesting (for example, if the produce is not available). Nadendla Farms may cancel an order until the delivery partner picks it up. In both cases you get a full refund as described below.</p>

        <h2>3. Refunds</h2>
        <ul>
          <li>Everything you paid for a cancelled order is returned to your <Link href="/wallet">Nadendla wallet</Link> instantly. This includes online payments, wallet payments{COD_ADVANCE_PERCENT > 0 && <> and the {COD_ADVANCE_PERCENT}% cash-on-delivery advance</>}. For cash on delivery, nothing is collected for a cancelled order.</li>
          <li>If an online payment succeeds but the order cannot be placed (for example, an item sold out at that moment), the amount is added to your wallet.</li>
          <li>Every refund is listed in your wallet history.</li>
          <li>Refunds back to your bank account, card or UPI: <ToBeProvided what="policy" /></li>
        </ul>

        <h2>4. Damaged, missing or poor-quality items</h2>
        <p><ToBeProvided what="process, time limit and proof needed for reporting a problem with a delivered order" /></p>

        <h2>5. Pre-orders</h2>
        <ul>
          <li>You pay a {PREORDER_ADVANCE_PERCENT}% advance to book; the rest is paid in cash on delivery.</li>
          <li>You can cancel a pre-order any time before the harvest is ready. The <b>full advance</b> goes back to your Nadendla wallet straight away.</li>
          <li>If the harvest fails, the booking is cancelled and the <b>full advance</b> is refunded to your wallet.</li>
          <li>Once the harvest is ready the booking becomes a normal order, and the order cancellation rules above apply (any refund of the advance goes to your wallet).</li>
          <li>If you paid online and the booking could not go ahead (for example, the harvest was fully booked while you were paying), the full amount is added to your wallet.</li>
        </ul>

        <h2>6. Contact</h2>
        <p>For any question about a cancellation or refund, <Link href="/contact">contact us</Link> with your order number.</p>
      </div>
    </InfoPage>
  );
}
