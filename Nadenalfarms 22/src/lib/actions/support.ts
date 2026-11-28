"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertLoggedIn } from "@/lib/auth";
import { assertPermission } from "@/lib/staff";
import { customerReply, openRequest, setRequestStatus, SupportError, teamReply } from "@/lib/support";
import type { FormState } from "./auth";

// SUPPORT BUTTONS (Phase 10). Customers: open a request, reply. Team ("messages" permission): reply, change status.
// The rules and database work are in src/lib/support.ts.

const message = (e: unknown, fallback: string) => (e instanceof SupportError ? e.message : fallback);

/** Customer: "Send request" on /account/support. Opens the new request's page when saved. */
export async function openSupportRequest(_prev: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const user = await assertLoggedIn();
    const e = await openRequest(user, { topic: form.get("topic"), orderId: form.get("orderId"), message: form.get("message") });
    id = e.id;
  } catch (e) {
    return { error: message(e, "Could not send your request. Please try again.") };
  }
  revalidatePath("/account/support");
  redirect(`/account/support/${id}?sent=1`);
}

/** Customer: add a message to their own request. */
export async function replyToSupport(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertLoggedIn();
    const id = await customerReply(user, String(form.get("id") ?? ""), form.get("message"));
    revalidatePath(`/account/support/${id}`);
    return { ok: "Sent. Our team will reply here." };
  } catch (e) {
    return { error: message(e, "Could not send. Please try again.") };
  }
}

/** Team: reply (and choose the next status). */
export async function teamSupportReply(form: FormData) {
  const me = await assertPermission("messages");
  try {
    await teamReply(me, String(form.get("id") ?? ""), form.get("message"), form.get("status"));
  } catch (e) {
    throw new Error(message(e, "Could not send the reply."));
  }
  revalidatePath("/admin");
}

/** Team: change the status only. */
export async function setEnquiryStatus(form: FormData) {
  const me = await assertPermission("messages");
  try {
    await setRequestStatus(me, String(form.get("id") ?? ""), String(form.get("status") ?? ""));
  } catch (e) {
    throw new Error(message(e, "Could not change the status."));
  }
  revalidatePath("/admin");
}
