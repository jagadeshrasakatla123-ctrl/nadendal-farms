"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { endAllSessions } from "@/lib/auth";
import { assertPermission, logAdmin, teamActor, type OwnerOnly, type Permission } from "@/lib/staff";
import { assignDelivery, cancelOrderInternal, moveOrder } from "@/lib/orders";
import { ADMIN_CANCELLABLE_STATUSES, ORDER_STATUSES, type OrderStatus } from "@/lib/rules";
import { reconcilePayments } from "@/lib/reconcile";
import { text } from "@/lib/validate";
import { deleteCustomerData, DeletionError } from "@/lib/accountDeletion";
import type { FormState } from "./auth";

// ADMIN ACTIONS (product edits & ON/OFF are shared with farmers – see farmer.ts)

const refresh = () => revalidatePath("/", "layout");

async function target(form: FormData, perm: Permission | OwnerOnly) {
  const me = await assertPermission(perm);
  const u = await db.user.findUnique({ where: { id: String(form.get("id") ?? "") } });
  if (!u || u.role === "ADMIN" || u.role === "STAFF") throw new Error("User not found."); // the team is managed in the Staff tab
  return { u, me };
}

/** Approve (or un-approve) a farmer / delivery partner so they can work. */
export async function toggleApproval(form: FormData) {
  const { u, me } = await target(form, "customers");
  if (u.role !== "FARMER" && u.role !== "DELIVERY") throw new Error("Only farmers and delivery partners need approval.");
  await db.user.update({ where: { id: u.id }, data: { approved: !u.approved } });
  await logAdmin(db, me, u.approved ? "account.unapprove" : "account.approve", u.id, `${u.name} (${u.role})`);
  refresh();
}

/** Block (or unblock) anyone except the team. Blocking logs them out on every device immediately. Owner only. */
export async function toggleBlocked(form: FormData) {
  const { u, me } = await target(form, "accounts");
  if (u.deletedAt) throw new Error("This account was deleted at the customer's request and can't be unblocked.");
  await db.user.update({ where: { id: u.id }, data: { blocked: !u.blocked } });
  await logAdmin(db, me, u.blocked ? "account.unblock" : "account.block", u.id, `${u.name} (${u.role})`);
  if (!u.blocked) await endAllSessions(u.id);
  refresh();
}

/** Give a farmer the green "Verified" badge (after checking their farm). */
export async function toggleVerified(form: FormData) {
  const { u, me } = await target(form, "customers");
  if (u.role !== "FARMER") throw new Error("Farmer not found.");
  await db.user.update({ where: { id: u.id }, data: { verified: !u.verified } });
  await logAdmin(db, me, u.verified ? "farmer.unverify" : "farmer.verify", u.id, u.name);
  refresh();
}

/** Admin cancels an order any time before the delivery partner picks it up. Stock goes back, customer refunded to wallet. */
export async function adminCancelOrder(form: FormData) {
  const admin = await assertPermission("orders");
  const reason = text(form.get("reason"), 2, 200) ?? "Cancelled by Nadendla Farms";
  const id = String(form.get("id") ?? "");
  await cancelOrderInternal(id, {}, reason, { actor: teamActor(admin), allowStatuses: ADMIN_CANCELLABLE_STATUSES });
  await logAdmin(db, admin, "order.cancel", id, reason);
  refresh();
}

/**
 * Give an order to a delivery partner (ready for dispatch / assigned / out for delivery),
 * or put an assigned order back to "ready for dispatch" (empty partner).
 */
export async function adminReassignDelivery(form: FormData) {
  const admin = await assertPermission("orders");
  const id = String(form.get("id") ?? "");
  const to = String(form.get("deliveryBoyId") ?? "");
  const actor = teamActor(admin);
  if (!to) await moveOrder(id, "READY_FOR_DISPATCH", actor, { note: "Back to ready for dispatch" });
  else await assignDelivery(id, to, actor);
  await logAdmin(db, admin, to ? "order.assign" : "order.release", id, to);
  refresh();
}

/** Any other allowed step (TRANSITIONS in rules.ts), e.g. Refund processing → Refunded. */
export async function adminMoveOrder(form: FormData) {
  const admin = await assertPermission("orders");
  const to = String(form.get("to") ?? "") as OrderStatus;
  if (!ORDER_STATUSES.includes(to)) throw new Error("Unknown status.");
  if ((to === "REFUND_PROCESSING" || to === "REFUNDED") && admin.role !== "ADMIN" && !(admin.permissions ?? []).includes("payments")) throw new Error("Refund steps need the Payments permission.");
  const id = String(form.get("id") ?? "");
  await moveOrder(id, to, teamActor(admin), { note: text(form.get("note"), 1, 200) ?? undefined });
  await logAdmin(db, admin, "order.status", id, to);
  refresh();
}

// Support request status buttons moved to src/lib/actions/support.ts (Phase 10).

/** Owner only: remove a customer's personal data when they ask (by phone / email). Same rules as "Delete my account". */
export async function deleteCustomerAccount(form: FormData) {
  const { u, me } = await target(form, "accounts");
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") throw new Error("Type DELETE to confirm.");
  try {
    await deleteCustomerData(u.id, { id: me.id, name: me.name, isOwner: true });
  } catch (e) {
    if (e instanceof DeletionError) throw new Error(e.reasons.join(" "));
    throw e;
  }
  refresh();
}

/** "Check stuck payments" button. */
export async function runReconcile(_prev: FormState): Promise<FormState> {
  try {
    const me = await assertPermission("payments");
    const r = await reconcilePayments();
    await logAdmin(db, me, "payments.check", "", `checked ${r.checked}, rescued ${r.rescued}`);
    refresh();
    const parts = [`Checked ${r.checked}`, `rescued ${r.rescued}`, `expired ${r.expired}`];
    if (r.unreachable) parts.push(`${r.unreachable} could not reach Razorpay`);
    return { ok: parts.join(" · ") + (r.notes.length ? ` · ${r.notes.join("; ")}` : "") };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Check failed." };
  }
}
