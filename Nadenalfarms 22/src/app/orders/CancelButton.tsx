"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelMyOrder } from "@/lib/actions/shop";
import { Message, Spinner, inputCls } from "@/components/ui";

// CANCEL AN ORDER – opens a small form (reason is optional), then asks the server.
// The server decides: it refuses if the farmer has already started harvesting.
const REASONS = ["Ordered by mistake", "Need it at a different time", "Found it cheaper elsewhere", "Other"];

export default function CancelButton({ orderId, amountPaid }: { orderId: string; amountPaid: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const cancel = async () => {
    setBusy(true); setMsg(null);
    try {
      const why = reason === "Other" ? other.trim() || "Other" : reason;
      const res = await cancelMyOrder(orderId, why);
      if (res.ok === true) { setMsg({ ok: true, text: res.message ?? "Order cancelled." }); setOpen(false); }
      else if (res.ok === false) setMsg({ ok: false, text: res.error });
    } catch {
      setMsg({ ok: false, text: "Could not reach the server. Check your internet and try again." });
    } finally {
      setBusy(false);
      router.refresh();
    }
  };

  if (msg?.ok) return <Message kind="ok">{msg.text}</Message>;

  if (!open) {
    return (
      <div className="space-y-2">
        <button type="button" onClick={() => setOpen(true)} className="btn-danger h-10 min-h-0 px-4 text-xs">Cancel order</button>
        {msg && <Message kind="error">{msg.text}</Message>}
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-danger/30 bg-danger-50/50 p-3">
      <p className="text-sm font-bold">Cancel this order?</p>
      <p className="text-xs text-muted">
        {amountPaid > 0 ? `₹${amountPaid} you paid goes back to your wallet straight away.` : "Nothing has been paid for this order yet."}
      </p>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-1.5 text-xs font-semibold text-muted">Reason (optional)</legend>
        {REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r === reason ? "" : r)} aria-pressed={reason === r}
            className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${reason === r ? "border-danger bg-white text-danger" : "border-line bg-white"}`}>
            {r}
          </button>
        ))}
      </fieldset>
      {reason === "Other" && <input value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} placeholder="Tell us why (optional)" aria-label="Reason" className={inputCls} />}
      {msg && <Message kind="error">{msg.text}</Message>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={cancel} disabled={busy} className="btn-danger h-10 min-h-0 px-4 text-xs">
          {busy ? <><Spinner /> Cancelling…</> : "Yes, cancel order"}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={busy} className="btn-ghost h-10 min-h-0 text-xs">Keep order</button>
      </div>
    </div>
  );
}
