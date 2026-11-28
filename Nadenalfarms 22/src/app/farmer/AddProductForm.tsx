"use client";
import { useActionState, useEffect, useState } from "react";
import { addProduct } from "@/lib/actions/farmer";
import PhotoInput from "@/components/PhotoInput";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";
import { Icon } from "@/components/kit";

// ADD A NEW PRODUCT (farmer panel). The server checks every value again (src/lib/actions/farmer.ts).
export default function AddProductForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(addProduct, undefined);
  const [formKey, setFormKey] = useState(0);

  // After a product is added, start a fresh empty form (keeps the success message).
  useEffect(() => { if (state?.ok) setFormKey((k) => k + 1); }, [state]);

  if (!open) {
    return (
      <div className="space-y-2">
        <button type="button" onClick={() => setOpen(true)} className="btn-primary"><Icon name="plus" className="h-5 w-5" /> Add new product</button>
        {state?.ok && <Notice state={state} />}
      </div>
    );
  }

  return (
    <form key={formKey} action={action} className="card space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="h-section">Add a new product</h2>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost h-10 min-h-0 text-xs">Close</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Product name"><input name="name" required minLength={2} className={inputCls} placeholder="e.g. Fresh Okra" /></Field>
        <Field label="Category">
          <select name="category" className={inputCls} defaultValue={categories[0]?.id}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Unit"><input name="unit" required className={inputCls} placeholder="500 g / 1 kg / 1 dozen" /></Field>
        <Field label="Selling price (₹)"><input name="price" type="number" inputMode="numeric" min={1} required className={inputCls} /></Field>
        <Field label="MRP (₹)" hint="Leave empty if same as the price"><input name="mrp" type="number" inputMode="numeric" min={1} className={inputCls} /></Field>
        <Field label="Stock available"><input name="stock" type="number" inputMode="numeric" min={0} required className={inputCls} /></Field>
        <Field label="Availability" hint="Coming soon / unavailable products are shown but can't be bought">
          <select name="availability" defaultValue={"AVAILABLE"} className={inputCls}>
            <option value="AVAILABLE">Available</option>
            <option value="COMING_SOON">Coming soon</option>
            <option value="UNAVAILABLE">Temporarily unavailable</option>
          </select>
        </Field>
      </div>
      <Field label="Description" hint="Optional – in your own words: variety, how it is grown, how to store it (max 3000 characters)">
        <textarea name="description" rows={3} maxLength={3000} className={inputCls} />
      </Field>
      <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" name="organic" className="h-5 w-5 accent-[#476E19]" /> Organic</label>
      <PhotoInput label="Photo of today's harvest" />
      <Notice state={state} />
      <SubmitButton pendingText="Adding product…">Add product</SubmitButton>
    </form>
  );
}
