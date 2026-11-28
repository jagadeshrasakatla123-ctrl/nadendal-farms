"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCatalog } from "@/context/CatalogContext";
import { myPreorderAddresses, previewPreorder, startPreorder, type PreorderQuoteView } from "@/lib/actions/preorder";
import { confirmPayment } from "@/lib/actions/shop";
import { usePayment } from "@/components/usePayment";
import { Message, Spinner, inputCls } from "@/components/ui";
import { MAX_PREORDER_QTY } from "@/lib/preorderRules";
import { PREORDER_ADVANCE_PERCENT, rupees } from "@/lib/rules";

// BOOK A PRE-ORDER (product page). Choose how many and where, see the money, pay the 20% advance (wallet or online).
// Every number shown comes from the server (previewPreorder) and is checked again when booking.
export default function PreorderBookForm({ productId, slug }: { productId: string; slug: string }) {
  const { user } = useCatalog();
  const router = useRouter();
  const { pay, modal } = usePayment();
  const [qty, setQty] = useState(1);
  const [addresses, setAddresses] = useState<{ id: string; label: string; line: string; isDefault: boolean }[] | null>(null);
  const [addressId, setAddressId] = useState("");
  const [payWith, setPayWith] = useState<"WALLET" | "ONLINE">("WALLET");
  const [quote, setQuote] = useState<PreorderQuoteView | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ ok: boolean; text: string } | null>(null);
  const customer = user?.role === "CUSTOMER";

  useEffect(() => {
    if (!customer) return;
    myPreorderAddresses().then((a) => { setAddresses(a); setAddressId(a.find((x) => x.isDefault)?.id ?? a[0]?.id ?? ""); }).catch(() => setAddresses([]));
  }, [customer]);

  useEffect(() => {
    if (!customer || !addressId) return;
    let live = true;
    previewPreorder({ productId, qty, addressId }).then((r) => {
      if (!live) return;
      if (r.ok) { setQuote(r.quote); setProblem(null); if (r.quote.walletBalance < r.quote.advance && r.quote.online.available) setPayWith("ONLINE"); }
      else { setQuote(null); setProblem(r.error); }
    });
    return () => { live = false; };
  }, [customer, productId, qty, addressId]);

  if (!user) return <Link href={`/login?next=/product/${slug}`} className="btn-primary h-12 w-full sm:w-auto">Log in to pre-order</Link>;
  if (!customer) return <p className="text-xs text-muted">Pre-orders are booked with a customer account.</p>;
  if (addresses === null) return <div className="skeleton h-24 rounded-2xl" />;
  if (addresses.length === 0) return <p className="text-sm">Add a delivery address first: <Link href="/account/addresses" className="font-bold text-brand underline">Saved addresses</Link></p>;

  const walletOk = !!quote && quote.walletBalance >= quote.advance;
  const onlineOk = !!quote?.online.available;
  const canBook = !!quote && !problem && (payWith === "WALLET" ? walletOk : onlineOk) && !busy;

  const book = async () => {
    if (!canBook || !quote) return;
    setBusy(true); setDone(null);
    try {
      const r = await startPreorder({ productId, qty, addressId, payWith });
      if (r.ok === false) return setDone({ ok: false, text: r.error });
      if (r.ok === true) { setDone({ ok: true, text: r.message }); router.refresh(); return; }
      const paid = await pay(r.gateway);
      if (!paid) return setDone({ ok: false, text: "Payment cancelled. No money was taken and nothing was booked." });
      const c = await confirmPayment(paid);
      setDone(c.ok === true ? { ok: true, text: c.message ?? "Pre-order booked." } : { ok: false, text: c.ok === false ? c.error : "Payment could not be confirmed." });
      router.refresh();
    } catch (e) {
      setDone({ ok: false, text: e instanceof Error ? e.message : "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  if (done?.ok) {
    return <Message kind="ok">{done.text} <Link href="/preorders" className="font-bold underline">See my pre-orders</Link></Message>;
  }

  return (
    <div className="space-y-3">
      {modal}
      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <label className="text-xs font-semibold text-muted">How many
          <select value={qty} onChange={(e) => setQty(Number(e.target.value))} className={`${inputCls} mt-1`}>
            {Array.from({ length: MAX_PREORDER_QTY }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-muted">Deliver to
          <select value={addressId} onChange={(e) => setAddressId(e.target.value)} className={`${inputCls} mt-1`}>
            {addresses.map((a) => <option key={a.id} value={a.id}>{a.label} – {a.line}</option>)}
          </select>
        </label>
      </div>

      {problem && <Message kind="error">{problem}</Message>}
      {!quote && !problem && <div className="skeleton h-20 rounded-xl" />}
      {quote && !problem && (
        <div className="tnum space-y-1 rounded-xl bg-white p-3 text-sm">
          <p className="flex justify-between"><span>Items</span><span>{rupees(quote.items)}</span></p>
          <p className="flex justify-between"><span>Delivery{quote.firstOrderFree && " (free – first order)"}</span><span>{quote.deliveryFee ? rupees(quote.deliveryFee) : "FREE"}</span></p>
          <p className="flex justify-between border-t border-line pt-1 font-bold"><span>Total</span><span>{rupees(quote.total)}</span></p>
          <p className="flex justify-between font-extrabold text-brand-dark"><span>Pay now ({PREORDER_ADVANCE_PERCENT}% advance)</span><span>{rupees(quote.advance)}</span></p>
          <p className="flex justify-between text-muted"><span>Pay on delivery, after the harvest</span><span>{rupees(quote.remaining)}</span></p>
        </div>
      )}

      {quote && !problem && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1 text-xs font-semibold text-muted">Pay the advance with</legend>
          {(["WALLET", "ONLINE"] as const).map((m) => {
            const ok = m === "WALLET" ? walletOk : onlineOk;
            return (
              <label key={m} className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${ok ? "cursor-pointer" : "cursor-not-allowed opacity-50"} ${payWith === m ? "border-brand bg-white text-brand-dark" : "border-line bg-white"}`}>
                <input type="radio" name="payWith" checked={payWith === m} disabled={!ok} onChange={() => setPayWith(m)} className="accent-[#476E19]" />
                {m === "WALLET" ? `Wallet (${rupees(quote.walletBalance)})` : `UPI / card${quote.online.test ? " (test mode)" : ""}`}
              </label>
            );
          })}
        </fieldset>
      )}
      {quote && !walletOk && !onlineOk && <p className="text-xs text-muted">Your wallet has {rupees(quote.walletBalance)}. <Link href="/wallet" className="font-semibold text-brand underline">Add money</Link> to pay the advance.</p>}

      {done && !done.ok && <Message kind="error">{done.text}</Message>}
      <button type="button" onClick={book} disabled={!canBook} className="btn-primary h-12 w-full disabled:opacity-50 sm:w-auto">
        {busy ? <><Spinner /> Booking…</> : quote ? `Pay ${rupees(quote.advance)} advance & book` : "Pre-order"}
      </button>
      <p className="text-xs text-muted">You can cancel any time before the harvest is ready – the full advance goes back to your wallet. If the harvest fails, the advance is refunded to your wallet in full.</p>
    </div>
  );
}
