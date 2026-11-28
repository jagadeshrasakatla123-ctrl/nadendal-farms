import type { Metadata } from "next";
import Link from "next/link";
import {
  COD_TEXT, FREE_DELIVERY_TEXT,
  MAX_WALLET_TOPUP, MIN_WALLET_TOPUP, PREORDER_ADVANCE_PERCENT,
} from "@/lib/rules";
import { LOW_STOCK_AT } from "@/lib/productRules";
import { getCatalog } from "@/lib/catalog";
import { InfoPage, Faq } from "@/components/InfoPage";

export const metadata: Metadata = { title: "FAQ" };

// FAQ – every answer is built from the real rules in src/lib/rules.ts, so the numbers can never drift.
export default async function FaqPage() {
  const { categories } = await getCatalog();
  const CATEGORIES = categories.filter((c) => c.status === "ACTIVE");
  const COMING_SOON_CATEGORIES = categories.filter((c) => c.status === "COMING_SOON");
  const groups: { title: string; items: { id?: string; q: string; a: React.ReactNode }[] }[] = [
    {
      title: "Ordering",
      items: [
        { q: "What can I buy?", a: <>We sell {CATEGORIES.map((c) => c.name).join(", ")}.{COMING_SOON_CATEGORIES.length > 0 && <> {COMING_SOON_CATEGORIES.map((c) => c.name).join(" and ")} {COMING_SOON_CATEGORIES.length === 1 ? "is" : "are"} coming soon and can&apos;t be ordered yet.</>}</> },
        { q: "Do I need an account to order?", a: <>You can browse and fill your cart without one. To check out, <Link href="/register">create an account</Link> with your mobile number, or <Link href="/login">log in</Link>.</> },
        { q: "Why did my order split into several orders?", a: "Each farm harvests and packs its own produce. If your cart has items from more than one farm, you get one order per farm, and you may get more than one delivery. You pay the delivery fee only once." },
        { q: "Are the prices final?", a: "Prices and stock are checked again on our server when you place the order. If something changed while you were shopping, checkout tells you before anything is charged." },
        { q: "What do “Low stock”, “Coming soon” and “Temporarily unavailable” mean?", a: `Low stock means only ${LOW_STOCK_AT} or fewer are left. Coming soon and Temporarily unavailable products are shown so you know about them, but they can't be added to the cart until the farmer makes them available.` },
        { q: "How do I pick a different pack size?", a: "If a product comes in more than one size (for example 500 g and 1 kg), choose the size on the product page or in Quick view. Each size has its own price and stock." },
      ],
    },
    {
      title: "Delivery",
      items: [
        { q: "How much is delivery?", a: FREE_DELIVERY_TEXT.rule },
        { q: "Do you deliver to my area?", a: "We are still confirming the list of PIN codes we deliver to. You can set your PIN with “Deliver to” at the top of the page, and enter your full address at checkout." },
        { q: "Can I track my order?", a: <>Yes. <Link href="/orders">My orders</Link> shows each step live: accepted by the farmer, harvesting, packed, with the delivery partner, delivered.</> },
      ],
    },
    {
      title: "Payments",
      items: [
        { q: "How can I pay?", a: `Cash on delivery (${COD_TEXT.tagline.toLowerCase()}) or from your Nadendla wallet. Online payment by UPI, card or net-banking (through Razorpay) will be added once it is switched on.` },
        { id: "cod", q: "How does cash on delivery work?", a: COD_TEXT.how },
        { q: "Do you have coupons?", a: "Not yet. The coupon box at checkout will start working once offers are announced." },
      ],
    },
    {
      title: "Wallet",
      items: [
        { q: "How do I add money?", a: <>From the <Link href="/wallet">Wallet</Link> page: from ₹{MIN_WALLET_TOPUP} up to ₹{MAX_WALLET_TOPUP.toLocaleString("en-IN")} at a time.</> },
        { q: "What can I use the wallet for?", a: "To pay for an order, or to pay the cash-on-delivery advance. Refunds for cancelled orders arrive in the wallet instantly." },
      ],
    },
    {
      title: "Cancellation & refunds",
      items: [
        { q: "Can I cancel my order?", a: <>Yes, while the order is placed or accepted by the farmer. Once the farmer starts harvesting, or the delivery partner has picked it up, it can no longer be cancelled. See the <Link href="/refund-policy">cancellation &amp; refund policy</Link>.</> },
        { q: "Where does my refund go?", a: "Whatever you paid for a cancelled order goes back to your Nadendla wallet instantly." },
      ],
    },
    {
      title: "Freshness & traceability",
      items: [
        { q: "How fresh is the produce?", a: "Fresh produce (vegetables, leafy greens, fruits, flowers and eggs) shows how many days ago it was harvested, as saved by the farmer." },
        { q: "What is the QR code for?", a: <>Each batch will carry a QR code showing the date and time of harvest and the place of origin. QR codes are coming soon; you can already try the <Link href="/trace">scanner</Link>.</> },
        { q: "Can I pre-order?", a: <>Yes – on products open for pre-order you book before the harvest with a {PREORDER_ADVANCE_PERCENT}% advance (wallet or online) and pay the rest in cash on delivery. Cancel any time before the harvest is ready, or if the harvest fails, and the full advance goes back to your wallet. <Link href="/pre-order">How pre-orders work</Link>.</> },
      ],
    },
  ];

  return (
    <InfoPage title="Frequently asked questions" intro="Quick answers about ordering, delivery, payments and refunds.">
      {groups.map((g) => (
        <section key={g.title} className="space-y-2">
          <h2 className="h-section">{g.title}</h2>
          {g.items.map((it) => <Faq key={it.q} id={it.id} q={it.q}><span className="prose-nf block text-sm text-muted">{it.a}</span></Faq>)}
        </section>
      ))}
      <p className="text-sm text-muted">Still need help? <Link href="/contact" className="font-bold text-brand underline">Contact us</Link>.</p>
    </InfoPage>
  );
}
