import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { logError } from "./errorLog";
import { ADMIN_CANCELLABLE_STATUSES, CANCELLABLE_STATUSES, cancelBlockedReason, canMove, ONLINE_REFUND_TO, rupees, STATUS_LABEL, type OrderStatus } from "./rules";
import { notify, type NotifyKind } from "./notify";
import { initialPaymentStatus, paymentStatusAfterRefund, type PayMethod } from "./checkoutRules";
import { addressSnapshot, evaluateCheckout, firstProblem, type CheckoutChoice, type CheckoutEvaluation, type CheckoutProblems } from "./checkout";
import { returnStock, takeStock } from "./inventory";
import { earnForOrder, LoyaltyProblem, returnPoints, spendPoints } from "./loyalty";

// ORDER ENGINE – the money and stock logic, kept in one place.
// Golden rule: never trust prices sent by the browser. Every order is priced by evaluateCheckout()
// (src/lib/checkout.ts) from the database, inside the same transaction that saves it.

type Tx = Prisma.TransactionClient;
export type { PayMethod };
export type Actor = { id: string | null; role: string };
export const SYSTEM: Actor = { id: null, role: "SYSTEM" };

/** A customer mistake found while placing the order (shown to the customer as it is). */
export class CheckoutProblem extends Error {
  problems: CheckoutProblems;
  constructor(message: string, problems: CheckoutProblems) {
    super(message);
    this.problems = problems;
  }
}

/** Writes one line of order history (shown on the order tracking page). */
export async function recordEvent(client: Tx | typeof db, orderId: string, status: OrderStatus, actor: Actor, note?: string) {
  await client.orderEvent.create({ data: { orderId, status, actorId: actor.id, actorRole: actor.role, note: note?.slice(0, 300) } });
}

export const newGroupId = () => `NF${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString("hex").toUpperCase()}`;

/** Saves the orders (one per farm), reduces stock and removes those items from the saved cart. Must run inside a transaction. */
export async function placeOrders(tx: Tx, args: { customerId: string; ev: CheckoutEvaluation; method: PayMethod; groupId?: string }) {
  const { ev, method } = args;
  if (!ev.address) throw new Error("Choose a delivery address.");
  const groupId = args.groupId ?? newGroupId();
  const snap = addressSnapshot(ev.address);
  const waitingForArea = ev.serviceability?.mode === "NOT_CONFIGURED";

  for (const o of ev.bill.orders) {
    const lines = [
      { label: "Items total", amount: o.subtotal },
      ...(o.discount - o.pointsDiscount ? [{ label: ev.coupon ? `Coupon ${ev.coupon.code}` : "Discount", amount: -(o.discount - o.pointsDiscount) }] : []),
      ...(o.pointsDiscount ? [{ label: `Reward points (${o.pointsUsed})`, amount: -o.pointsDiscount }] : []),
      ...(o.deliveryFee || o === ev.bill.orders[0] ? [{ label: ev.coupon?.freeDelivery && o === ev.bill.orders[0] ? `Delivery charge (free – coupon ${ev.coupon.code})` : "Delivery charge", amount: o.deliveryFee }] : []),
      ...(o.otherCharges ? [{ label: "Other charges", amount: o.otherCharges }] : []),
      ...(o.taxTotal ? [{ label: "Taxes", amount: o.taxTotal }] : []),
    ];
    const order = await tx.order.create({
      data: {
        groupId,
        customerId: args.customerId,
        farmerId: o.farmerId,
        paymentMethod: method,
        paymentStatus: initialPaymentStatus(method, o.payNow, o.total),
        subtotal: o.subtotal,
        discount: o.discount,
        pointsUsed: o.pointsUsed,
        pointsDiscount: o.pointsDiscount,
        couponCode: ev.coupon?.code ?? null,
        deliveryFee: o.deliveryFee,
        otherCharges: o.otherCharges,
        taxTotal: o.taxTotal,
        chargesJson: JSON.stringify(lines),
        total: o.total,
        amountPaid: o.payNow,
        balanceDue: o.balanceDue,
        customerName: ev.address.name,
        address: snap.line,
        addressJson: snap.json,
        pin: ev.address.pin,
        phone: ev.address.phone,
        instructions: ev.address.instructions,
        deliveryType: ev.slot ? "SCHEDULED" : "STANDARD",
        slotId: ev.slot?.id ?? null,
        slotDate: ev.slot?.date ?? null,
        slotLabel: ev.slot?.label ?? null,
        deliveryEstimate: ev.slot ? null : ev.serviceability?.estimate ?? null,
        items: { create: o.items.map((i) => ({ productId: i.productId, name: i.name, unit: i.unit, price: i.price, qty: i.qty })) },
        events: { create: { status: "PLACED", actorId: args.customerId, actorRole: "CUSTOMER", note: waitingForArea ? "Waiting for Nadendla Farms to confirm delivery to this PIN code" : null } },
      },
    });
    for (const it of o.items) {
      // Only reduces stock if enough is left – protects against two people buying the last item.
      // Also writes the stock history. If anything fails, the whole order is undone (transaction).
      const ok = await takeStock(tx, it.productId, it.qty, { id: args.customerId, role: "CUSTOMER" }, order.id);
      if (!ok) throw new CheckoutProblem(`${it.name} just sold out.`, { cart: `${it.name} just sold out.` });
    }
  }
  const bought = ev.bill.orders.flatMap((o) => o.items.map((i) => i.productId));
  await tx.cartItem.deleteMany({ where: { userId: args.customerId, productId: { in: bought } } });
  return groupId;
}

