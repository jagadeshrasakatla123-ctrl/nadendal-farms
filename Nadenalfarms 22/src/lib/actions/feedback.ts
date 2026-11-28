"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertLoggedIn } from "@/lib/auth";
import { allow, MINUTES } from "@/lib/ratelimit";
import { cleanRating, feedbackProblem, MAX_FEEDBACK_COMMENT, redactSecrets } from "@/lib/supportRules";
import type { FormState } from "./auth";

// CUSTOMER FEEDBACK (Phase 10) – one 1–5 star rating per delivered order, by the customer who placed it,
// within 30 days of delivery. They can change it in that time. Only the team sees it (Admin → Support → Feedback).

export async function saveFeedback(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertLoggedIn();
    if (!(await allow(`feedback:user:${user.id}`, 10, MINUTES(60)))) return { error: "Too many tries. Please wait a little." };
    const orderId = String(form.get("orderId") ?? "");
    const rating = cleanRating(form.get("rating"));
    if (!rating) return { error: "Please choose 1 to 5 stars." };
    const comment = redactSecrets(String(form.get("comment") ?? "").trim()).slice(0, MAX_FEEDBACK_COMMENT);
    const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, status: true, deliveredAt: true, customerId: true } });
    if (!o) return { error: "Order not found." };
    const problem = feedbackProblem(o, user.id);
    if (problem) return { error: problem };
    await db.feedback.upsert({
      where: { orderId: o.id },
      create: { orderId: o.id, customerId: user.id, rating, comment },
      update: { rating, comment },
    });
    revalidatePath(`/orders/${o.id}`);
    return { ok: "Thank you for your feedback!" };
  } catch (e) {
    return { error: e instanceof Error && /not allowed|log in/i.test(e.message) ? e.message : "Could not save your feedback. Please try again." };
  }
}
