"use client";
// ADDRESS BOOK – list, add, edit, delete, set default, and (at checkout) select a delivery address.
// Used on /account/addresses (mode "manage") and in the checkout (mode "select").
// Every change goes to the server (src/lib/actions/account.ts), which checks every field again.
import { useEffect, useRef, useState } from "react";
import { makeDefaultAddress, removeAddress, saveAddress } from "@/lib/actions/account";
import { ADDRESS_LABELS, checkAddressInput, cleanMobile, formatAddress, INDIAN_STATES, type AddressErrors, type AddressFields } from "@/lib/checkoutRules";
import { Field, Message, Spinner, inputCls } from "@/components/ui";
import { Icon } from "@/components/kit";
import { useToast } from "@/context/ToastContext";
import type { SavedAddress } from "@/lib/types";

const MAX = 10;
const empty = (name: string, phone: string, pin = ""): AddressFields => ({ label: "Home", name, phone, house: "", street: "", area: "", landmark: "", city: "", state: "", pin, instructions: "" });

export default function AddressBook({ initial, mode, selectedId, onSelect, onChange, defaultName, defaultPhone, defaultPin }: {
  initial: SavedAddress[];
  mode: "manage" | "select";
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onChange?: (addresses: SavedAddress[]) => void;
  defaultName: string;
  defaultPhone: string;
  defaultPin?: string;
}) {
  const toast = useToast();
  const [list, setList] = useState(initial);
  const [editing, setEditing] = useState<SavedAddress | "new" | null>(initial.length === 0 ? "new" : null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = (next: SavedAddress[]) => { setList(next); onChange?.(next); };

  const del = async (a: SavedAddress) => {
    if (!window.confirm(`Delete the "${a.label}" address?`)) return;
    setBusyId(a.id); setError(null);
    const r = await removeAddress(a.id).catch(() => null);
    setBusyId(null);
    if (!r || !r.ok) return setError(r?.error ?? "Could not delete. Check your internet and try again.");
    update(r.addresses);
    toast.show(r.message);
    if (r.addresses.length === 0) setEditing("new");
  };
  const makeDefault = async (a: SavedAddress) => {
    setBusyId(a.id); setError(null);
    const r = await makeDefaultAddress(a.id).catch(() => null);
    setBusyId(null);
    if (!r || !r.ok) return setError(r?.error ?? "Could not change the default. Try again.");
    update(r.addresses);
    toast.show(r.message);
  };

  return (
    <div className="space-y-3">
      {error && <Message kind="error">{error}</Message>}
      {list.length > 0 && (
        <ul className="space-y-2" role={mode === "select" ? "radiogroup" : undefined} aria-label={mode === "select" ? "Delivery address" : "Saved addresses"}>
          {list.map((a) => {
            const selected = mode === "select" && selectedId === a.id;
            return (
              <li key={a.id} className={`rounded-2xl border p-3.5 transition ${selected ? "border-brand bg-brand-50/70 ring-1 ring-brand" : a.isDefault && mode === "manage" ? "border-brand/60" : "border-line"}`}>
                <div className="flex items-start gap-3">
                  {mode === "select" && (
                    <input type="radio" name="address" checked={selected} onChange={() => onSelect?.(a.id)} aria-label={`Deliver to ${a.label}: ${formatAddress(a)}`}
                      className="mt-1 h-5 w-5 shrink-0 accent-[#476E19]" />
                  )}
                  <button type="button" disabled={mode !== "select"} onClick={() => onSelect?.(a.id)} className="min-w-0 flex-1 text-left text-sm disabled:cursor-default" tabIndex={-1}>
                    <p className="flex flex-wrap items-center gap-2 font-extrabold">
                      <Icon name={a.label === "Work" ? "store" : "home"} className="h-4 w-4 text-brand" />
                      {a.label}
                      {a.isDefault && <span className="chip bg-brand py-0.5 text-[11px] text-white">Default</span>}
                    </p>
                    <p className="mt-1 font-semibold">{a.name} · <span className="tnum">{a.phone}</span></p>
                    <p className="text-muted">{formatAddress(a)}</p>
                    {a.instructions && <p className="mt-1 text-xs text-muted"><b className="text-ink">Note for delivery:</b> {a.instructions}</p>}
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1 border-t border-line/70 pt-2">
                  <button type="button" onClick={() => setEditing(a)} disabled={busyId === a.id} className="btn-ghost h-9 min-h-0 px-3 text-xs text-brand">Edit</button>
                  {!a.isDefault && <button type="button" onClick={() => makeDefault(a)} disabled={busyId === a.id} className="btn-ghost h-9 min-h-0 px-3 text-xs text-brand">Make default</button>}
                  <button type="button" onClick={() => del(a)} disabled={busyId === a.id} className="btn-ghost h-9 min-h-0 px-3 text-xs text-danger">
                    {busyId === a.id ? <Spinner /> : "Delete"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing ? (
        <AddressForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? empty(defaultName, defaultPhone, defaultPin) : editing}
          id={editing === "new" ? null : editing.id}
          canCancel={list.length > 0}
          onCancel={() => setEditing(null)}
          onSaved={(addresses, savedId, message) => {
            update(addresses);
            setEditing(null);
            toast.show(message);
            if (savedId && mode === "select") onSelect?.(savedId);
          }}
        />
      ) : (
        list.length < MAX ? (
          <button type="button" onClick={() => setEditing("new")} className="btn-outline w-full sm:w-auto"><Icon name="plus" className="h-4 w-4" /> Add a new address</button>
        ) : <p className="text-xs text-muted">You have saved {MAX} addresses, the most allowed. Delete one to add another.</p>
      )}
    </div>
  );
}

/** The form for one address. Checks each field as you go; the server checks again when saving. */
export function AddressForm({ initial, id, canCancel, onCancel, onSaved }: {
  initial: AddressFields; id: string | null; canCancel: boolean; onCancel: () => void;
  onSaved: (addresses: SavedAddress[], savedId: string | undefined, message: string) => void;
}) {
  const [v, setV] = useState<AddressFields>(initial);
  const [makeDefault, setMakeDefault] = useState(false);
  const [touched, setTouched] = useState(false);
  const [serverErrors, setServerErrors] = useState<AddressErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);

  const check = checkAddressInput(v as unknown as Record<string, unknown>);
  // The server's message wins for a field, but only while it is set (typing in a field clears it).
  const errors: AddressErrors = { ...(check.ok ? {} : check.errors) };
  for (const [k, m] of Object.entries(serverErrors)) if (m) errors[k as keyof AddressFields] = m;
  const err = (k: keyof AddressFields) => (touched ? errors[k] ?? null : null);
  const set = (k: keyof AddressFields, value: string) => { setV((x) => ({ ...x, [k]: value })); setServerErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true); setError(null);
    if (!check.ok) {
      setError("Please check the highlighted fields.");
      return;
    }
    setSaving(true);
    const r = await saveAddress({ ...check.value, id, makeDefault }).catch(() => null);
    setSaving(false);
    if (!r) return setError("Could not save. Check your internet and try again.");
    if (!r.ok) { setServerErrors(r.errors ?? {}); return setError(r.error); }
    onSaved(r.addresses, r.savedId, r.message);
  };

  return (
    <form onSubmit={submit} noValidate className="animate-fade-in space-y-3 rounded-2xl border border-line bg-page/60 p-3.5 sm:p-4" aria-label={id ? "Edit address" : "New address"}>
      <p className="font-extrabold">{id ? "Edit address" : "New delivery address"}</p>
      <fieldset>
        <legend className="mb-1.5 text-sm font-bold">Save as</legend>
        <div className="flex gap-2">
          {ADDRESS_LABELS.map((l) => (
            <label key={l} className={`flex min-h-[40px] cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${v.label === l ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
              <input type="radio" name="label" value={l} checked={v.label === l} onChange={() => set("label", l)} className="sr-only" />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Receiver's name" error={err("name")}>
          <input ref={first} value={v.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={60} aria-invalid={!!err("name")} className={inputCls} />
        </Field>
        <Field label="Mobile number" hint="The delivery partner calls this number" error={err("phone")}>
          <input value={v.phone} onChange={(e) => set("phone", e.target.value.replace(/[^\d+ ]/g, "").slice(0, 15))} onBlur={() => { const m = cleanMobile(v.phone); if (m) set("phone", m); }}
            inputMode="tel" autoComplete="tel" aria-invalid={!!err("phone")} className={`${inputCls} tnum`} />
        </Field>
        <Field label="House / flat no., building" error={err("house")}>
          <input value={v.house} onChange={(e) => set("house", e.target.value)} autoComplete="address-line1" maxLength={80} placeholder="e.g. 12-3-45, Sai Residency" aria-invalid={!!err("house")} className={inputCls} />
        </Field>
        <Field label="Street / road" error={err("street")}>
          <input value={v.street} onChange={(e) => set("street", e.target.value)} autoComplete="address-line2" maxLength={120} aria-invalid={!!err("street")} className={inputCls} />
        </Field>
        <Field label="Area / locality / village" error={err("area")}>
          <input value={v.area} onChange={(e) => set("area", e.target.value)} autoComplete="address-level3" maxLength={120} aria-invalid={!!err("area")} className={inputCls} />
        </Field>
        <Field label="Landmark (optional)" error={err("landmark")}>
          <input value={v.landmark} onChange={(e) => set("landmark", e.target.value)} maxLength={120} placeholder="e.g. near the bus stand" aria-invalid={!!err("landmark")} className={inputCls} />
        </Field>
        <Field label="Town / city" error={err("city")}>
          <input value={v.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" maxLength={60} aria-invalid={!!err("city")} className={inputCls} />
        </Field>
        <Field label="State" error={err("state")}>
          <select value={v.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" aria-invalid={!!err("state")} className={inputCls}>
            <option value="">Choose…</option>
            {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="PIN code" error={err("pin")}>
          <input value={v.pin} onChange={(e) => set("pin", e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="postal-code" placeholder="6 digits" aria-invalid={!!err("pin")} className={`${inputCls} tnum`} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Delivery instructions (optional)" hint="e.g. Call before coming, leave with the security guard" error={err("instructions")}>
            <textarea value={v.instructions} onChange={(e) => set("instructions", e.target.value)} rows={2} maxLength={200} aria-invalid={!!err("instructions")} className={inputCls} />
          </Field>
        </div>
      </div>
      <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={makeDefault} onChange={(e) => setMakeDefault(e.target.checked)} className="h-5 w-5 accent-[#476E19]" />
        Make this my default address
      </label>
      {error && <Message kind="error">{error}</Message>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="btn-primary h-11 min-w-[150px]">{saving ? <><Spinner /> Saving…</> : id ? "Save changes" : "Save address"}</button>
        {canCancel && <button type="button" onClick={onCancel} className="btn-ghost h-11">Cancel</button>}
      </div>
    </form>
  );
}