/** Records the coupon use. The usage limit is checked in the same step as the count goes up, so it can't be passed. */
export async function redeemCoupon(tx: Tx, coupon: NonNullable<CheckoutEvaluation["coupon"]>, userId: string, groupId: string) {
  const r = await tx.coupon.updateMany({
    where: { id: coupon.id, active: true, ...(coupon.usageLimit !== null ? { usedCount: { lt: coupon.usageLimit } } : {}) },
    data: { usedCount: { increment: 1 } },
  });
  if (r.count === 0) {
    const msg = coupon.auto ? `The offer ${coupon.code} has just run out. Please check your order again.` : "This coupon has just been fully used.";
    throw new CheckoutProblem(msg, { coupon: msg });
  }
  await tx.couponRedemption.create({ data: { couponId: coupon.id, userId, groupId, discount: coupon.discount } });
}

/**
 * Turns a checked checkout into saved orders. Used for wallet / cash payments (no gateway) and, with
 * `gateway`, after an online payment was verified. Must run inside a transaction.
 */
export async function finaliseCheckout(tx: Tx, args: { userId: string; choice: CheckoutChoice; gateway?: { amount: number; paymentId: string } }) {
  const ev = await evaluateCheckout(tx, args.userId, args.choice);
  const problem = firstProblem(ev.problems);
  if (problem) throw new CheckoutProblem(problem, ev.problems);
  if (args.gateway) {
    if (!ev.needsGateway || ev.bill.payNow !== args.gateway.amount) throw new CheckoutProblem("Prices or charges changed while you were paying.", { cart: "Prices or charges changed while you were paying." });
  } else if (ev.needsGateway) {
    throw new CheckoutProblem("This order must be paid online.", { payment: "This order must be paid online." });
  }
  const groupId = await placeOrders(tx, { customerId: args.userId, ev, method: args.choice.method });
  await notifyPlaced(tx, args.userId, groupId, ev, args.choice.method);
  if (!args.gateway && ev.bill.payNow > 0) {
    // Wallet payment, or the COD advance paid from the wallet.
    await debitWallet(tx, args.userId, ev.bill.payNow, args.choice.method === "COD" ? `COD advance for order ${groupId}` : `Payment for order ${groupId}`, groupId);
  }
  if (ev.coupon) await redeemCoupon(tx, ev.coupon, args.userId, groupId);
  if (ev.bill.pointsUsed > 0) {
    // Spent in the same transaction as the order: if the points are gone (used elsewhere a second ago), nothing is saved.
    try { await spendPoints(tx, args.userId, ev.bill.pointsUsed, groupId); }
    catch (e) { if (e instanceof LoyaltyProblem) throw new CheckoutProblem(e.message, { payment: e.message }); throw e; }
  }
  return { groupId, ev };
}

