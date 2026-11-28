"use client";
import { useActionState } from "react";
import { adminCancelOrder, adminMoveOrder, adminReassignDelivery, runReconcile } from "@/lib/actions/admin";
import { makeResetLink, refundOrderForm, sendPendingMessages } from "@/lib/actions/adminManage";
import { adminAddProduct, createStaff, staffResetLink } from "@/lib/actions/adminTeam";
import { ActionForm, Notice, SubmitButton, inputCls } from "@/components/ui";

// Small interactive admin controls (the admin page itself is rendered on the server).

export function ReconcileButton() {
  const [state, action] = useActionState(runReconcile, undefined);
  return (
    <form action={action} className="space-y-2">
      <SubmitButton className="btn-outline h-10 min-h-0 text-xs" pendingText="Checking with Razorpay…">Check stuck payments</SubmitButton>
      <Notice state={state} />
    </form>
  );
}

export function CancelOrderForm({ orderId }: { orderId: string }) {
  return (
    <ActionForm action={adminCancelOrder} className="flex flex-wrap items-center gap-1.5" okText="Cancelled and refunded">
      <input type="hidden" name="id" value={orderId} />
      <input name="reason" placeholder="Reason (optional)" maxLength={200} aria-label="Cancel reason" className={`${inputCls} h-9 min-h-0 w-40 py-1 text-xs`} />
      <SubmitButton className="btn-danger h-9 min-h-0 px-3 text-xs" pendingText="…" confirm="Cancel this order? Stock goes back and the customer is refunded to their wallet.">Cancel &amp; refund</SubmitButton>
    </ActionForm>
  );
}

export function ReassignForm({ orderId, current, partners, canRelease }: { orderId: string; current: string | null; partners: { id: string; name: string }[]; canRelease: boolean }) {
  return (
    <ActionForm action={adminReassignDelivery} className="flex flex-wrap items-center gap-1.5" okText="Updated">
      <input type="hidden" name="id" value={orderId} />
      <select name="deliveryBoyId" defaultValue={current ?? ""} required={!canRelease} aria-label="Delivery partner" className={`${inputCls} h-9 min-h-0 w-44 py-1 text-xs`}>
        <option value="">{canRelease ? "Back to “ready for dispatch”" : "Choose a delivery partner"}</option>
        {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">{current ? "Reassign" : "Assign"}</SubmitButton>
    </ActionForm>
  );
}

/** Sends the emails / SMS that are waiting (also done automatically after each change). */
export function SendPendingButton() {
  const [state, action] = useActionState(sendPendingMessages, undefined);
  return (
    <form action={action} className="space-y-2">
      <SubmitButton className="btn-outline h-10 min-h-0 text-xs" pendingText="Sending…">Send waiting messages</SubmitButton>
      <Notice state={state} />
    </form>
  );
}

/** Makes a one-time password-reset link to pass on to a person after checking who they are. */
export function ResetLinkForm({ userId, name }: { userId: string; name: string }) {
  const [state, action] = useActionState(makeResetLink, undefined);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="id" value={userId} />
      <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…" confirm={`Make a password-reset link for ${name}? Only share it with them after checking it's really them.`}>Reset link</SubmitButton>
      {state?.ok && <p className="max-w-xs break-all rounded-lg bg-brand-50 p-2 text-[11px] font-semibold text-brand-dark" role="status">{state.ok}</p>}
      {state?.error && <p className="text-xs font-semibold text-danger" role="alert">{state.error}</p>}
    </form>
  );
}

/** Admin refund (full or part) to the wallet or back to the UPI / card / bank. */
export function RefundForm({ orderId, max, canSource }: { orderId: string; max: number; canSource: boolean }) {
  return (
    <ActionForm action={refundOrderForm} className="flex flex-wrap items-center gap-1.5" okText="Refund saved">
      <input type="hidden" name="id" value={orderId} />
      <input name="amount" defaultValue={max} inputMode="numeric" aria-label="Refund amount" className={`${inputCls} tnum h-9 min-h-0 w-20 py-1 text-xs`} />
      <select name="destination" aria-label="Refund to" className={`${inputCls} h-9 min-h-0 w-36 py-1 text-xs`} defaultValue="WALLET">
        <option value="WALLET">to wallet (instant)</option>
        {canSource && <option value="SOURCE">to UPI / card / bank</option>}
      </select>
      <input name="reason" placeholder="Reason" maxLength={200} aria-label="Refund reason" className={`${inputCls} h-9 min-h-0 w-32 py-1 text-xs`} />
      <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…" confirm="Refund this amount to the customer?">Refund</SubmitButton>
    </ActionForm>
  );
}

