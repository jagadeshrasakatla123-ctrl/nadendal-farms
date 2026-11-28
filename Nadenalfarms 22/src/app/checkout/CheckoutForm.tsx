"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useCatalog } from "@/context/CatalogContext";
import { useLocation } from "@/context/LocationContext";
import { abandonPayment, confirmPayment, previewCheckout, startCheckout, type CheckoutInput, type CheckoutPreview } from "@/lib/actions/shop";
import { usePayment } from "@/components/usePayment";
import AddressBook from "@/components/AddressBook";
import { Message, Spinner, inputCls } from "@/components/ui";
import { EmptyState, Icon, PendingTag, type IconName } from "@/components/kit";
import ProductImage from "@/components/ProductImage";
import { normaliseCouponCode } from "@/lib/checkoutRules";
import { PREORDER_ADVANCE_PERCENT, rupees } from "@/lib/rules";
import type { SavedAddress } from "@/lib/types";

// CHECKOUT – four clear steps on one page:
//   1. Delivery address   2. Delivery option   3. Payment   4. Review & place order
// Every number on this page comes from the SERVER (previewCheckout), worked out from database prices,
// the customer's address, delivery choice and coupon. When "Place order" is pressed the server checks
// everything again inside a database transaction before any order is saved.
// A random key is sent with each attempt, so double clicks or a network retry can't create a second order.

type Method = "ONLINE" | "WALLET" | "COD";
type Delivery = CheckoutInput["delivery"];