/** Order confirmation (customer) + "new order" (each farm). Saved in the same transaction as the order. */
async function notifyPlaced(tx: Tx, customerId: string, groupId: string, ev: CheckoutEvaluation, method: PayMethod) {
  const pay = method === "COD" ? `Pay ${rupees(ev.bill.balanceDue)} in cash at delivery.` : method === "ONLINE" ? `Payment of ${rupees(ev.bill.payNow)} received.` : `${rupees(ev.bill.payNow)} paid from your wallet.`;
  const orders = await tx.order.findMany({ where: { groupId }, select: { id: true, farmerId: true, total: true } });
  await notify(tx, customerId, {
    kind: method === "ONLINE" ? "PAYMENT_CONFIRMED" : "ORDER_PLACED",
    title: "Order placed",
    body: `Your order ${groupId} for ${rupees(ev.bill.total)} has been placed. ${pay} We'll tell you when the farmer confirms it.`,
    link: `/order-confirmation?group=${groupId}`,
  });
  for (const o of orders) {
    await notify(tx, o.farmerId, { kind: "NEW_ORDER", title: `New order #${o.id.slice(-6).toUpperCase()}`, body: `A customer ordered from your farm (${rupees(o.total)}). Please accept or reject it.`, link: "/farmer" });
  }
}

/** Tells the customer an order moved to another step. Key steps also go by email / SMS when set up. */
async function notifyStatus(tx: Tx, order: { id: string; groupId: string; customerId: string }, to: OrderStatus, note?: string) {
  const kind: NotifyKind = to === "DELIVERED" ? "DELIVERED" : to === "CONFIRMED" || to === "OUT_FOR_DELIVERY" ? "ORDER_STATUS" : "ORDER_PROGRESS";
  const num = `#${order.id.slice(-6).toUpperCase()}`;
  const body =
    to === "DELIVERED" ? `Order ${num} (${order.groupId}) has been delivered. Thank you for shopping with Nadendla Farms!` :
    to === "OUT_FOR_DELIVERY" ? `Order ${num} (${order.groupId}) is on its way to you.` :
    to === "CONFIRMED" ? `The farmer has confirmed order ${num} (${order.groupId}).` :
    `Order ${num} (${order.groupId}): ${STATUS_LABEL[to]}.${note ? ` ${note}` : ""}`;
  await notify(tx, order.customerId, { kind, title: STATUS_LABEL[to], body, link: `/orders/${order.id}` });
}

/** Takes money from a wallet. Fails safely if the balance is too low. */
export async function debitWallet(tx: Tx, userId: string, amount: number, note: string, reference?: string) {
  if (amount <= 0) return;
  const r = await tx.user.updateMany({
    where: { id: userId, walletBalance: { gte: amount } },
    data: { walletBalance: { decrement: amount } },
  });
  if (r.count === 0) throw new CheckoutProblem("Not enough money in your wallet.", { payment: "Not enough money in your wallet." });
  const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { walletBalance: true } });
  await tx.walletTransaction.create({ data: { userId, amount: -amount, type: "PAYMENT", note, reference: reference ?? null, balanceAfter: u.walletBalance } });
}

export async function creditWallet(tx: Tx, userId: string, amount: number, type: "TOPUP" | "REFUND", note: string, reference?: string) {
  if (amount <= 0) return;
  const u = await tx.user.update({ where: { id: userId }, data: { walletBalance: { increment: amount } }, select: { walletBalance: true } });
  await tx.walletTransaction.create({ data: { userId, amount, type, note, reference: reference ?? null, balanceAfter: u.walletBalance } });
}

/**
 * Moves an order to another status, if `actor.role` is allowed to (TRANSITIONS in rules.ts).
 * `scope` limits which orders this person may touch (e.g. { farmerId } or { deliveryBoyId }).
 * The status check and the change happen in ONE step, so two people can't move the same order at once.
 */
