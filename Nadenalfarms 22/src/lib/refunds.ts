import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { creditWallet, recordEvent, type Actor } from "./orders";
import { paymentStatusAfterRefund } from "./checkoutRules";
import { createGatewayRefund } from "./payments";
import { notify } from "./notify";
import { rupees, type OrderStatus } from "./rules";
import { takeBackForRefund } from "./loyalty";

// REFUNDS
//   to the WALLET – instant, inside one database transaction.
//   to the SOURCE (UPI / card / bank) – a Refund row is saved as PENDING, Razorpay is asked, and the refund is
//   only counted as done when Razorpay confirms it (straight away, or later by the refund.processed webhook).
// A refund can never be more than what was paid and not yet refunded (pending refunds count too).

type Tx = Prisma.TransactionClient;
export type RefundDestination = "WALLET" | "SOURCE";

/** How much of this order can still be refunded. */
export async function refundableFor(client: Tx | typeof db, orderId: string) {
  const o = await client.order.findUnique({ where: { id: orderId } });
  if (!o) return null;
  const pending = await client.refund.aggregate({ where: { orderId, status: "PENDING" }, _sum: { amount: true } });
  return { order: o, refundable: Math.max(0, o.amountPaid - o.amountRefunded - (pending._sum.amount ?? 0)) };
}

/** The Razorpay payment that paid for this order (online orders only). */
export async function sourcePaymentFor(client: Tx | typeof db, order: { groupId: string; paymentMethod: string; customerId: string }) {
  if (order.paymentMethod !== "ONLINE") return null;
  const p = await client.payment.findFirst({ where: { groupId: order.groupId, userId: order.customerId, purpose: "CHECKOUT", status: "PAID" } });
  return p && p.provider === "RAZORPAY" && p.gatewayPaymentId?.startsWith("pay_") ? p : null;
}

/** Inside a transaction: saves a PENDING source refund. Call submitRefund(id) after the transaction. */
export async function createSourceRefund(tx: Tx, args: { orderId: string; amount: number; reason: string; actor: Actor }) {
  const info = await refundableFor(tx, args.orderId);
  if (!info) throw new Error("Order not found.");
  const payment = await sourcePaymentFor(tx, info.order);
  if (!payment) throw new Error("This order was not paid online through Razorpay, so it can't be refunded to the original payment method.");
  const pendingOnPayment = await tx.refund.aggregate({ where: { paymentId: payment.id, status: "PENDING" }, _sum: { amount: true } });
  const leftOnPayment = payment.amount - payment.amountRefunded - (pendingOnPayment._sum.amount ?? 0);
  if (args.amount < 1 || args.amount > info.refundable || args.amount > leftOnPayment) throw new Error(`At most ${rupees(Math.min(info.refundable, leftOnPayment))} can be refunded for this order.`);
  return tx.refund.create({ data: { paymentId: payment.id, orderId: args.orderId, amount: args.amount, reason: args.reason.slice(0, 200), requestedBy: args.actor.id } });
}

/** Sends a PENDING refund to Razorpay. Safe to call again (a refund that already has a Razorpay id is not sent twice). */
export async function submitRefund(refundId: string) {
  const r = await db.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!r || r.status !== "PENDING" || r.gatewayRefundId) return r;
  const res = await createGatewayRefund(r.payment.gatewayPaymentId ?? "", r.amount, { refund: r.id, order: r.orderId ?? "" });
  if (!res.ok) {
    await db.refund.update({ where: { id: r.id }, data: { status: "FAILED", failureReason: res.error } });
    return db.refund.findUnique({ where: { id: r.id } });
  }
  await db.refund.update({ where: { id: r.id }, data: { gatewayRefundId: res.refundId } });
  if (res.status === "processed") await markRefundProcessed({ refundId: r.id });
  return db.refund.findUnique({ where: { id: r.id } });
}

/** Razorpay confirmed the refund (API answer or refund.processed webhook). Counted exactly once. */
export async function markRefundProcessed(by: { refundId?: string; gatewayRefundId?: string }) {
  const r = await db.refund.findFirst({ where: by.refundId ? { id: by.refundId } : { gatewayRefundId: by.gatewayRefundId } });
  if (!r) return { ok: false as const, reason: "unknown_refund" };
  return db.$transaction(async (tx) => {
    const claimed = await tx.refund.updateMany({ where: { id: r.id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "PROCESSED", processedAt: new Date(), failureReason: null } });
    if (claimed.count === 0) return { ok: true as const, already: true };
    await tx.payment.update({ where: { id: r.paymentId }, data: { amountRefunded: { increment: r.amount } } });
    if (r.orderId) {
      const o = await tx.order.findUniqueOrThrow({ where: { id: r.orderId } });
      const refunded = o.amountRefunded + r.amount;
      const full = refunded >= o.amountPaid;
      await tx.order.update({
        where: { id: o.id },
        data: { amountRefunded: refunded, paymentStatus: paymentStatusAfterRefund(o.amountPaid, refunded, o.paymentStatus), ...(o.status === "REFUND_PROCESSING" && full ? { status: "REFUNDED" } : {}) },
      });
      await recordEvent(tx, o.id, (o.status === "REFUND_PROCESSING" && full ? "REFUNDED" : o.status) as OrderStatus, { id: null, role: "SYSTEM" }, `${rupees(r.amount)} refunded to the original payment method (Razorpay)`);
      if (o.status === "DELIVERED") await takeBackForRefund(tx, o.id, r.amount); // points that money earned (Phase 8)
      await notify(tx, o.customerId, { kind: "REFUND", title: "Refund completed", body: `${rupees(r.amount)} for order ${o.groupId} has been refunded to your original payment method. Banks usually show it within 5–7 working days.`, link: `/orders/${o.id}` });
    }
    return { ok: true as const, already: false };
  });
}