function newKey() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export default function CheckoutForm({ addresses: initialAddresses, userName, userPhone }: { addresses: SavedAddress[]; userName: string; userPhone: string }) {
  const cart = useCart();
  const { getProduct, getFarmer } = useCatalog();
  const { location } = useLocation();
  const router = useRouter();
  const { pay, modal } = usePayment();

  const [addresses, setAddresses] = useState(initialAddresses);
  const [addressId, setAddressId] = useState<string | null>((initialAddresses.find((a) => a.isDefault) ?? initialAddresses[0])?.id ?? null);
  const [delivery, setDelivery] = useState<Delivery>({ type: "STANDARD" });
  const [method, setMethod] = useState<Method | null>(null);
  const [advanceFrom, setAdvanceFrom] = useState<"ONLINE" | "WALLET">("ONLINE");
  const [couponText, setCouponText] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponNote, setCouponNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<"idle" | "placing" | "paying" | "confirming" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef<string | null>(null);
  const seq = useRef(0);

  // Choose the first payment method that works, once the server says which ones do.
  useEffect(() => {
    if (!preview || method) return;
    const p = preview.payment;
    setMethod(p.ONLINE.available ? "ONLINE" : p.COD.available ? "COD" : p.WALLET.available ? "WALLET" : "ONLINE");
    if (!p.COD.advanceFrom.ONLINE && p.COD.advanceFrom.WALLET) setAdvanceFrom("WALLET");
  }, [preview, method]);

  const [usePoints, setUsePoints] = useState(false);
  const input = useMemo<CheckoutInput>(() => ({ lines: cart.lines, addressId, delivery, couponCode: coupon, method: method ?? "ONLINE", advanceFrom, usePoints }), [cart.lines, addressId, delivery, coupon, method, advanceFrom, usePoints]);

  // Ask the server for the order summary whenever a choice changes.
  const refresh = useCallback((inp: CheckoutInput) => {
    const mine = ++seq.current;
    setLoading(true);
    previewCheckout(inp)
      .then((r) => {
        if (mine !== seq.current) return;
        if (!r.ok) { setPreviewError(r.error); return; }
        setPreviewError(null);
        setPreview(r.preview);
        if (inp.couponCode) {
          if (r.preview.coupon) setCouponNote({ ok: true, text: `${r.preview.coupon.code} applied – you save ${rupees(r.preview.coupon.discount)}.` });
          else if (r.preview.problems.coupon) { setCouponNote({ ok: false, text: r.preview.problems.coupon }); setCoupon(null); }
        }
      })
      .catch(() => { if (mine === seq.current) setPreviewError("Could not reach the server. Check your internet connection."); })
      .finally(() => { if (mine === seq.current) setLoading(false); });
  }, []);
  useEffect(() => {
    if (!cart.ready || cart.count === 0 || step === "done") return;
    const t = setTimeout(() => refresh(input), 250);
    return () => clearTimeout(t);
  }, [input, cart.ready, cart.count, refresh, step]);

  // A scheduled slot that disappeared (filled up, closed) falls back to standard delivery.
  useEffect(() => {
    if (preview?.problems.delivery && delivery.type === "SCHEDULED") setDelivery({ type: "STANDARD" });
  }, [preview?.problems.delivery, delivery.type]);

  if (!cart.ready) return <CheckoutSkeleton />;
  if (cart.count === 0 && step !== "done") {
    return (
      <div className="container-x max-w-xl py-10">
        <EmptyState icon="cart" title="Your cart is empty" text="Add some fresh produce, then come back here to check out." action={{ label: "Go shopping", href: "/products" }} />
      </div>
    );
  }

  const busy = step !== "idle";
  const problems = preview?.problems ?? {};
  const bill = preview?.bill;
  const firstProblem = problems.cart ?? problems.address ?? problems.delivery ?? problems.payment ?? null;
  const done = { address: !!addressId && !problems.address, delivery: !problems.delivery, payment: !!method && !problems.payment };

  const applyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normaliseCouponCode(couponText);
    if (code.length < 3) { setCouponNote({ ok: false, text: "Enter a coupon code." }); return; }
    setCouponNote(null);
    setCoupon(code);
  };
  const removeCoupon = () => { setCoupon(null); setCouponText(""); setCouponNote(null); };

  const placeOrder = async () => {
    setError(null);
    if (!preview || loading) return;
    if (firstProblem) {
      setError(firstProblem);
      const where = problems.cart ? "summary" : problems.address ? "step-address" : problems.delivery ? "step-delivery" : "step-payment";
      document.getElementById(where)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    keyRef.current = keyRef.current ?? newKey();
    setStep("placing");
    let finished = false;
    try {
      const res = await startCheckout({ ...input, key: keyRef.current });
      let final = res;
      if (res.ok === "pay") {
        setStep("paying");
        const paid = await pay(res.gateway);
        if (!paid) {
          await abandonPayment(res.gateway.gatewayOrderId).catch(() => {});
          keyRef.current = null;
          setError("Payment was cancelled. No money was taken and your order was not placed.");
          return;
        }
        setStep("confirming");
        final = await confirmPayment(paid);
      }
      if (final.ok === true) {
        finished = true;
        setStep("done");
        cart.clear();
        router.push(final.groupId ? `/order-confirmation?group=${encodeURIComponent(final.groupId)}` : "/orders");
        router.refresh();
        return;
      }
      if (final.ok === false) {
        keyRef.current = null; // the server answered: a new attempt gets a new key
        setError(final.error);
        refresh(input);
        router.refresh();
      }
    } catch {
      // No answer (network). Keep the same key: trying again can't create a second order.
      setError("We couldn't reach the server. Check your internet and press the button again – you won't be charged twice.");
    } finally {
      if (!finished) setStep("idle");
    }
  };

  const buttonLabel =
    step === "placing" ? "Placing your order…" :
    step === "paying" ? "Waiting for payment…" :
    step === "confirming" ? "Confirming payment…" :
    step === "done" ? "Opening your order…" :
    !bill ? "Working out your total…" :
    method === "ONLINE" ? `Pay ${rupees(bill.payNow)} & place order` :
    method === "WALLET" ? `Pay ${rupees(bill.payNow)} from wallet` :
    bill.payNow > 0 ? `Pay ${rupees(bill.payNow)} advance & place order` : "Place order (pay cash at delivery)";

  const sv = preview?.serviceability;

  return (
    <div className="container-x py-5 pb-36 md:py-8 md:pb-8">
      {modal}
      <h1 className="h-page">Checkout</h1>
      <Progress done={done} />

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="space-y-5">
          {/* 1. Address */}
          <section id="step-address" className="card scroll-mt-32 p-4 sm:p-5" aria-labelledby="h-address">
            <StepTitle n={1} id="h-address" title="Delivery address" done={done.address} />
            <div className="mt-4">
              <AddressBook initial={addresses} mode="select" selectedId={addressId} onSelect={(id) => setAddressId(id)}
                onChange={(list) => { setAddresses(list); if (!list.some((a) => a.id === addressId)) setAddressId((list.find((a) => a.isDefault) ?? list[0])?.id ?? null); }}
                defaultName={userName} defaultPhone={userPhone} defaultPin={location?.pin} />
            </div>
            {addressId && sv && (
              <p className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-sm ${!sv.serviceable ? "bg-danger-50 text-danger" : sv.mode === "LISTED" ? "bg-brand-50 text-brand-dark" : "bg-turmeric-50 text-turmeric-ink"}`}>
                <Icon name={!sv.serviceable ? "close" : sv.mode === "LISTED" ? "check" : "clock"} className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sv.message}</span>
              </p>
            )}
            {problems.address && addressId && !sv && <div className="mt-3"><Message kind="error">{problems.address}</Message></div>}
          </section>

          {/* 2. Delivery */}
          <section id="step-delivery" className="card scroll-mt-32 p-4 sm:p-5" aria-labelledby="h-delivery">
            <StepTitle n={2} id="h-delivery" title="Delivery option" done={done.delivery} />
            <div className="mt-4 space-y-3" role="radiogroup" aria-label="Delivery option">
              <Choice active={delivery.type === "STANDARD"} onSelect={() => setDelivery({ type: "STANDARD" })} icon="truck" title="Standard delivery"
                text={sv?.estimate ? `Usually ${sv.estimate}. We'll update you as your farmer harvests and packs.` : "Your farmer harvests and packs after accepting the order. We'll keep you updated on the order page – no fixed time is promised."} />
              {preview && preview.slots.length === 0 ? (
                <div aria-disabled="true" className="flex items-start gap-3 rounded-2xl border border-dashed border-line bg-page/60 p-3.5">
                  <input type="radio" disabled aria-label="Scheduled delivery (not offered yet)" className="mt-1 h-4 w-4" />
                  <Icon name="calendar" className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
                  <span className="min-w-0 text-sm"><span className="flex flex-wrap items-center gap-2 font-bold text-muted">Scheduled delivery <PendingTag>No slots yet</PendingTag></span>
                    <span className="text-muted">Delivery time slots haven&apos;t been set up yet.</span></span>
                </div>
              ) : preview ? (
                <div>
                  <Choice active={delivery.type === "SCHEDULED"} onSelect={() => {
                    const first = preview.slots.flatMap((d) => d.slots).find((s) => s.available);
                    if (first) setDelivery({ type: "SCHEDULED", slotId: first.slotId, date: first.date });
                  }} icon="calendar" title="Scheduled delivery" text="Choose a day and time slot." disabled={!preview.slots.some((d) => d.slots.some((s) => s.available))} />
                  {delivery.type === "SCHEDULED" && (
                    <div className="mt-3 space-y-3 rounded-2xl bg-page p-3">
                      {preview.slots.map((d) => (
                        <div key={d.date}>
                          <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-muted">{d.dayLabel}</p>
                          <div className="flex flex-wrap gap-2">
                            {d.slots.map((s) => {
                              const on = delivery.type === "SCHEDULED" && delivery.slotId === s.slotId && delivery.date === s.date;
                              return (
                                <button key={s.slotId + s.date} type="button" disabled={!s.available} aria-pressed={on}
                                  onClick={() => setDelivery({ type: "SCHEDULED", slotId: s.slotId, date: s.date })}
                                  className={`min-h-[44px] rounded-xl border px-3 py-1.5 text-left text-xs transition ${on ? "border-brand bg-white font-bold ring-1 ring-brand" : "border-line bg-white"} disabled:cursor-not-allowed disabled:opacity-50`}>
                                  <span className="block font-bold">{s.label}</span>
                                  <span className="text-muted">{s.reason ?? (s.fee > 0 ? `+ ${rupees(s.fee)}` : "No extra charge")}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : <div className="skeleton h-16 rounded-2xl" />}
              {problems.delivery && <Message kind="error">{problems.delivery}</Message>}
            </div>
          </section>

          {/* 3. Payment */}
          <section id="step-payment" className="card scroll-mt-32 p-4 sm:p-5" aria-labelledby="h-payment">
            <StepTitle n={3} id="h-payment" title="Payment" done={done.payment} />
            {!preview ? <div className="mt-4 space-y-3"><div className="skeleton h-16 rounded-2xl" /><div className="skeleton h-16 rounded-2xl" /></div> : (
              <div className="mt-4 space-y-3" role="radiogroup" aria-label="Payment method">
                <Choice active={method === "ONLINE"} onSelect={() => setMethod("ONLINE")} icon="card" disabled={!preview.payment.ONLINE.available}
                  title={<>Pay online {preview.payment.ONLINE.available && preview.payment.ONLINE.test && <PendingTag>Test mode</PendingTag>}</>}
                  text={preview.payment.ONLINE.available ? "UPI, debit / credit card or net-banking (Razorpay)" : preview.payment.ONLINE.reason ?? "Not available"} />
                <Choice active={method === "COD"} onSelect={() => setMethod("COD")} icon="truck" disabled={!preview.payment.COD.available}
                  title="Cash on delivery"
                  text={!preview.payment.COD.available ? preview.payment.COD.reason ?? "Not available"
                    : preview.payment.COD.advancePercent > 0 ? `Pay ${preview.payment.COD.advancePercent}% now and the rest in cash at the door` : "Pay in cash when your order arrives"} />
                {method === "COD" && preview.payment.COD.available && bill && bill.payNow > 0 && (
                  <fieldset className="ml-1 rounded-xl bg-page p-3">
                    <legend className="sr-only">Pay the advance with</legend>
                    <p className="mb-2 text-sm font-semibold">Pay the <span className="tnum">{rupees(bill.payNow)}</span> advance with:</p>
                    <div className="flex flex-wrap gap-2">
                      {(["ONLINE", "WALLET"] as const).map((a) => (
                        <label key={a} className={`flex min-h-[44px] items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${!preview.payment.COD.advanceFrom[a] ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${advanceFrom === a ? "border-brand bg-white text-brand-dark" : "border-line bg-white"}`}>
                          <input type="radio" name="advance" checked={advanceFrom === a} disabled={!preview.payment.COD.advanceFrom[a]} onChange={() => setAdvanceFrom(a)} className="accent-[#476E19]" />
                          {a === "ONLINE" ? "UPI / card" : `Wallet (${rupees(preview.walletBalance)})`}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <Choice active={method === "WALLET"} onSelect={() => setMethod("WALLET")} icon="wallet" disabled={!preview.payment.WALLET.available}
                  title={<>Nadendla wallet <span className="tnum font-semibold text-muted">· balance {rupees(preview.walletBalance)}</span></>}
                  text={preview.payment.WALLET.available ? "Pays instantly from your wallet" : preview.payment.WALLET.reason ?? "Not available"} />
                {!preview.payment.WALLET.available && <p className="text-xs text-muted"><Link href="/wallet" className="font-semibold text-brand underline">Open your wallet</Link> to see your balance and history.</p>}
                <p className="flex items-start gap-2 text-xs text-muted">
                  <Icon name="calendar" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span>Want produce that isn&apos;t harvested yet? Book it with a {PREORDER_ADVANCE_PERCENT}% advance on <Link href="/pre-order" className="font-semibold text-brand underline">Pre-orders</Link>.</span>
                </p>
                {problems.payment && method && <Message kind="error">{problems.payment}</Message>}
                <p className="flex gap-2 rounded-xl bg-cream p-3 text-xs leading-relaxed text-muted">
                  <Icon name="refund" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <span>You can cancel for a full refund to your wallet <b className="text-ink">until the farmer starts harvesting</b>. After that, or once the delivery partner has the order, it can no longer be cancelled.</span>
                </p>
              </div>
            )}
          </section>
        </div>

        {/* 4. Review & place order */}
        <aside id="summary" className="card scroll-mt-32 p-4 sm:p-5 lg:sticky lg:top-[calc(var(--hdr)+16px)]" aria-labelledby="h-summary">
          <StepTitle n={4} id="h-summary" title="Review & place order" done={false} />
          <Items preview={preview} lines={cart.lines} getProduct={getProduct} farmName={(id) => getFarmer(id)?.farm ?? "our farm"} />

          {/* Coupon */}
          <div className="mt-4 rounded-xl border border-dashed border-line p-3">
            <p className="flex items-center gap-2 text-sm font-bold"><Icon name="tag" className="h-4 w-4 text-brand" /> Coupon</p>
            {preview?.coupon?.auto && (
              <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-dark" role="status" data-offer={preview.coupon.code}>
                Offer applied: {preview.coupon.description || preview.coupon.code} · {preview.coupon.freeDelivery ? `free delivery (saves ${rupees(preview.coupon.discount)})` : `− ${rupees(preview.coupon.discount)}`}
              </p>
            )}
            {preview?.coupon && !preview.coupon.auto ? (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm">
                <span className="font-bold text-brand-dark">{preview.coupon.code} <span className="font-semibold">· {preview.coupon.freeDelivery ? `free delivery (saves ${rupees(preview.coupon.discount)})` : `− ${rupees(preview.coupon.discount)}`}</span></span>
                <button type="button" onClick={removeCoupon} className="min-h-[36px] text-xs font-bold text-danger hover:underline">Remove</button>
              </div>
            ) : (
              <form onSubmit={applyCoupon} className="mt-2 flex gap-2" noValidate>
                <label className="sr-only" htmlFor="coupon">Coupon code</label>
                <input id="coupon" value={couponText} onChange={(e) => { setCouponText(e.target.value.toUpperCase().slice(0, 30)); setCouponNote(null); }} placeholder="Enter coupon code" autoComplete="off" autoCapitalize="characters" className={`${inputCls} text-sm uppercase`} />
                <button type="submit" disabled={loading && !!coupon} className="btn-outline shrink-0">{loading && coupon ? <Spinner /> : "Apply"}</button>
              </form>
            )}
            {couponNote && <p role={couponNote.ok ? "status" : "alert"} className={`mt-1.5 text-xs font-semibold ${couponNote.ok ? "text-brand-dark" : "text-danger"}`}>{couponNote.text}</p>}
            {!couponNote && (!preview?.coupon || preview.coupon.auto) && <p className="mt-1.5 text-[11px] text-muted">{preview?.coupon?.auto ? "Have a code? Entering one replaces the automatic offer (one per order)." : "Only codes issued by Nadendla Farms work here."}</p>}
          </div>

          {/* Reward points (Phase 8) – only shown when the customer has points they can use on this order */}
          {preview?.loyalty?.enabled && preview.loyalty.available > 0 && (preview.loyalty.canSave > 0 || usePoints) && (
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-line p-3 text-sm">
              <input type="checkbox" checked={usePoints} onChange={(e) => setUsePoints(e.target.checked)} className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[#476E19]" />
              <span>
                <span className="font-bold">Use my reward points</span>
                <span className="block text-xs text-muted">
                  You have <span className="tnum font-semibold">{preview.loyalty.available}</span> points.
                  {preview.loyalty.canSave > 0 ? <> Save <span className="tnum font-semibold">{rupees(preview.loyalty.canSave)}</span> on the items in this order.</> : null}
                </span>
              </span>
            </label>
          )}

          {/* Bill */}
          <div className="mt-4 space-y-1.5 border-t border-dashed border-line pt-3 text-sm" aria-live="polite" aria-busy={loading}>
            {!bill ? <div className="space-y-2"><div className="skeleton h-4" /><div className="skeleton h-4" /><div className="skeleton h-6" /></div> : (
              <>
                {bill.lines.map((l) => (
                  <Row key={l.id} label={l.label} value={l.note ?? (l.amount < 0 ? `− ${rupees(-l.amount)}` : rupees(l.amount))} green={l.amount < 0} />
                ))}
                {bill.mrpTotal > bill.subtotal && <p className="text-xs text-brand-dark">You save {rupees(bill.mrpTotal - bill.subtotal + bill.discount)} on this order.</p>}
                {bill.taxIncluded > 0 && <p className="text-xs text-muted">Prices include taxes of {rupees(bill.taxIncluded)}.</p>}
                <div className="border-t border-line pt-2"><Row label="Total payable" value={rupees(bill.total)} bold /></div>
                {method === "COD" && (
                  <>
                    {bill.payNow > 0 && <Row label="Pay now (advance)" value={rupees(bill.payNow)} green />}
                    <Row label="Cash at delivery" value={rupees(bill.balanceDue)} />
                  </>
                )}
              </>
            )}
            {loading && bill && <p className="flex items-center gap-1 text-xs text-muted"><Spinner className="h-3 w-3" /> Updating…</p>}
          </div>

          {problems.cart && (
            <div className="mt-3 space-y-1">
              <Message kind="error">{problems.cart}</Message>
              <Link href="/cart" className="inline-block text-xs font-bold text-brand underline">Fix it in your cart</Link>
            </div>
          )}
          {previewError && <div className="mt-3"><Message kind="error">{previewError}</Message></div>}
          {error && <div className="mt-3"><Message kind="error">{error}</Message></div>}

          <div className="fixed inset-x-0 bottom-[66px] z-30 border-t border-line bg-white/95 px-4 py-3 backdrop-blur md:static md:mt-4 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            {bill && <p className="tnum mb-1.5 flex justify-between text-sm font-extrabold md:hidden"><span>Total</span><span>{rupees(bill.total)}</span></p>}
            <button type="button" disabled={busy || !preview} onClick={placeOrder} aria-describedby={firstProblem ? "place-hint" : undefined} className="btn-primary h-12 w-full text-[15px]">
              {(busy || !preview) && <Spinner />} {buttonLabel}
            </button>
            {firstProblem && !busy && <p id="place-hint" className="mt-1 text-center text-xs font-semibold text-danger">{firstProblem}</p>}
            {step === "paying" && <p className="mt-1 text-center text-xs text-muted">Complete the payment in the window that opened. Don&apos;t close this page.</p>}
          </div>
          <Link href="/cart" className="mt-2 hidden min-h-[44px] items-center justify-center text-sm font-semibold text-brand hover:underline md:flex">Edit cart</Link>
        </aside>
      </div>
    </div>
  );
}

function Progress({ done }: { done: { address: boolean; delivery: boolean; payment: boolean } }) {
  const steps = [
    { label: "Address", ok: done.address },
    { label: "Delivery", ok: done.delivery && done.address },
    { label: "Payment", ok: done.payment && done.delivery && done.address },
    { label: "Review", ok: false },
  ];
  const current = steps.findIndex((s) => !s.ok);
  return (
    <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Checkout progress">
      {steps.map((s, i) => (
        <li key={s.label} aria-current={i === current ? "step" : undefined} className="min-w-0">
          <div className={`h-1.5 rounded-full transition-colors duration-300 ${s.ok ? "bg-brand" : i === current ? "bg-brand/40" : "bg-line"}`} />
          <p className={`mt-1 truncate text-[11px] font-bold sm:text-xs ${s.ok ? "text-brand-dark" : i === current ? "text-ink" : "text-muted"}`}>
            {s.ok && <Icon name="check" className="mr-0.5 inline h-3 w-3" strokeWidth={3} />}{i + 1}. {s.label}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Items({ preview, lines, getProduct, farmName }: { preview: CheckoutPreview | null; lines: Record<string, number>; getProduct: ReturnType<typeof useCatalog>["getProduct"]; farmName: (id: string) => string }) {
  if (!preview) return <div className="mt-3 space-y-2"><div className="skeleton h-12" /><div className="skeleton h-12" /></div>;
  const orders = preview.bill.orders;
  const issues = preview.itemIssues;
  return (
    <div className="mt-3 space-y-3">
      {orders.length > 1 && (
        <p className="rounded-xl bg-brand-50 p-2.5 text-xs font-semibold text-brand-dark">
          Your items come from {orders.length} farms. Each farm harvests and packs its part, so you may get {orders.length} deliveries.
        </p>
      )}
      {orders.map((o) => (
        <div key={o.farmerId}>
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">From {farmName(o.farmerId)}</p>
          <ul className="space-y-2">
            {o.items.map((l) => {
              const p = getProduct(l.productId);
              return (
                <li key={l.productId} className="flex items-center gap-3 text-sm">
                  <ProductImage src={p?.imageUrl ?? null} alt="" emoji={p?.emoji ?? "🌱"} sizes="40px" className="h-10 w-10 shrink-0 rounded-lg text-xl" />
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{l.name}</span><span className="tnum text-xs text-muted">{l.unit} · {rupees(l.price)} × {l.qty}</span></span>
                  <span className="tnum font-bold">{rupees(l.price * l.qty)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {issues.length > 0 && (
        <ul className="space-y-1 rounded-xl bg-danger-50 p-2.5 text-xs font-semibold text-danger">
          {issues.map((i) => <li key={i.productId || i.message}>{i.message}</li>)}
        </ul>
      )}
    </div>
  );
}

function StepTitle({ n, title, id, done }: { n: number; title: string; id: string; done: boolean }) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 text-lg font-extrabold">
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm text-white transition-colors ${done ? "bg-brand-dark" : "bg-brand"}`}>
        {done ? <Icon name="check" className="h-4 w-4" strokeWidth={3} /> : n}
      </span>
      {title}
    </h2>
  );
}

function Choice({ active, onSelect, icon, title, text, disabled }: { active: boolean; onSelect: () => void; icon: IconName; title: React.ReactNode; text: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 rounded-2xl border p-3.5 transition ${disabled ? "cursor-not-allowed border-dashed border-line bg-page/60" : "cursor-pointer"} ${active && !disabled ? "border-brand bg-brand-50 ring-1 ring-brand" : !disabled ? "border-line hover:border-brand/50" : ""}`}>
      <input type="radio" checked={active && !disabled} disabled={disabled} onChange={onSelect} className="mt-1 h-4 w-4 accent-[#476E19]" />
      <Icon name={icon} className={`mt-0.5 h-5 w-5 shrink-0 ${active && !disabled ? "text-brand" : "text-muted"}`} />
      <span className="min-w-0">
        <span className={`flex flex-wrap items-center gap-2 font-bold ${disabled ? "text-muted" : ""}`}>{title}</span>
        <span className="text-sm text-muted">{text}</span>
      </span>
    </label>
  );
}

function Row({ label, value, bold, green }: { label: string; value: string; bold?: boolean; green?: boolean }) {
  return (
    <div className={`tnum flex justify-between gap-3 ${bold ? "text-base font-extrabold" : ""} ${green ? "font-bold text-brand-dark" : ""}`}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className="container-x py-5 md:py-8" aria-busy="true" aria-label="Loading checkout">
      <div className="skeleton h-8 w-40" />
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5"><div className="skeleton h-48 rounded-2xl" /><div className="skeleton h-32 rounded-2xl" /><div className="skeleton h-40 rounded-2xl" /></div>
        <div className="skeleton h-80 rounded-2xl" />
      </div>
    </div>
  );
}
