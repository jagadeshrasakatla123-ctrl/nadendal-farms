import { createHmac, timingSafeEqual } from "node:crypto";

// RAZORPAY SIGNATURE CHECKS – proof that a "payment succeeded" message really came from Razorpay.
// Kept in its own small file so it can be unit-tested (tests/unit/razorpaySignature.test.ts).
// Docs: https://razorpay.com/docs/payments/server-integration/nodejs/payment-gateway/build-integration/#verify-payment-signature
//       https://razorpay.com/docs/webhooks/validate-test/

function safeEqualHex(expected: string, received: string) {
  if (typeof received !== "string" || expected.length !== received.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received));
}

/** Checkout success: HMAC_SHA256(order_id + "|" + payment_id, key_secret) must equal the signature. */
export function checkoutSignatureValid(orderId: string, paymentId: string, signature: string, keySecret: string) {
  if (!keySecret || !orderId || !paymentId) return false;
  const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook: HMAC_SHA256(raw request body, webhook_secret) must equal the X-Razorpay-Signature header. */
export function webhookSignatureValid(rawBody: string, signature: string | null, webhookSecret: string) {
  if (!webhookSecret || !signature) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
