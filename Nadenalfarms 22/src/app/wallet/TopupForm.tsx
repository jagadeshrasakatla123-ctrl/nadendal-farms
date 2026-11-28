"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmPayment, startTopup } from "@/lib/actions/shop";
import { usePayment } from "@/components/usePayment";
import { Field, Message, Spinner, inputCls } from "@/components/ui";
import { MAX_WALLET_TOPUP, MIN_WALLET_TOPUP, rupees } from "@/lib/rules";

// ADD MONEY – between ₹300 and ₹10,000 at a time (limits from src/lib/rules.ts).
// Money is added only after the payment is verified by the server.
// Adding money needs online payment. While it is switched off, the form is shown but cannot be used.
export default function TopupForm({ online }: { online: { available: boolean; reason: string | null } }) {
  const router = useRouter();
  const { pay, modal } = usePayment();
  const [amount, setAmount] = useState(String(MIN_WALLET_TOPUP));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const value = Number(amount);
  const problem =
    !amount ? "Enter an amount." :
    value < MIN_WALLET_TOPUP ? `Minimum top-up is ${rupees(MIN_WALLET_TOPUP)}.` :
    value > MAX_WALLET_TOPUP ? `Maximum is ${rupees(MAX_WALLET_TOPUP)} at a time.` : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem || !online.available) return;
    setBusy(true); setMsg(null);
    try {
      const res = await startTopup(value);
      if (res.ok === false) return setMsg({ ok: false, text: res.error });
      if (res.ok !== "pay") return;
      const paid = await pay(res.gateway);
      if (!paid) return setMsg({ ok: false, text: "Payment cancelled. No money was added or taken." });
      const done = await confirmPayment(paid);
      setMsg(done.ok === true ? { ok: true, text: done.message ?? "Money added." } : { ok: false, text: done.ok === false ? done.error : "Payment could not be confirmed." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-3 p-4 sm:p-5" noValidate>
      {modal}
      <h2 className="h-section">Add money</h2>
      <div className="grid grid-cols-4 gap-2">
        {[300, 500, 1000, 2000].map((v) => (
          <button type="button" key={v} onClick={() => { setAmount(String(v)); setMsg(null); }} aria-pressed={value === v}
            className={`tnum min-h-[44px] rounded-xl border text-sm font-bold ${value === v ? "border-brand bg-brand-50 text-brand-dark" : "border-line bg-white"}`}>
            ₹{v.toLocaleString("en-IN")}
          </button>
        ))}
      </div>
      <Field label="Amount (₹)" error={problem} hint={`Between ${rupees(MIN_WALLET_TOPUP)} and ${rupees(MAX_WALLET_TOPUP)}`}>
        <input value={amount} onChange={(e) => { setAmount(e.target.value.replace(/\D/g, "").slice(0, 6)); setMsg(null); }} inputMode="numeric" aria-invalid={!!problem} className={`${inputCls} tnum`} />
      </Field>
      {msg && <Message kind={msg.ok ? "ok" : "error"}>{msg.text}</Message>}
      {!online.available && <Message kind="info">{online.reason ?? "Online payment is not set up yet."} Adding money to the wallet opens once it is switched on.</Message>}
      <button disabled={busy || !!problem || !online.available} className="btn-primary h-12 w-full">
        {busy ? <><Spinner /> Please wait…</> : `Add ${rupees(value || 0)}`}
      </button>
    </form>
  );
}
