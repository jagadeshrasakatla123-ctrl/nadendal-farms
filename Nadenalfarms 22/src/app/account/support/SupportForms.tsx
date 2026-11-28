"use client";
import { useActionState, useEffect, useState } from "react";
import { openSupportRequest, replyToSupport } from "@/lib/actions/support";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";

// The forms on "My support requests". Both talk to src/lib/actions/support.ts.

type Topic = { id: string; label: string };
type OrderOption = { id: string; label: string };

export function NewRequestForm({ topics, orders, orderId, topic }: { topics: Topic[]; orders: OrderOption[]; orderId?: string; topic?: string }) {
  const [state, action] = useActionState(openSupportRequest, undefined);
  const [t, setT] = useState(topic && topics.some((x) => x.id === topic) ? topic : orderId ? "ORDER" : topics[0]?.id ?? "OTHER");
  const needsOrder = t === "REFUND";
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What is it about?">
          <select name="topic" value={t} onChange={(e) => setT(e.target.value)} className={inputCls}>
            {topics.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </Field>
        <Field label={needsOrder ? "Which order?" : "Order (optional)"} hint={orders.length === 0 ? "You have no orders yet" : undefined}>
          <select name="orderId" defaultValue={orderId ?? ""} required={needsOrder} className={inputCls}>
            <option value="">{needsOrder ? "Choose an order" : "Not about one order"}</option>
            {orders.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Your message" hint={needsOrder ? "Tell us which items and what went wrong. Our team checks it and replies here – refunds go to your wallet or back to your payment method." : undefined}>
        <textarea name="message" required minLength={10} maxLength={2000} rows={4} className={inputCls} placeholder="How can we help?" />
      </Field>
      <Notice state={state} />
      <SubmitButton pendingText="Sending…">Send request</SubmitButton>
    </form>
  );
}

export function ReplyForm({ id }: { id: string }) {
  const [state, action] = useActionState(replyToSupport, undefined);
  const [key, setKey] = useState(0);
  useEffect(() => { if (state?.ok) setKey((k) => k + 1); }, [state]);
  return (
    <form key={key} action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Add a message"><textarea name="message" required minLength={2} maxLength={2000} rows={3} className={inputCls} /></Field>
      <Notice state={state} />
      <SubmitButton pendingText="Sending…">Send</SubmitButton>
    </form>
  );
}
