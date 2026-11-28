"use client";
import { useActionState, useState } from "react";
import { saveFeedback } from "@/lib/actions/feedback";
import { Notice, SubmitButton, inputCls } from "@/components/ui";

// "How was this order?" – 1 to 5 stars and an optional comment, on a delivered order's page.
export default function FeedbackForm({ orderId, rating = 0, comment = "" }: { orderId: string; rating?: number; comment?: string }) {
  const [state, action] = useActionState(saveFeedback, undefined);
  const [stars, setStars] = useState(rating);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset>
        <legend className="mb-1 text-sm font-bold">{rating ? "Your rating (you can change it)" : "How was this order?"}</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
              <span aria-label={`${n} star${n === 1 ? "" : "s"}`} className={`flex h-11 w-11 items-center justify-center rounded-xl border text-2xl ${n <= stars ? "border-turmeric bg-turmeric-50 text-turmeric-ink" : "border-line text-line"}`}>★</span>
            </label>
          ))}
        </div>
      </fieldset>
      <textarea name="comment" defaultValue={comment} maxLength={600} rows={2} placeholder="Anything to tell us? (optional)" aria-label="Comment" className={inputCls} />
      <Notice state={state} />
      <SubmitButton pendingText="Saving…" disabled={stars === 0}>{rating ? "Update rating" : "Send rating"}</SubmitButton>
    </form>
  );
}
