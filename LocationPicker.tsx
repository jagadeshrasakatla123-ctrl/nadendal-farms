"use client";
// LOCATION PICKER – opened from "Deliver to" in the header.
// Logged-in customers can tap a saved address (read from /api/me); anyone can type a PIN code.
// After choosing, the server says whether we deliver there (the admin's delivery PIN codes).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCatalog } from "@/context/CatalogContext";
import { isPinCode, useLocation } from "@/context/LocationContext";
import { useToast } from "@/context/ToastContext";
import type { SavedAddress } from "@/lib/types";
import { checkPin } from "@/lib/pinCheck";
import { Icon, inputCls } from "@/components/kit";
import Sheet from "./Sheet";

export default function LocationPicker() {
  const { location, setLocation, pickerOpen, closePicker } = useLocation();
  const { user } = useCatalog();
  const toast = useToast();
  const [pin, setPin] = useState("");
  const [touched, setTouched] = useState(false);
  const [addresses, setAddresses] = useState<SavedAddress[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  // Reset the form each time the picker opens (only then – the page refreshes its data every few
  // seconds and that must not wipe what the person is typing).
  useEffect(() => {
    if (!pickerOpen) return;
    setPin(location?.pin ?? "");
    setTouched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerOpen]);

  // Load saved addresses for logged-in customers when the picker opens.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!pickerOpen || !userId) return;
    let cancelled = false;
    setLoadError(false);
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (!cancelled) setAddresses(Array.isArray(d?.addresses) ? d.addresses : []); })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [pickerOpen, userId]);

  const valid = isPinCode(pin);
  // Tell the person straight away whether we deliver there (answer from the server).
  const announce = async (p: string, prefix: string) => {
    const r = await checkPin(p);
    if ("error" in r) return toast.show(`${prefix}. ${r.error}`);
    toast.show(r.mode === "LISTED" ? (r.serviceable ? `${prefix} – we deliver here.` : `${prefix} – sorry, we don't deliver here yet.`) : `${prefix}. Delivery areas are still being set up.`);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setLocation({ pin: pin.trim() });
    closePicker();
    void announce(pin.trim(), `Delivery PIN set to ${pin.trim()}`);
  };
  const pick = (a: SavedAddress) => {
    setLocation({ pin: a.pin, town: a.city, label: a.label });
    closePicker();
    void announce(a.pin, `Delivering to ${a.label} · ${a.pin}`);
  };

  return (
    <Sheet open={pickerOpen} onClose={closePicker} title="Choose delivery location" labelId="location-title">
      {user && (
        <div className="mb-5">
          <p className="mb-2 text-sm font-bold">Your saved addresses</p>
          {loadError ? (
            <p className="text-sm text-danger">Could not load your addresses. Check your internet and try again.</p>
          ) : addresses === null ? (
            <div className="space-y-2" aria-busy="true"><div className="skeleton h-14" /><div className="skeleton h-14" /></div>
          ) : addresses.length === 0 ? (
            <p className="text-sm text-muted">No saved addresses yet. <Link href="/account/addresses" onClick={closePicker} className="font-bold text-brand underline">Add one</Link></p>
          ) : (
            <ul className="space-y-2">
              {addresses.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => pick(a)}
                    className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition hover:border-brand ${location?.pin === a.pin && location?.label === a.label ? "border-brand bg-brand-50" : "border-line"}`}>
                    <Icon name="pin" className="h-5 w-5 shrink-0 text-brand" />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{a.label}{a.isDefault && <span className="ml-1.5 text-xs font-semibold text-muted">· default</span>}</span>
                      <span className="block truncate text-xs text-muted">{a.house}, {a.area}, {a.city} – {a.pin}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <form onSubmit={save} noValidate className="space-y-3">
        <label className="block text-sm">
          <span className="mb-1.5 block font-bold">{user ? "Or enter a PIN code" : "Enter your PIN code"}</span>
          <span className="flex gap-2">
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="6-digit PIN code"
              aria-invalid={touched && !valid}
              aria-describedby="pin-help"
              autoFocus={!user}
              className={inputCls}
            />
            <button type="submit" className="btn-primary shrink-0">Use PIN</button>
          </span>
          {touched && !valid && <span role="alert" className="mt-1 block text-xs font-semibold text-danger">Enter a valid 6-digit PIN code.</span>}
        </label>
        <p id="pin-help" className="flex items-start gap-2 rounded-xl bg-page p-3 text-xs leading-relaxed text-muted">
          <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
          <span>We&apos;ll tell you whether we deliver to this PIN code. Your full address is chosen at checkout.</span>
        </p>
        {location && (
          <button type="button" onClick={() => { setLocation(null); closePicker(); }} className="btn-ghost w-full text-danger">
            Clear saved location
          </button>
        )}
      </form>
    </Sheet>
  );
}