export async function moveOrder(orderId: string, to: OrderStatus, actor: Actor, opts: { scope?: Prisma.OrderWhereInput; note?: string } = {}) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, ...opts.scope } });
    if (!order) throw new Error("Order not found.");
    if (!canMove(order.status, to, actor.role)) throw new Error("This order can't be moved to that step from where it is now.");
    const data: Prisma.OrderUncheckedUpdateManyInput = { status: to };
    const where: Prisma.OrderWhereInput = { id: order.id, status: order.status, ...opts.scope };
    if (to === "ASSIGNED" && order.status === "READY_FOR_DISPATCH") {
      if (actor.role === "DELIVERY") { data.deliveryBoyId = actor.id; where.deliveryBoyId = null; }
      else if (!order.deliveryBoyId) throw new Error("Choose a delivery partner first.");
    }
    if (to === "READY_FOR_DISPATCH" && order.status === "ASSIGNED") data.deliveryBoyId = null;
    if (to === "DELIVERED") {
      data.deliveredAt = new Date();
      if (order.balanceDue > 0) { data.amountPaid = order.amountPaid + order.balanceDue; data.balanceDue = 0; }
      if (order.paymentMethod === "COD") data.paymentStatus = "PAID";
    }
    if (to === "REFUNDED") data.paymentStatus = order.amountRefunded > 0 && order.amountRefunded < order.amountPaid ? "PARTIALLY_REFUNDED" : "REFUNDED";
    const r = await tx.order.updateMany({ where, data });
    if (r.count === 0) throw new Error("This order changed a moment ago. Refresh the page.");
    const note = opts.note ?? (to === "DELIVERED" && order.balanceDue > 0 ? `Cash collected: ${rupees(order.balanceDue)}` : undefined);
    await recordEvent(tx, order.id, to, actor, note);
    await notifyStatus(tx, order, to);
    if (to === "DELIVERED") await earnForOrder(tx, order.id); // reward points, once per order (Phase 8)
    return { ...order, status: to };
  });
}

/** Admin gives a ready order to a delivery partner (or another partner while it is assigned / out for delivery). */
export async function assignDelivery(orderId: string, partnerId: string, actor: Actor) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order || !["READY_FOR_DISPATCH", "ASSIGNED", "OUT_FOR_DELIVERY"].includes(order.status)) throw new Error("Only orders that are ready for dispatch, assigned or out for delivery can be given to a delivery partner.");
    const d = await tx.user.findUnique({ where: { id: partnerId } });
    if (!d || d.role !== "DELIVERY" || !d.approved || d.blocked) throw new Error("Choose an approved delivery partner.");
    const to = order.status === "READY_FOR_DISPATCH" ? "ASSIGNED" : order.status;
    const r = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { deliveryBoyId: d.id, status: to } });
    if (r.count === 0) throw new Error("This order changed a moment ago. Refresh the page.");
    await recordEvent(tx, order.id, to as OrderStatus, actor, `Assigned to ${d.name}`);
    await notify(tx, d.id, { kind: "DELIVERY_ASSIGNED", title: `Delivery #${order.id.slice(-6).toUpperCase()} assigned to you`, body: "Open the delivery panel to see the pickup and drop details.", link: "/delivery" });
    if (to !== order.status) await notifyStatus(tx, order, to as OrderStatus);
  });
}

/**
 * Cancels an order (customer, farmer reject, or admin).
 * - Customers and farmers: only while PLACED or CONFIRMED (before harvesting).
 * - Admin may pass `allowStatuses` to cancel later (until the delivery partner picks it up).
 * - Puts the stock back and refunds everything the customer paid into their wallet straight away.
 * - When every order of the checkout is cancelled, the coupon use is given back.
 */
