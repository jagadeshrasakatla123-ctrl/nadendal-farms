import type { Metadata } from "next";
import Link from "next/link";
import { SITE, hasValue } from "@/lib/site";
import { InfoPage, ToBeProvided } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Privacy policy" };

// PRIVACY POLICY (DRAFT) – lists exactly what this website stores and who can see it, as built today.
// Legal details (company, grievance officer, retention periods) must come from the client.
export default function PrivacyPolicyPage() {
  const L = SITE.legal;
  return (
    <InfoPage title="Privacy policy" draft intro={hasValue(L.lastUpdated) ? `Last updated ${L.lastUpdated}` : undefined}>
      <div className="card prose-nf p-5 sm:p-6">
        <p>This policy explains what information {hasValue(L.businessName) ? L.businessName : SITE.name} collects when you use this website, and how it is used.</p>

        <h2>1. What we collect</h2>
        <ul>
          <li><b>Account details:</b> your name, mobile number and, if you add it, your email. Your password is never stored as text – only a scrambled (hashed) version.</li>
          <li><b>Delivery details:</b> the addresses and phone numbers you save or enter at checkout.</li>
          <li><b>Orders and wallet:</b> what you ordered, amounts paid, refunds and wallet transactions.</li>
          <li><b>Messages and feedback:</b> what you send us through the contact form or “My support requests”, and the star rating you give a delivered order.</li>
          <li><b>Farmers:</b> farm name, location, product details and the product photos they upload.</li>
        </ul>

        <h2>2. Payments</h2>
        <p>Online payments are handled by Razorpay. You enter your card, UPI or bank details in Razorpay&apos;s own payment window; we do not receive or store them. We keep only the payment reference and the amount.</p>

        <h2>3. Cookies and storage on your device</h2>
        <ul>
          <li>One login cookie keeps you signed in (for up to 30 days, or until you log out). Our server stores only a fingerprint of it.</li>
          <li>Your browser keeps your cart, wishlist, chosen delivery PIN code and last-used address, so they survive a page refresh. These stay on your device.</li>
          <li>This website does not add advertising or tracking cookies. Razorpay&apos;s payment window may use its own cookies while you pay.</li>
        </ul>

        <h2>4. Camera</h2>
        <p>The QR scanner uses your camera only after you press “Start camera”. The picture is read on your phone and is never uploaded.</p>

        <h2>5. Who can see your information</h2>
        <ul>
          <li><b>Farmers</b> see your name and the items you ordered from them.</li>
          <li><b>Delivery partners</b> see your name, delivery address and phone number for the orders they deliver.</li>
          <li><b>Nadendla Farms staff</b> (admin) can see orders, accounts and messages to run the service.</li>
          <li>Sharing with anyone else: <ToBeProvided what="statement" /></li>
        </ul>

        <h2>6. How long we keep it</h2>
        <p><ToBeProvided what="retention periods" /></p>

        <h2>7. Your choices</h2>
        <ul>
          <li>You can edit your name, email, password and saved addresses in <Link href="/account">My profile</Link>.</li>
          <li><b>Delete your account:</b> customers can do this themselves in <Link href="/account">My profile</Link> → “Delete my account” (or ask us through <Link href="/account/support">My support requests</Link>). Your name, phone number, email, addresses and messages are removed. Past orders and payments are kept for our sales and tax records, without your name, phone number or address. It can be done once no order or refund is still in progress and your wallet is empty.</li>
          <li>To ask for a copy of your data: <ToBeProvided what="process" /></li>
        </ul>

        <h2>8. Contact and grievance officer</h2>
        <p>{hasValue(L.grievanceOfficer) ? L.grievanceOfficer : <ToBeProvided what="grievance officer name and contact" />}</p>
        <p>You can also reach us through the <Link href="/contact">contact page</Link>.</p>
      </div>
    </InfoPage>
  );
}
