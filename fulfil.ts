import "server-only";
import { db } from "./db";
import { creditWallet, finaliseCheckout } from "./orders";
import type { CheckoutChoice } from "./checkout";
import { rupees } from "./rules";
import { notify } from "./notify";
import { markAdvancePaid } from "./preorders";

// PAYMENT FULFILMENT – turns a CONFIRMED online payment into an order, a wallet top-up or a pre-order booking.
// Called from three places, and safe if they race each other:
//   1. the customer's browser right after paying          (confirmPayment action)
//   2. Razorpay's webhook, even if the customer closed the tab   (/api/payments/razorpay/webhook)
//   3. the stuck-payment check                             (/api/payments/reconcile, admin button)
// The Payment row is "claimed" with one atomic update (CREATED → PAID), so only ONE caller
// ever creates the order. Callers must verify the payment with Razorpay BEFORE calling this.
// The order is priced again from the database; it is only created if the price is still exactly what was paid.

export type FulfilResult =
  | { ok: true; kind: "TOPUP"; amount: number; message: string }
  | { ok: true; kind: "CHECKOUT"; groupId: string }
  | { ok: true; kind: "PREORDER"; booked: boolean; message: string }
  | { ok: "already"; status: string; groupId: string | null }
  | { ok: false; error: string };

/** What a CHECKOUT payment remembers until it is paid (Payment.payload). */
export interface CheckoutPayload { key: string; choice: CheckoutChoice }

export async function fulfilPayment(gatewayOrderId: string, gatewayPaymentId: string, expectUserId?: string): Promise<FulfilResult> {
  const payment = await db.payment.findUnique({ where: { gatewayOrderId } });
  if (!payment || (expectUserId && payment.userId !== expectUserId)) return { ok: false, error: "Payment not found." };

  const claimed = await db.payment.updateMany({
    // A "failed" attempt can still succeed on retry, and Razorpay can capture a payment late (bank delays) –
    // even after our stuck-payment check marked it EXPIRED. Money taken must always become an order or a refund.
    where: { id: payment.id, status: { in: ["CREATED", "FAILED", "EXPIRED"] } },
    data: { status: "PAID", gatewayPaymentId },
  });
  if (claimed.count === 0) {
    const now = await db.payment.findUnique({ where: { id: payment.id } });
    return { ok: "already", status: now?.status ?? payment.status, groupId: now?.groupId ?? null };
  }

  if (payment.purpose === "TOPUP") {
    await db.$transaction(async (tx) => {
      await creditWallet(tx, payment.userId, payment.amount, "TOPUP", `Added money (${gatewayPaymentId})`, gatewayOrderId);
      await notify(tx, payment.userId, { kind: "PAYMENT_CONFIRMED", title: "Money added to your wallet", body: `${rupees(payment.amount)} was added to your Nadendla wallet.`, link: "/wallet" });
    });
    return { ok: true, kind: "TOPUP", amount: payment.amount, message: `${rupees(payment.amount)} added to your wallet.` };
  }

  if (payment.purpose === "PREORDER") {
    // The 20% pre-order advance: the booking goes ahead, or the whole amount goes to the wallet (src/lib/preorders.ts).
    const r = await db.$transaction((tx) => markAdvancePaid(tx, payment));
    return r.booked
      ? { ok: true, kind: "PREORDER", booked: true, message: `Pre-order booked. Advance of ${rupees(payment.amount)} paid.` }
      : { ok: true, kind: "PREORDER", booked: false, message: `Your payment went through but the pre-order could not be booked (${r.why}). ${rupees(payment.amount)} has been added to your wallet.` };
  }

  // CHECKOUT
  let key: string | null = null;
  try {
    const data = JSON.parse(payment.payload) as CheckoutPayload;
    key = data.key ?? null;
    const groupId = await db.$transaction(async (tx) => {
      const { groupId: gid } = await finaliseCheckout(tx, { userId: payment.userId, choice: data.choice, gateway: { amount: payment.amount, paymentId: gatewayPaymentId } });
      await tx.payment.update({ where: { id: payment.id }, data: { groupId: gid } });
      if (key) await tx.checkoutRequest.updateMany({ where: { key, userId: payment.userId }, data: { status: "PLACED", groupId: gid } });
      return gid;
    });
    return { ok: true, kind: "CHECKOUT", groupId };
  } catch (e) {
    // Money was taken but the order could not be placed (e.g. the last item sold out) → refund to wallet.
    const why = e instanceof Error ? e.message : "Order could not be placed.";
    await db.$transaction(async (tx) => {
      await creditWallet(tx, payment.userId, payment.amount, "REFUND", "Refund: order could not be placed", gatewayOrderId);
      await tx.payment.update({ where: { id: payment.id }, data: { status: "REFUNDED_TO_WALLET", failureReason: why.slice(0, 300) } });
      await notify(tx, payment.userId, { kind: "REFUND", title: "Payment refunded to your wallet", body: `Your payment of ${rupees(payment.amount)} went through, but the order could not be placed (${why}). The full amount has been added to your Nadendla wallet.`, link: "/wallet" });
      if (key) await tx.checkoutRequest.updateMany({ where: { key, userId: payment.userId }, data: { status: "FAILED", error: why.slice(0, 300) } });
    });
    return { ok: false, error: `${why} Your ${rupees(payment.amount)} has been added to your wallet.` };
  }
}