export async function cancelOrderInternal(
  orderId: string,
  who: { customerId?: string; farmerId?: string },
  reason: string,
  opts: { actor: Actor; allowStatuses?: OrderStatus[] },
) {
  const allowed = opts.allowStatuses ?? CANCELLABLE_STATUSES;
  if (allowed.some((s) => !ADMIN_CANCELLABLE_STATUSES.includes(s))) throw new Error("Orders that are out for delivery can't be cancelled.");
  return db.$transaction(async (tx) => {
    // The status check and the update happen in ONE step, so a cancel can never
    // sneak through at the same moment the farmer presses "Start harvesting".
    const r = await tx.order.updateMany({
      where: { id: orderId, ...who, status: { in: allowed } },
      data: { status: "CANCELLED", cancelReason: reason.slice(0, 300), cancelledAt: new Date(), balanceDue: 0 },
    });
    if (r.count === 0) {
      const o = await tx.order.findFirst({ where: { id: orderId, ...who } });
      throw new Error(o ? cancelBlockedReason(o.status) ?? "Cannot cancel." : "Order not found.");
    }
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
    for (const it of order.items) {
      await returnStock(tx, it.productId, it.qty, "CANCEL", opts.actor, { orderId: order.id, note: "Order cancelled" });
    }
    await returnPoints(tx, order.id); // reward points used on this order come back (Phase 8)
    // Refund what was paid and not yet given back. A part refund that is still on its way to the bank (PENDING)
    // is not paid again here – if Razorpay later fails it, the admin retries it or moves it to the wallet.
    const pending = await tx.refund.aggregate({ where: { orderId: order.id, status: "PENDING" }, _sum: { amount: true } });
    const refund = Math.max(0, order.amountPaid - order.amountRefunded - (pending._sum.amount ?? 0));
    // Online payments go back to the UPI / card / bank when ONLINE_REFUND_TO = "SOURCE" (and Razorpay took the money);
    // everything else is refunded to the wallet straight away.
    const { createSourceRefund, sourcePaymentFor } = await import("./refunds");
    const refundTo = process.env.ONLINE_REFUND_TO === "SOURCE" || process.env.ONLINE_REFUND_TO === "WALLET" ? process.env.ONLINE_REFUND_TO : ONLINE_REFUND_TO;
    const toSource = refund > 0 && refundTo === "SOURCE" && !!(await sourcePaymentFor(tx, order));
    let pendingRefundId: string | null = null;
    if (refund > 0 && !toSource) {
      await creditWallet(tx, order.customerId, refund, "REFUND", `Refund for cancelled order #${order.id.slice(-6).toUpperCase()}`, order.groupId);
      await tx.order.update({ where: { id: order.id }, data: { amountRefunded: order.amountRefunded + refund, paymentStatus: paymentStatusAfterRefund(order.amountPaid, order.amountRefunded + refund, order.paymentStatus) } });
    }
    await recordEvent(tx, order.id, "CANCELLED", opts.actor, refund > 0 ? `${reason} · ${rupees(refund)} ${toSource ? "refund started to the original payment method" : "refunded to wallet"}` : reason);
    if (toSource) {
      pendingRefundId = (await createSourceRefund(tx, { orderId: order.id, amount: refund, reason: `Cancelled: ${reason}`, actor: opts.actor })).id;
      await tx.order.update({ where: { id: order.id }, data: { status: "REFUND_PROCESSING" } });
      await recordEvent(tx, order.id, "REFUND_PROCESSING", opts.actor, `${rupees(refund)} refund sent to Razorpay`);
    }
    await notify(tx, order.customerId, {
      kind: "CANCELLED", title: "Order cancelled",
      body: `Order #${order.id.slice(-6).toUpperCase()} (${order.groupId}) was cancelled: ${reason}.${refund > 0 ? toSource ? ` ${rupees(refund)} will be refunded to your original payment method (usually 5–7 working days).` : ` ${rupees(refund)} has been refunded to your Nadendla wallet.` : ""}`,
      link: `/orders/${order.id}`,
    });
    if (opts.actor.role !== "FARMER") await notify(tx, order.farmerId, { kind: "ORDER_PROGRESS", title: `Order #${order.id.slice(-6).toUpperCase()} cancelled`, body: `Reason: ${reason}. Stock has been put back.`, link: "/farmer" });

    // Give the coupon use back when the whole checkout is cancelled.
    const stillOpen = await tx.order.count({ where: { groupId: order.groupId, status: { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } } });
    if (stillOpen === 0) {
      const red = await tx.couponRedemption.findFirst({ where: { groupId: order.groupId, releasedAt: null } });
      if (red) {
        await tx.couponRedemption.update({ where: { id: red.id }, data: { releasedAt: new Date() } });
        await tx.coupon.updateMany({ where: { id: red.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
      }
    }
    return { ...order, refunded: toSource ? 0 : refund, refundPending: toSource ? refund : 0, pendingRefundId };
  }).then(async (r) => {
    if (r.pendingRefundId) {
      const { submitRefund } = await import("./refunds");
      await submitRefund(r.pendingRefundId).catch((e) => logError("PAYMENT", "refund", e));
    }
    return r;
  });
}
