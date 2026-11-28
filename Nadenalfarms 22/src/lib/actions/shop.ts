"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertLoggedIn } from "@/lib/auth";
import { MAX_WALLET_TOPUP, MIN_WALLET_TOPUP, rupees } from "@/lib/rules";
import { cancelOrderInternal, CheckoutProblem, finaliseCheckout } from "@/lib/orders";
import { evaluateCheckout, firstProblem, type CheckoutChoice, type CheckoutEvaluation, type CheckoutProblems } from "@/lib/checkout";
import { isCheckoutKey, normaliseCouponCode, type Bill, type SlotDay } from "@/lib/checkoutRules";
import { createGatewayOrder, fetchOrderPayments, paymentsDemoMode, providerName, publicKeyId, verifyGatewaySignature } from "@/lib/payments";
import { fulfilPayment, type CheckoutPayload } from "@/lib/fulfil";
import { allow, countRecent, MINUTES, record } from "@/lib/ratelimit";
import { cleanCartLines, int, text } from "@/lib/validate";

// Everything a customer does with money: checkout, wallet top-up, cancel.
// Every amount is worked out HERE on the server from the database. Totals sent by the browser are ignored.

export type GatewayInfo = { gatewayOrderId: string; amount: number; keyId: string; demo: boolean; name: string; phone: string; purpose: string };
export type ActionResult =
  | { ok: true; groupId?: string; message?: string }
  | { ok: false; error: string; problems?: CheckoutProblems }
  | { ok: "pay"; gateway: GatewayInfo };

const fail = (e: unknown): ActionResult =>
  e instanceof CheckoutProblem ? { ok: false, error: e.message, problems: e.problems }
  : { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };

/** What the checkout page sends. Only ids, quantities and choices – never prices. */
export interface CheckoutInput {
  key?: string; // random id made by the browser for this attempt (duplicate-order guard)
  lines: Record<string, number>;
  addressId: string | null;
  delivery: { type: "STANDARD" } | { type: "SCHEDULED"; slotId: string; date: string };
  couponCode?: string | null;
  method: "ONLINE" | "WALLET" | "COD";
  advanceFrom?: "WALLET" | "ONLINE";
  usePoints?: boolean;
}

function cleanChoice(input: CheckoutInput): CheckoutChoice {
  const d = input?.delivery;
  const delivery: CheckoutChoice["delivery"] =
    d && d.type === "SCHEDULED" && typeof d.slotId === "string" && /^[a-z0-9]{5,40}$/i.test(d.slotId) && typeof d.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date)
      ? { type: "SCHEDULED", slotId: d.slotId, date: d.date }
      : { type: "STANDARD" };
  const method = input?.method === "ONLINE" || input?.method === "WALLET" || input?.method === "COD" ? input.method : ("" as CheckoutChoice["method"]);
  const code = input?.couponCode ? normaliseCouponCode(input.couponCode) : "";
  return {
    lines: cleanCartLines(input?.lines),
    addressId: typeof input?.addressId === "string" && /^[a-z0-9]{5,40}$/i.test(input.addressId) ? input.addressId : null,
    delivery,
    couponCode: code || null,
    method,
    advanceFrom: input?.advanceFrom === "WALLET" ? "WALLET" : "ONLINE",
    usePoints: input?.usePoints === true,
  };
}

/** The order summary as the checkout page shows it (all numbers from the server). */
export type CheckoutPreview = {
  bill: Bill;
  problems: CheckoutProblems;
  itemIssues: { productId: string; message: string }[];
  serviceability: CheckoutEvaluation["serviceability"];
  slots: SlotDay[];
  slot: CheckoutEvaluation["slot"];
  coupon: { code: string; discount: number; auto: boolean; freeDelivery: boolean; description: string } | null;
  payment: CheckoutEvaluation["payment"];
  walletBalance: number;
  loyalty: CheckoutEvaluation["loyalty"];
  needsGateway: boolean;
};

