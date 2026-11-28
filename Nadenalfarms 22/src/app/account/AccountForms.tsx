"use client";
import { useActionState, useState } from "react";
import { changePassword, deleteMyAccount, updateProfile } from "@/lib/actions/account";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";
import { MIN_PASSWORD } from "@/lib/validate";

// The editable parts of the Account page. Each form talks to src/lib/actions/account.ts.
// Saved addresses use the shared address book (src/components/AddressBook.tsx).

export function ProfileForm({ name, email }: { name: string; email: string | null }) {
  const [state, action] = useActionState(updateProfile, undefined);
  const [n, setN] = useState(name);
  const [e, setE] = useState(email ?? "");
  return (
    <form action={action} className="space-y-3">
      <Field label="Name"><input name="name" value={n} onChange={(x) => setN(x.target.value)} required minLength={2} maxLength={60} autoComplete="name" className={inputCls} /></Field>
      <Field label="Email" hint="Optional – for order updates later"><input name="email" type="email" value={e} onChange={(x) => setE(x.target.value)} autoComplete="email" className={inputCls} /></Field>
      <Notice state={state} />
      <SubmitButton pendingText="Saving…">Save profile</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="space-y-3">
      <Field label="Current password"><input name="current" type="password" required autoComplete="current-password" className={inputCls} /></Field>
      <Field label="New password" hint={`At least ${MIN_PASSWORD} characters, not only numbers`}><input name="next" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" className={inputCls} /></Field>
      <Field label="New password again"><input name="confirm" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" className={inputCls} /></Field>
      <Notice state={state} />
      <SubmitButton pendingText="Changing…">Change password</SubmitButton>
    </form>
  );
}

/** "Delete my account" – password + the word DELETE. Shown only when nothing blocks it (open orders, wallet money…). */
export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteMyAccount, undefined);
  const [typed, setTyped] = useState("");
  return (
    <form action={action} className="space-y-3">
      <Field label="Your password"><input name="password" type="password" required autoComplete="current-password" className={inputCls} /></Field>
      <Field label="Type DELETE to confirm"><input name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} required autoComplete="off" className={inputCls} /></Field>
      <Notice state={state} />
      <SubmitButton className="btn-danger" pendingText="Deleting…" disabled={typed.trim().toUpperCase() !== "DELETE"}>Delete my account</SubmitButton>
    </form>
  );
}
