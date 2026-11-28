"use client";
// DELIVERY AREA CHECK – "Do you deliver to my PIN code?"
// The answer comes from the server (the admin's list of delivery PIN codes). While no PIN codes have been
// added yet it says so plainly – it never promises delivery that hasn't been set up.
import { useEffect, useState } from "react";
import { useLocation, isPinCode } from "@/context/LocationContext";
import { checkPin, type PinCheck } from "@/lib/pinCheck";
import { Icon, inputCls } from "@/components/kit";
import { Spinner } from "@/components/ui";
import { rupees } from "@/lib/rules";

export default function DeliveryCheck() {
  const { location, setLocation } = useLocation();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PinCheck | { error: string } | null>(null);

  useEffect(() => {
    if (!location?.pin || pin) return;
    setPin(location.pin);
    void run(location.pin, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.pin]);

  async function run(p: string, remember: boolean) {
    if (!isPinCode(p)) { setResult({ error: "Enter a valid 6-digit PIN code." }); return; }
    setBusy(true);
    const r = await checkPin(p);
    setBusy(false);
    setResult(r);
    if (remember && !("error" in r)) setLocation({ pin: p, town: location?.pin === p ? location.town : undefined });
  }

  const good = result && !("error" in result) && result.serviceable && result.mode === "LISTED";
  const pending = result && !("error" in result) && result.mode === "NOT_CONFIGURED";

  return (
    <section className="card p-4" aria-labelledby="dc-title">
      <h2 id="dc-title" className="flex items-center gap-2 text-sm font-extrabold"><Icon name="pin" className="h-5 w-5 text-brand" /> Check delivery to your PIN code</h2>
      <form onSubmit={(e) => { e.preventDefault(); void run(pin.trim(), true); }} className="mt-2 flex gap-2" noValidate>
        <label className="sr-only" htmlFor="dc-pin">PIN code</label>
        <input id="dc-pin" value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "").slice(0, 6)); setResult(null); }} inputMode="numeric" autoComplete="postal-code" placeholder="6-digit PIN code" className={`${inputCls} tnum`} />
        <button type="submit" disabled={busy} className="btn-outline shrink-0">{busy ? <Spinner /> : "Check"}</button>
      </form>
      <div aria-live="polite">
        {result && "error" in result && <p className="mt-2 text-xs font-semibold text-danger">{result.error}</p>}
        {result && !("error" in result) && (
          <p className={`mt-2 flex items-start gap-2 rounded-xl p-2.5 text-xs leading-relaxed ${good ? "bg-brand-50 text-brand-dark" : pending ? "bg-turmeric-50 text-turmeric-ink" : "bg-danger-50 text-danger"}`}>
            <Icon name={good ? "check" : pending ? "clock" : "close"} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <b>{result.message}</b>
              {good && result.estimate && <> Usual delivery: {result.estimate}.</>}
              {good && result.minOrderValue ? <> Minimum order {rupees(result.minOrderValue)}.</> : null}
              {good && !result.codAvailable && <> Cash on delivery is not available here.</>}
            </span>
          </p>
        )}
      </div>
    </section>
  );
}