/** Razorpay could not complete the refund. Nothing is counted; the admin sees it and can retry or refund to the wallet. */
export async function markRefundFailed(by: { gatewayRefundId: string }, reason: string) {
  await db.refund.updateMany({ where: { gatewayRefundId: by.gatewayRefundId, status: "PENDING" }, data: { status: "FAILED", failureReason: reason.slice(0, 300) } });
}

/** Admin: retry a failed source refund (sends it to Razorpay again). */
export async function retryRefund(refundId: string) {
  const r = await db.refund.findUnique({ where: { id: refundId } });
  if (!r || r.status !== "FAILED") throw new Error("Only failed refunds can be retried.");
  await db.refund.update({ where: { id: r.id }, data: { status: "PENDING", gatewayRefundId: null, failureReason: null } });
  return submitRefund(r.id);
}

/** Admin: give a failed source refund to the customer's wallet instead. */
export async function failedRefundToWallet(refundId: string, actor: Actor) {
  const r = await db.refund.findUnique({ where: { id: refundId } });
  if (!r || r.status !== "FAILED" || !r.orderId) throw new Error("Only failed refunds can be moved to the wallet.");
  await db.$transaction(async (tx) => {
    const claimed = await tx.refund.updateMany({ where: { id: r.id, status: "FAILED" }, data: { status: "MOVED_TO_WALLET" } });
    if (claimed.count === 0) throw new Error("This refund changed a moment ago. Refresh the page.");
    await refundToWallet(tx, r.orderId!, r.amount, "Refund (bank refund failed, sent to wallet)", actor);
  });
}

/** Inside a transaction: refunds to the wallet and updates the order. */
export async function refundToWallet(tx: Tx, orderId: string, amount: number, note: string, actor: Actor) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId } });
  if (amount < 1 || amount > o.amountPaid - o.amountRefunded) throw new Error(`At most ${rupees(Math.max(0, o.amountPaid - o.amountRefunded))} can be refunded for this order.`);
  await creditWallet(tx, o.customerId, amount, "REFUND", `${note} – order ${o.groupId}`, o.groupId);
  const refunded = o.amountRefunded + amount;
  const full = refunded >= o.amountPaid;
  await tx.order.update({
    where: { id: o.id },
    data: { amountRefunded: refunded, paymentStatus: paymentStatusAfterRefund(o.amountPaid, refunded, o.paymentStatus), ...(o.status === "REFUND_PROCESSING" && full ? { status: "REFUNDED" } : {}) },
  });
  await recordEvent(tx, o.id, (o.status === "REFUND_PROCESSING" && full ? "REFUNDED" : o.status) as OrderStatus, actor, `${rupees(amount)} refunded to wallet`);
  if (o.status === "DELIVERED") await takeBackForRefund(tx, o.id, amount); // points that money earned (Phase 8)
  await notify(tx, o.customerId, { kind: "REFUND", title: "Refund added to your wallet", body: `${rupees(amount)} for order ${o.groupId} has been added to your Nadendla wallet.`, link: "/wallet" });
}

/**
 * Admin refund (full or part), e.g. for damaged produce on a delivered order.
 * destination WALLET = instant; SOURCE = back to UPI / card / bank through Razorpay.
 */
export async function adminRefund(orderId: string, amount: number, reason: string, destination: RefundDestination, actor: Actor) {
  if (!Number.isInteger(amount) || amount < 1) throw new Error("Enter the refund amount in whole rupees.");
  if (destination === "WALLET") {
    await db.$transaction(async (tx) => {
      const info = await refundableFor(tx, orderId);
      if (!info) throw new Error("Order not found.");
      if (amount > info.refundable) throw new Error(`At most ${rupees(info.refundable)} can be refunded for this order.`);
      await refundToWallet(tx, orderId, amount, reason || "Refund", actor);
    });
    return { destination, status: "PROCESSED" };
  }
  const refund = await db.$transaction((tx) => createSourceRefund(tx, { orderId, amount, reason, actor }));
  const after = await submitRefund(refund.id);
  return { destination, status: after?.status ?? "PENDING", error: after?.failureReason ?? null };
}
