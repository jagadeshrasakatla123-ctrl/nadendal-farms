"use client";
import { useActionState, useEffect, useState } from "react";
import { submitEnquiry } from "@/lib/actions/enquiry";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";

// CONTACT FORM – saved in the database and shown to the admin (Admin panel → Support).
// Signed-in customers can also open requests about a specific order on /account/support.
const TOPICS = [
  { id: "ORDER", label: "An order" },
  { id: "COMPLAINT", label: "A complaint" },
  { id: "FARMER", label: "Selling as a farmer" },
  { id: "DELIVERY", label: "Delivering with us" },
  { id: "BULK", label: "Bulk / shop order" },
  { id: "OTHER", label: "Something else" },
];

export default function ContactForm({ name = "", phone = "" }: { name?: string; phone?: string }) {
  const [state, action] = useActionState(submitEnquiry, undefined);
  const [key, setKey] = useState(0);
  useEffect(() => { if (state?.ok) setKey((k) => k + 1); }, [state]);

  return (
    <form key={key} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name"><input name="name" defaultValue={name} required minLength={2} maxLength={80} autoComplete="name" className={inputCls} /></Field>
        <Field label="Topic">
          <select name="topic" defaultValue="ORDER" className={inputCls}>{TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
        </Field>
        <Field label="Mobile number"><input name="phone" defaultValue={phone} inputMode="tel" autoComplete="tel" className={inputCls} /></Field>
        <Field label="Email" hint="Phone or email – at least one"><input name="email" type="email" autoComplete="email" className={inputCls} /></Field>
      </div>
      <Field label="Message"><textarea name="message" required minLength={10} maxLength={2000} rows={4} className={inputCls} placeholder="How can we help?" /></Field>
      {/* Spam trap: hidden from people, bots fill it in */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <Notice state={state} />
      <SubmitButton pendingText="Sending…">Send message</SubmitButton>
    </form>
  );
}
