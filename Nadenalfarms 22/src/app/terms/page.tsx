import type { Metadata } from "next";
import Link from "next/link";
import { COD_TEXT, FREE_DELIVERY_TEXT, MAX_WALLET_TOPUP, MIN_WALLET_TOPUP } from "@/lib/rules";
import { SITE, hasValue } from "@/lib/site";
import { InfoPage, ToBeProvided } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Terms & conditions" };

// TERMS & CONDITIONS (DRAFT) – the service rules as the website enforces them today.
// Legal terms (entity, liability, governing law) must come from the client and a legal adviser.
export default function TermsPage() {
  const L = SITE.legal;
  return (
    <InfoPage title="Terms & conditions" draft intro={hasValue(L.lastUpdated) ? `Last updated ${L.lastUpdated}` : undefined}>
      <div className="card prose-nf p-5 sm:p-6">
        <h2>1. Who we are</h2>
        <p>
          This website is run by {hasValue(L.businessName) ? <b>{L.businessName}</b> : <ToBeProvided what="registered business name" />}
          {hasValue(L.gstin) ? <> (GSTIN {L.gstin})</> : null}. It connects customers with farmers who sell their own produce.
        </p>

        <h2>2. Your account</h2>
        <ul>
          <li>You need an account, with your own mobile number, to place orders.</li>
          <li>Keep your password private. You are responsible for orders placed from your account.</li>
          <li>Farmer and delivery-partner accounts start working only after our team approves them.</li>
        </ul>

        <h2>3. Products and prices</h2>
        <ul>
          <li>Each product is listed by the farmer who grows it. Photos may be illustrative.</li>
          <li>Prices and stock are checked again when you place an order. The price confirmed at checkout is the price you pay.</li>
          <li>If your cart has items from several farms, it becomes one order per farm.</li>
        </ul>

        <h2>4. Delivery</h2>
        <ul>
          <li>Delivery: {FREE_DELIVERY_TEXT.rule} The delivery fee applies once per checkout. A delivery area may have its own fee or amount, shown at checkout.</li>
          <li>Delivery areas and times: <ToBeProvided what="delivery areas and delivery times" /></li>
        </ul>

        <h2>5. Payment</h2>
        <ul>
          <li>You can pay online (through Razorpay), from your Nadendla wallet, or by cash on delivery.</li>
          <li>Cash on delivery: {COD_TEXT.how}</li>
          <li>Wallet top-ups are from ₹{MIN_WALLET_TOPUP} to ₹{MAX_WALLET_TOPUP.toLocaleString("en-IN")} at a time. Wallet money can be used only on this website.</li>
        </ul>

        <h2>6. Cancellations and refunds</h2>
        <p>See the <Link href="/refund-policy">cancellation &amp; refund policy</Link>.</p>

        <h2>7. Features not yet available</h2>
        <p>Anything marked “coming soon” on the website is not offered until it is switched on.</p>

        <h2>8. Liability, disputes and governing law</h2>
        <p><ToBeProvided what="liability terms" /></p>
        <p>Jurisdiction: {hasValue(L.jurisdiction) ? L.jurisdiction : <ToBeProvided what="courts / jurisdiction" />}</p>

        <h2>9. Contact</h2>
        <p>Questions about these terms? <Link href="/contact">Contact us</Link>.</p>
      </div>
    </InfoPage>
  );
}