/** Move an order one allowed step (only the steps the admin may make from where the order is). */
export function MoveOrderForm({ orderId, options }: { orderId: string; options: { to: string; label: string }[] }) {
  if (options.length === 0) return null;
  return (
    <ActionForm action={adminMoveOrder} className="flex flex-wrap items-center gap-1.5" okText="Updated">
      <input type="hidden" name="id" value={orderId} />
      <select name="to" aria-label="Next step" className={`${inputCls} h-9 min-h-0 w-44 py-1 text-xs`}>
        {options.map((o) => <option key={o.to} value={o.to}>{o.label}</option>)}
      </select>
      <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">Move</SubmitButton>
    </ActionForm>
  );
}

/** Add a real product for a farmer (collapsed until opened). */
export function AddProductForm({ farmers, categories }: { farmers: { id: string; name: string }[]; categories: { id: string; name: string; status: string }[] }) {
  const [state, action] = useActionState(adminAddProduct, undefined);
  const small = `${inputCls} h-10 min-h-0 py-1 text-sm`;
  return (
    <details className="card p-4" open={!!state?.error}>
      <summary className="cursor-pointer font-extrabold text-brand">+ Add a product for a farmer</summary>
      {farmers.length === 0 ? <p className="mt-2 text-sm text-muted">No farmers have signed up yet.</p> : (
        <form action={action} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select name="farmerId" required aria-label="Farmer" className={small}><option value="">Farmer…</option>{farmers.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <select name="category" required aria-label="Category" className={small}><option value="">Category…</option>{categories.filter((c) => c.status === "ACTIVE").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <input name="name" required placeholder="Name, e.g. Tomatoes" aria-label="Name" className={small} />
          <input name="unit" required placeholder="Unit, e.g. 500 g" aria-label="Unit" className={small} />
          <input name="price" required inputMode="numeric" placeholder="Price ₹" aria-label="Price" className={small} />
          <input name="mrp" inputMode="numeric" placeholder="MRP ₹ (optional)" aria-label="MRP" className={small} />
          <input name="stock" inputMode="numeric" placeholder="Stock (0)" aria-label="Stock" className={small} />
          <select name="availability" aria-label="Availability" className={small} defaultValue="AVAILABLE"><option value="AVAILABLE">Available</option><option value="COMING_SOON">Coming soon</option><option value="UNAVAILABLE">Temporarily unavailable</option></select>
          <input name="description" placeholder="Description (optional)" aria-label="Description" className={`${small} sm:col-span-2 lg:col-span-3`} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="organic" className="h-4 w-4 accent-[#476E19]" /> Organic</label>
          <div className="sm:col-span-2 lg:col-span-4"><Notice state={state} /></div>
          <SubmitButton className="btn-primary h-10 min-h-0 sm:col-span-2 lg:col-span-1" pendingText="Adding…">Add product</SubmitButton>
        </form>
      )}
    </details>
  );
}

/** Owner: add a staff login with chosen permissions; shows the one-time password link. */
export function StaffCreateForm({ permissions }: { permissions: [string, string][] }) {
  const [state, action] = useActionState(createStaff, undefined);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="name" required placeholder="Name" aria-label="Name" className={inputCls} />
        <input name="phone" required type="tel" inputMode="numeric" placeholder="Mobile number (their login)" aria-label="Mobile number" className={inputCls} />
      </div>
      <fieldset className="grid gap-1.5 sm:grid-cols-2"><legend className="mb-1 text-sm font-bold">May use</legend>
        {permissions.map(([k, label]) => <label key={k} className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="permissions" value={k} className="h-4 w-4 accent-[#476E19]" /> {label}</label>)}
      </fieldset>
      {state?.ok ? <p role="status" className="break-all rounded-xl bg-brand-50 p-3 text-sm font-semibold text-brand-dark">{state.ok}</p> : <Notice state={state} />}
      <SubmitButton className="btn-primary h-11 min-h-0" pendingText="Adding…">Add team member</SubmitButton>
    </form>
  );
}

export function StaffLinkForm({ userId }: { userId: string }) {
  const [state, action] = useActionState(staffResetLink, undefined);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="id" value={userId} />
      <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">Password link</SubmitButton>
      {state?.ok && <p className="max-w-xs break-all rounded-lg bg-brand-50 p-2 text-[11px] font-semibold text-brand-dark" role="status">{state.ok}</p>}
      {state?.error && <p className="text-xs font-semibold text-danger" role="alert">{state.error}</p>}
    </form>
  );
}