/** Live order summary for the checkout page. Coupon codes are checked here too (rate-limited). */
export async function previewCheckout(input: CheckoutInput): Promise<{ ok: true; preview: CheckoutPreview } | { ok: false; error: string }> {
  try {
    const user = await assertLoggedIn();
    if (!(await allow(`preview:user:${user.id}`, 240, MINUTES(10)))) return { ok: false, error: "Too many requests. Please wait a minute." };
    const choice = cleanChoice(input);
    // Wrong coupon codes are counted, so nobody can guess codes by trying thousands of them.
    const failKey = `couponfail:user:${user.id}`;
    if (choice.couponCode && (await countRecent(failKey, MINUTES(10))) >= 15) {
      const ev = await evaluateCheckout(db, user.id, { ...choice, couponCode: null });
      return { ok: true, preview: { ...toPreview(ev), problems: { ...ev.problems, coupon: "Too many wrong coupon codes. Please wait 10 minutes." } } };
    }
    const ev = await evaluateCheckout(db, user.id, choice);
    if (choice.couponCode && ev.problems.coupon) await record(failKey);
    return { ok: true, preview: toPreview(ev) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not work out the total." };
  }
}

function toPreview(ev: CheckoutEvaluation): CheckoutPreview {
  return {
    bill: ev.bill, problems: ev.problems, itemIssues: ev.itemIssues, serviceability: ev.serviceability, slots: ev.slots, slot: ev.slot,
    coupon: ev.coupon ? { code: ev.coupon.code, discount: ev.coupon.discount, auto: ev.coupon.auto, freeDelivery: ev.coupon.freeDelivery, description: ev.coupon.description } : null,
    payment: ev.payment, walletBalance: ev.walletBalance, loyalty: ev.loyalty, needsGateway: ev.needsGateway,
  };
}

/** Prisma's "this value already exists" error (code P2002) – here: the same checkout key arrived twice. */
const isUniqueError = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * PLACE ORDER. Wallet and cash orders are saved straight away; online payments open the payment window first
 * (the order is saved only after the payment is verified – see confirmPayment / fulfilPayment).
 * Pressing twice, or a network retry with the same key, never creates a second order or payment.
 */
export async function startCheckout(input: CheckoutInput): Promise<ActionResult> {
  try {
    const user = await assertLoggedIn();
    if (!(await allow(`checkout:user:${user.id}`, 20, MINUTES(10)))) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
    const key = input?.key;
    if (!isCheckoutKey(key)) return { ok: false, error: "Please refresh the page and try again." };

    // Seen this key before? Return the first result.
    const seen = await db.checkoutRequest.findUnique({ where: { key } });
    if (seen) return repeatResult(seen, user);

    const choice = cleanChoice(input);
    const ev = await evaluateCheckout(db, user.id, choice);
    const problem = firstProblem(ev.problems);
    if (problem) return { ok: false, error: problem, problems: ev.problems };

    if (!ev.needsGateway) {
      // Wallet, or cash on delivery whose advance is 0 or paid from the wallet.
      try {
        const groupId = await db.$transaction(async (tx) => {
          await tx.checkoutRequest.create({ data: { key, userId: user.id, status: "PLACED" } }); // claims the key first
          const { groupId: gid } = await finaliseCheckout(tx, { userId: user.id, choice });
          await tx.checkoutRequest.update({ where: { key }, data: { groupId: gid } });
          return gid;
        });
        revalidatePath("/", "layout");
        return { ok: true, groupId };
      } catch (e) {
        if (isUniqueError(e)) {
          const again = await db.checkoutRequest.findUnique({ where: { key } });
          if (again) return repeatResult(again, user);
        }
        throw e;
      }
    }

    // Online: claim the key, create the gateway order, remember the choice until the payment is confirmed.
    try {
      await db.checkoutRequest.create({ data: { key, userId: user.id, status: "AWAITING_PAYMENT" } });
    } catch (e) {
      if (isUniqueError(e)) {
        const again = await db.checkoutRequest.findUnique({ where: { key } });
        if (again) return repeatResult(again, user);
      }
      throw e;
    }
    try {
      const amount = ev.bill.payNow;
      const gatewayOrderId = await createGatewayOrder(amount, `checkout_${user.id}`, { purpose: "CHECKOUT", userId: user.id });
      const payload: CheckoutPayload = { key, choice };
      await db.$transaction([
        db.payment.create({ data: { userId: user.id, purpose: "CHECKOUT", provider: providerName(), amount, gatewayOrderId, payload: JSON.stringify(payload) } }),
        db.checkoutRequest.update({ where: { key }, data: { gatewayOrderId } }),
      ]);
      return { ok: "pay", gateway: gateway(gatewayOrderId, amount, user, ev.address?.phone ?? user.phone, "Order payment") };
    } catch (e) {
      await db.checkoutRequest.update({ where: { key }, data: { status: "FAILED", error: (e instanceof Error ? e.message : "Payment could not start").slice(0, 300) } });
      throw e;
    }
  } catch (e) {
    return fail(e);
  }
}

function gateway(gatewayOrderId: string, amount: number, user: { name: string }, phone: string, purpose: string): GatewayInfo {
  return { gatewayOrderId, amount, keyId: publicKeyId(), demo: paymentsDemoMode(), name: user.name, phone, purpose };
}

type SeenRequest = { key: string; userId: string; status: string; groupId: string | null; gatewayOrderId: string | null; error: string | null };

async function repeatResult(first: SeenRequest, user: { id: string; name: string; phone: string }): Promise<ActionResult> {
  if (first.userId !== user.id) return { ok: false, error: "Please refresh the page and try again." };
  // The first request with this key may still be saving the order (a retry arrived meanwhile): wait for it briefly.
  let seen = first;
  for (let i = 0; i < 10 && seen.status === "PLACED" && !seen.groupId; i++) {
    await sleep(300);
    const again = await db.checkoutRequest.findUnique({ where: { key: seen.key } });
    if (!again) return { ok: false, error: "That attempt did not go through, so nothing was ordered. Please try again." };
    seen = again;
  }
  if (seen.status === "PLACED" && !seen.groupId) return { ok: false, error: "Your order is still being placed. Please check My orders in a moment before trying again." };
  if (seen.status === "PLACED" && seen.groupId) return { ok: true, groupId: seen.groupId, message: "This order was already placed." };
  if (seen.status === "AWAITING_PAYMENT") {
    if (!seen.gatewayOrderId) return { ok: false, error: "Your payment is still being prepared. Please wait a moment." };
    const p = await db.payment.findUnique({ where: { gatewayOrderId: seen.gatewayOrderId } });
    if (p?.status === "PAID" && p.groupId) return { ok: true, groupId: p.groupId };
    if (p && (p.status === "CREATED" || p.status === "FAILED")) {
      // Before opening the payment window again, ask Razorpay whether the first payment already went through
      // (the customer may have paid and then lost the connection before we heard back). Never charge twice.
      const checked = await alreadyPaidAtGateway(p.gatewayOrderId, p.amount, user.id);
      if (checked) return checked;
      return { ok: "pay", gateway: gateway(p.gatewayOrderId, p.amount, user, user.phone, "Order payment") };
    }
    return { ok: false, error: p?.failureReason ?? "This payment was not completed. Please start again." };
  }
  return { ok: false, error: seen.error ?? "This attempt did not complete. Please try again." };
}

/**
 * Asks Razorpay what happened to the payments of one of our orders.
 *   captured   → the order is saved now (same checks as the webhook) and shown to the customer
 *   authorized → the bank has the money but has not finished: tell the customer to wait, don't open a new window
 *   nothing    → null (safe to open the payment window again)
 * In the developers' test window there is no gateway to ask (null).
 */
async function alreadyPaidAtGateway(gatewayOrderId: string, amount: number, userId: string): Promise<ActionResult | null> {
  if (paymentsDemoMode()) return null;
  const payments = await fetchOrderPayments(gatewayOrderId);
  if (payments === null) return { ok: false, error: "We could not check whether your earlier payment went through. Please wait a minute and look at My orders before paying again." };
  const captured = payments.find((x) => x.status === "captured" && x.amount === amount);
  if (captured) {
    const r = await fulfilPayment(gatewayOrderId, captured.id, userId);
    revalidatePath("/", "layout");
    if (r.ok === true && r.kind === "CHECKOUT") return { ok: true, groupId: r.groupId, message: "Your payment had already gone through – here is your order." };
    if (r.ok === "already" && r.status === "PAID" && r.groupId) return { ok: true, groupId: r.groupId, message: "Your payment had already gone through – here is your order." };
    if (r.ok === "already" && r.status === "REFUNDED_TO_WALLET") return { ok: false, error: "Your earlier payment went through but the order could not be placed, so the amount was added to your wallet." };
    if (r.ok === false) return { ok: false, error: r.error };
  }
  if (payments.some((x) => x.status === "authorized")) return { ok: false, error: "Your bank is still confirming your earlier payment. Please check My orders in a few minutes before paying again." };
  return null;
}

/** Step 1 of adding money to the wallet (₹300 – ₹10,000). */
export async function startTopup(amountIn: number): Promise<ActionResult> {
  try {
    const user = await assertLoggedIn();
    const amount = int(amountIn, 0, 10_000_000);
    if (amount === null || amount < MIN_WALLET_TOPUP) return { ok: false, error: `Minimum top-up is ${rupees(MIN_WALLET_TOPUP)}.` };
    if (amount > MAX_WALLET_TOPUP) return { ok: false, error: `Maximum top-up is ${rupees(MAX_WALLET_TOPUP)} at a time.` };
    if (!(await allow(`topup:user:${user.id}`, 10, MINUTES(10)))) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
    const gatewayOrderId = await createGatewayOrder(amount, `topup_${user.id}`, { purpose: "TOPUP", userId: user.id });
    await db.payment.create({ data: { userId: user.id, purpose: "TOPUP", provider: providerName(), amount, gatewayOrderId } });
    return { ok: "pay", gateway: gateway(gatewayOrderId, amount, user, user.phone, "Wallet top-up") };
  } catch (e) {
    return fail(e);
  }
}

/** Step 2: called after Razorpay (or the test window) says "paid". Verified on the server before anything happens. */
export async function confirmPayment(p: { gatewayOrderId: string; paymentId: string; signature: string }): Promise<ActionResult> {
  try {
    const user = await assertLoggedIn();
    const gatewayOrderId = text(p?.gatewayOrderId, 5, 100), paymentId = text(p?.paymentId, 5, 100);
    if (!gatewayOrderId || !paymentId || typeof p.signature !== "string") return { ok: false, error: "Payment could not be verified." };
    if (!verifyGatewaySignature(gatewayOrderId, paymentId, p.signature)) return { ok: false, error: "Payment could not be verified." };

    const r = await fulfilPayment(gatewayOrderId, paymentId, user.id);
    revalidatePath("/", "layout");
    if (r.ok === true) return r.kind === "CHECKOUT" ? { ok: true, groupId: r.groupId } : r.kind === "PREORDER" && !r.booked ? { ok: false, error: r.message } : { ok: true, message: r.message };
    if (r.ok === "already") {
      if (r.status === "REFUNDED_TO_WALLET") return { ok: false, error: "The order could not be placed, so the amount was added to your wallet." };
      return { ok: true, groupId: r.groupId ?? undefined, message: "Payment already processed." };
    }
    return { ok: false, error: r.error };
  } catch (e) {
    return fail(e);
  }
}

/** The customer closed the payment window without paying. Marks the attempt so a new one can start. */
export async function abandonPayment(gatewayOrderIdIn: string): Promise<void> {
  const user = await assertLoggedIn();
  const gatewayOrderId = text(gatewayOrderIdIn, 5, 100);
  if (!gatewayOrderId) return;
  await db.payment.updateMany({ where: { gatewayOrderId, userId: user.id, status: "CREATED" }, data: { status: "FAILED", failureReason: "Payment window closed by the customer" } });
  await db.checkoutRequest.updateMany({ where: { gatewayOrderId, userId: user.id, status: "AWAITING_PAYMENT" }, data: { status: "FAILED", error: "Payment was cancelled. No money was taken." } });
  // A pre-order waiting for this payment stops holding the harvest (if the bank still takes the money later, it goes to the wallet).
  await db.preorderRecord.updateMany({ where: { advancePaymentId: gatewayOrderId, userId: user.id, status: "ADVANCE_PENDING" }, data: { status: "CANCELLED", cancelReason: "Payment window closed – no money was taken", cancelledAt: new Date() } });
}

/** Customer cancels. Blocked once harvesting starts or the delivery partner has the order. */
export async function cancelMyOrder(orderId: string, reason: string): Promise<ActionResult> {
  try {
    const user = await assertLoggedIn();
    const id = text(orderId, 5, 40);
    if (!id) return { ok: false, error: "Order not found." };
    const why = text(reason, 1, 200) ?? "Cancelled by customer";
    const order = await cancelOrderInternal(id, { customerId: user.id }, why, { actor: { id: user.id, role: "CUSTOMER" } });
    revalidatePath("/", "layout");
    return { ok: true, message: order.refunded > 0 ? `Order cancelled. ${rupees(order.refunded)} refunded to your wallet.` : order.refundPending > 0 ? `Order cancelled. ${rupees(order.refundPending)} will be refunded to your original payment method (usually 5–7 working days).` : "Order cancelled." };
  } catch (e) {
    return fail(e);
  }
}
