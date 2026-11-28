import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { cleanMethod, verifyWebhook, webhookConfigured } from "@/lib/payments";
import { fulfilPayment } from "@/lib/fulfil";
import { markRefundFailed, markRefundProcessed } from "@/lib/refunds";
import { logError } from "@/lib/errorLog";

// POST /api/payments/razorpay/webhook – Razorpay tells us about payments and refunds directly,
// so an order is created even if the customer closed the page after paying.
// Security: the X-Razorpay-Signature header must match HMAC-SHA256(raw body, RAZORPAY_WEBHOOK_SECRET).
// Duplicates: every event id (X-Razorpay-Event-Id) is saved once (WebhookEvent); a repeat is acknowledged
// and ignored. Even without the id, creating an order from a payment and counting a refund each happen only once.
// Set up in Razorpay Dashboard → Webhooks (TEST mode first) with events:
//   payment.captured, order.paid, payment.failed, refund.processed, refund.failed
export const dynamic = "force-dynamic";

type RpPayment = { id: string; order_id: string; amount: number; status: string; method?: string; error_description?: string };
type RpRefund = { id: string; payment_id: string; amount: number; status: string };

export async function POST(req: Request) {
  if (!webhookConfigured()) return fail(503, "not_configured", "Webhook secret is not set.");
  const raw = await req.text(); // the RAW body is needed for the signature check
  if (raw.length > 256 * 1024) return fail(413, "too_large", "Body too large.");
  if (!verifyWebhook(raw, req.headers.get("x-razorpay-signature"))) return fail(401, "bad_signature", "Signature check failed.");

  let event: { event?: string; payload?: { payment?: { entity?: RpPayment }; refund?: { entity?: RpRefund } } };
  try { event = JSON.parse(raw); } catch { return fail(400, "bad_json", "Body is not JSON."); }
  const name = String(event.event ?? "");

  // Same event delivered again? Acknowledge once, do nothing.
  const eventId = req.headers.get("x-razorpay-event-id")?.trim().slice(0, 100) || null;
  if (eventId) {
    try {
      await db.webhookEvent.create({ data: { id: eventId, event: name.slice(0, 60) } });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") return ok({ duplicate: true });
      throw e;
    }
  }

  try {
    const result = await handle(name, event.payload ?? {});
    if (eventId) await db.webhookEvent.update({ where: { id: eventId }, data: { result } });
    return ok({ result });
  } catch (e) {
    // Let Razorpay retry later: forget this event id so the retry is processed.
    if (eventId) await db.webhookEvent.delete({ where: { id: eventId } }).catch(() => {});
    await logError("PAYMENT", "/api/payments/razorpay/webhook", e);
    return fail(500, "error", "Could not process the event.");
  }
}

async function handle(name: string, payload: { payment?: { entity?: RpPayment }; refund?: { entity?: RpRefund } }): Promise<string> {
  if (name === "refund.processed" || name === "refund.failed") {
    const r = payload.refund?.entity;
    if (!r?.id) return "ignored";
    if (name === "refund.processed") {
      const res = await markRefundProcessed({ gatewayRefundId: r.id });
      return res.ok ? (res.already ? "refund_already_counted" : "refund_processed") : "ignored_unknown_refund";
    }
    await markRefundFailed({ gatewayRefundId: r.id }, "Razorpay reported the refund as failed");
    return "refund_failed";
  }

  const p = payload.payment?.entity;
  if (!p?.order_id || !p.id) return "ignored";
  const ours = await db.payment.findUnique({ where: { gatewayOrderId: p.order_id } });
  if (!ours) return "ignored_not_ours"; // e.g. a payment link – acknowledge so Razorpay stops retrying
  const method = cleanMethod(p.method);

  if (name === "payment.captured" || name === "order.paid") {
    if (Math.round(p.amount / 100) !== ours.amount) {
      await logError("PAYMENT", "/api/payments/razorpay/webhook", `Amount mismatch on ${String(p.order_id)}: Razorpay ${p.amount} paise, ours ₹${ours.amount}`);
      return "ignored_amount_mismatch";
    }
    const r = await fulfilPayment(p.order_id, p.id);
    if (method) await db.payment.update({ where: { id: ours.id }, data: { method } });
    return r.ok === true ? "fulfilled" : r.ok === "already" ? "already_processed" : "refunded_to_wallet";
  }

  if (name === "payment.failed") {
    const why = (p.error_description ?? "Payment failed").slice(0, 300);
    await db.payment.updateMany({ where: { id: ours.id, status: "CREATED" }, data: { status: "FAILED", failureReason: why, ...(method ? { method } : {}) } });
    await db.checkoutRequest.updateMany({ where: { gatewayOrderId: p.order_id, status: "AWAITING_PAYMENT" }, data: { status: "FAILED", error: `Payment failed: ${why}. No money was taken – please try again.` } });
    return "marked_failed";
  }
  return "ignored";
}
