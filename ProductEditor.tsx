"use client";
import { useActionState, useEffect, useState } from "react";
import { toggleProduct, updateProduct, updateStock } from "@/lib/actions/farmer";
import { rupees } from "@/lib/rules";
import StockBadge from "./StockBadge";
import ProductImage from "./ProductImage";
import PhotoInput from "./PhotoInput";
import { ActionForm, Field, Notice, SubmitButton, inputCls } from "./ui";

export interface EditableProduct {
  id: string; name: string; category: string; price: number; mrp: number; unit: string;
  stock: number; organic: boolean; isActive: boolean; imageUrl: string | null; emoji: string;
  description: string; availability: string; slug: string;
  farmName?: string;
  // Pre-order (book before harvest) – see src/lib/preorderRules.ts
  preorderEnabled?: boolean; preorderAvailableFrom?: Date | string | null; preorderLimit?: number | null; preorderNote?: string;
}

const dateValue = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

// ONE PRODUCT in the farmer / admin panel:
// quick stock update, ON / OFF switch, and the full edit form (name, price, photo…).
// Problems show as a small message here instead of an error page.
export default function ProductEditor({ p, categories }: { p: EditableProduct; categories: { id: string; name: string }[] }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(updateProduct, undefined);

  useEffect(() => { if (state?.ok) setEditing(false); }, [state]);

  return (
    <div className={`card p-3 sm:p-4 ${p.isActive ? "" : "border-dashed bg-[#FAFAF8]"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <ProductImage src={p.imageUrl} alt={p.name} emoji={p.emoji} dim={!p.isActive} sizes="64px" className="h-16 w-16 shrink-0 rounded-xl text-3xl" />
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate font-bold">{p.name}</p>
          <p className="tnum text-xs text-muted">{rupees(p.price)} / {p.unit}{p.farmName && ` · ${p.farmName}`}</p>
          <p className={`text-xs font-bold ${p.isActive ? "text-brand-dark" : "text-muted"}`}>
            {p.isActive ? "ON – customers can buy" : "OFF – hidden from the shop"}
          </p>
          {p.isActive && <div className="mt-1"><StockBadge product={p} variant="text" /></div>}
        </div>

        <ActionForm action={updateStock} className="flex items-center gap-1.5" okText="Stock saved">
          <input type="hidden" name="id" value={p.id} />
          <label className="sr-only" htmlFor={`stock-${p.id}`}>Stock for {p.name}</label>
          <input id={`stock-${p.id}`} key={p.stock} name="stock" type="number" inputMode="numeric" min={0} max={100000} defaultValue={p.stock} className={`${inputCls} tnum w-24`} />
          <SubmitButton className="btn-primary h-[46px] min-h-0 px-3 text-xs" pendingText="Saving">Update stock</SubmitButton>
        </ActionForm>

        <ActionForm action={toggleProduct}>
          <input type="hidden" name="id" value={p.id} />
          <SubmitButton
            className={`h-[46px] min-w-[72px] rounded-xl px-4 text-xs font-extrabold ${p.isActive ? "bg-brand text-white" : "bg-line text-ink"}`}
            pendingText="…"
            confirm={p.isActive ? `Switch OFF ${p.name}? Customers will not see it until you switch it ON again.` : undefined}
          >
            <span aria-hidden="true">{p.isActive ? "● ON" : "○ OFF"}</span>
            <span className="sr-only">{p.isActive ? `Switch off ${p.name}` : `Switch on ${p.name}`}</span>
          </SubmitButton>
        </ActionForm>

        <button type="button" onClick={() => setEditing((v) => !v)} aria-expanded={editing} className="btn-ghost h-[46px] min-h-0 text-xs text-brand">
          {editing ? "Close" : "Edit"}
        </button>
      </div>

      {!editing && state?.ok && <div className="mt-2"><Notice state={state} /></div>}

      {editing && (
        <form action={action} className="mt-4 space-y-3 border-t border-line pt-4">
          <input type="hidden" name="id" value={p.id} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Name"><input name="name" defaultValue={p.name} required className={inputCls} /></Field>
            <Field label="Category">
              <select name="category" defaultValue={p.category} className={inputCls}>
                {!categories.some((c) => c.id === p.category) && <option value={p.category}>{p.category} (not open)</option>}
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Unit"><input name="unit" defaultValue={p.unit} required className={inputCls} /></Field>
            <Field label="Price (₹)"><input name="price" type="number" inputMode="numeric" min={1} defaultValue={p.price} className={inputCls} /></Field>
            <Field label="MRP (₹)"><input name="mrp" type="number" inputMode="numeric" min={1} defaultValue={p.mrp} className={inputCls} /></Field>
            <Field label="Stock"><input name="stock" type="number" inputMode="numeric" min={0} defaultValue={p.stock} className={inputCls} /></Field>
            <Field label="Availability" hint="Coming soon / unavailable products are shown but can't be bought">
          <select name="availability" defaultValue={p.availability} className={inputCls}>
            <option value="AVAILABLE">Available</option>
            <option value="COMING_SOON">Coming soon</option>
            <option value="UNAVAILABLE">Temporarily unavailable</option>
          </select>
        </Field>
          </div>
          <Field label="Description" hint="Optional – max 3000 characters">
            <textarea name="description" rows={3} maxLength={3000} defaultValue={p.description} className={inputCls} />
          </Field>
          <fieldset className="space-y-2 rounded-xl border border-dashed border-turmeric bg-turmeric-50/50 p-3">
            <input type="hidden" name="preorderForm" value="1" />
            <legend className="px-1 text-sm font-extrabold text-turmeric-ink">Pre-order (book before harvest)</legend>
            <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" name="preorderEnabled" defaultChecked={!!p.preorderEnabled} className="h-5 w-5 accent-[#476E19]" /> Open for pre-order – customers pay a 20% advance to book, the rest on delivery</label>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Expected harvest date" hint="Optional"><input name="preorderAvailableFrom" type="date" defaultValue={dateValue(p.preorderAvailableFrom)} className={inputCls} /></Field>
              <Field label="Booking limit (units)" hint="Empty = no limit"><input name="preorderLimit" type="number" inputMode="numeric" min={1} defaultValue={p.preorderLimit ?? ""} className={inputCls} /></Field>
              <Field label="Note for customers" hint="Optional, max 200"><input name="preorderNote" maxLength={200} defaultValue={p.preorderNote ?? ""} placeholder="e.g. Mango harvest starts in April" className={inputCls} /></Field>
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-x-6">
            <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" name="organic" defaultChecked={p.organic} className="h-5 w-5 accent-[#476E19]" /> Organic</label>
            <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" name="harvestedToday" className="h-5 w-5 accent-[#476E19]" /> Harvested today</label>
          </div>
          <PhotoInput current={p.imageUrl} label="Photo (leave as is to keep the current one)" />
          <Notice state={state} />
          <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
        </form>
      )}
    </div>
  );
}
