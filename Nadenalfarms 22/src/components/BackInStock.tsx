"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cancelStockAlert, requestStockAlert, stockAlertStatus } from "@/lib/actions/stockAlert";

// Sold-out product: "Notify me when it's back" (module 5). The message is sent by the server when stock is added.
export default function BackInStock({ productId, slug }: { productId: string; slug: string }) {
  const [state, setState] = useState<{ signedIn: boolean; waiting: boolean } | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { stockAlertStatus(productId).then(setState).catch(() => setState(null)); }, [productId]);
  if (!state) return null;
  if (!state.signedIn) {
    return <p className="text-sm"><Link href={`/login?next=${encodeURIComponent(`/product/${slug}`)}`} className="font-bold text-brand underline">Log in</Link> to get a message when it&apos;s back in stock.</p>;
  }
  const ask = async () => {
    setBusy(true);
    const r = await requestStockAlert(productId).catch(() => ({ ok: false as const, error: "Could not reach the server. Please try again." }));
    setBusy(false);
    if (r.ok) { setState({ signedIn: true, waiting: true }); setNote({ ok: true, text: r.message }); } else setNote({ ok: false, text: r.error });
  };
  const cancel = async () => {
    setBusy(true);
    await cancelStockAlert(productId).catch(() => {});
    setBusy(false);
    setState({ signedIn: true, waiting: false });
    setNote(null);
  };
  return (
    <div className="space-y-1" data-back-in-stock>
      {state.waiting ? (
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-brand-dark">
          ✓ We&apos;ll tell you when it&apos;s back.
          <button type="button" onClick={cancel} disabled={busy} className="min-h-[36px] text-xs font-bold text-danger hover:underline">Cancel</button>
        </p>
      ) : (
        <button type="button" onClick={ask} disabled={busy} className="btn-outline h-11 min-h-0">Notify me when it&apos;s back</button>
      )}
      {note && !note.ok && <p role="alert" className="text-xs font-semibold text-danger">{note.text}</p>}
    </div>
  );
}
