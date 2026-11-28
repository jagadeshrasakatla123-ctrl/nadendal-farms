import "server-only";
import { checkoutSignatureValid, webhookSignatureValid } from "./razorpaySignature";
import { logError } from "./errorLog";

// ONLINE PAYMENTS (Razorpay – UPI, cards, net-banking, wallets)
// ------------------------------------------------------------------
// This file is the ONLY place that talks to the payment provider. To use another provider later,
// replace the functions below (createGatewayOrder, verifyGatewaySignature, verifyWebhook,
// fetchOrderPayments) – the checkout, order and wallet code does not need to change.
// The full Razorpay go-live work is Phase 5.
//
// Modes (decided by .env):
//   off  – no keys: online payment is switched OFF and shown as "not set up yet". (Default.)
//   demo – no keys + PAYMENTS_TEST_WINDOW="yes": a clearly labelled test pop-up for developers.
//          No gateway, no money. Never available when NODE_ENV=production.
//   test – rzp_test_ keys: the real Razorpay window in TEST mode (test cards/UPI, no real money).
//   live – rzp_live_ keys: real money. BLOCKED unless RAZORPAY_ALLOW_LIVE="yes", which must only be
//          set after the client supplies verified live keys and approves going live.
// The secret key is used only here, on the server. Only the public key id goes to the browser.

const KEY_ID = process.env.RAZORPAY_KEY_ID?.trim() ?? "";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";
const ALLOW_LIVE = process.env.RAZORPAY_ALLOW_LIVE?.trim().toLowerCase() === "yes";
const TEST_WINDOW = process.env.PAYMENTS_TEST_WINDOW?.trim().toLowerCase() === "yes" && process.env.NODE_ENV !== "production";
const API = "https://api.razorpay.com/v1";

export type PayMode = "off" | "demo" | "test" | "live";

export function paymentsConfig(): { mode: PayMode; problem: string | null } {
  if (!KEY_ID && !KEY_SECRET) return { mode: TEST_WINDOW ? "demo" : "off", problem: null };
  if (!KEY_ID || !KEY_SECRET) return { mode: "demo", problem: "Razorpay is half set up: both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are needed." };
  if (KEY_ID.startsWith("rzp_test_")) return { mode: "test", problem: null };
  if (KEY_ID.startsWith("rzp_live_")) {
    return ALLOW_LIVE
      ? { mode: "live", problem: null }
      : { mode: "live", problem: "Live Razorpay keys are blocked. Use rzp_test_ keys, or set RAZORPAY_ALLOW_LIVE=\"yes\" only after the client approves going live." };
  }
  return { mode: "demo", problem: "RAZORPAY_KEY_ID does not look like a Razorpay key (rzp_test_… or rzp_live_…)." };
}

export const paymentsDemoMode = () => paymentsConfig().mode === "demo";
export const publicKeyId = () => (paymentsConfig().mode === "test" || paymentsConfig().mode === "live" ? KEY_ID : "");
/** Name saved on Payment.provider */
export const providerName = () => (paymentsDemoMode() ? "TEST" : "RAZORPAY");

/** Can customers pay online right now? Shown on the checkout and wallet pages. */
export function onlinePaymentStatus(): { available: boolean; test: boolean; reason: string | null } {
  const { mode, problem } = paymentsConfig();
  if (problem) return { available: false, test: false, reason: "Online payment is not set up correctly yet. Please choose another way to pay." };
  if (mode === "off") return { available: false, test: false, reason: "Online payment (UPI / card) is not set up yet." };
  if (mode === "demo" && process.env.NODE_ENV === "production") return { available: false, test: false, reason: "Online payment (UPI / card) is not set up yet." };
  return { available: true, test: mode !== "live", reason: null };
}

/** Stops payments early with a clear message when the setup is wrong or unsafe. */
function assertUsable() {
  const { problem } = paymentsConfig();
  if (problem) console.error("[payments]", problem);
  const s = onlinePaymentStatus();
  if (!s.available) throw new Error(`${s.reason} Please choose another way to pay.`);
}

const auth = () => "Basic " + Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString("base64");

/** Ask Razorpay to create an order for `amount` rupees. Returns Razorpay's order id. */
export async function createGatewayOrder(amount: number, receipt: string, notes: Record<string, string> = {}): Promise<string> {
  assertUsable();
  if (!Number.isInteger(amount) || amount < 1 || amount > 500000) throw new Error("Invalid payment amount.");
  if (paymentsDemoMode()) {
    const { randomBytes } = await import("node:crypto");
    return `demo_order_${randomBytes(8).toString("hex")}`;
  }
  const res = await fetch(`${API}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth() },
    // Razorpay counts in paise (1 rupee = 100 paise)
    body: JSON.stringify({ amount: amount * 100, currency: "INR", receipt: receipt.slice(0, 40), notes }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!res || !res.ok) {
    await logError("PAYMENT", "razorpay/orders", `Create order failed (HTTP ${res?.status ?? "no answer"})`);
    throw new Error("Could not start the payment. Please try again.");
  }
  const data = (await res.json()) as { id: string };
  return data.id;
}

/** Check that Razorpay really sent this success message (stops fake "paid" requests). */
export function verifyGatewaySignature(gatewayOrderId: string, paymentId: string, signature: string) {
  if (paymentsConfig().mode === "off") return false; // online payment is switched off: nothing can be "paid"
  if (paymentsDemoMode()) {
    return process.env.NODE_ENV !== "production" && gatewayOrderId.startsWith("demo_order_") && paymentId.startsWith("demo_pay_");
  }
  return checkoutSignatureValid(gatewayOrderId, paymentId, signature, KEY_SECRET);
}

export const webhookConfigured = () => WEBHOOK_SECRET.length > 0;
export function verifyWebhook(rawBody: string, signature: string | null) {
  return webhookSignatureValid(rawBody, signature, WEBHOOK_SECRET);
}

/** Payments Razorpay has recorded for one of our orders (used to rescue stuck payments). */
export async function fetchOrderPayments(gatewayOrderId: string): Promise<{ id: string; status: string; amount: number }[] | null> {
  const { mode, problem } = paymentsConfig();
  if (mode === "off" || mode === "demo" || problem) return null;
  const res = await fetch(`${API}/orders/${encodeURIComponent(gatewayOrderId)}/payments`, {
    headers: { Authorization: auth() },
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!res || !res.ok) return null;
  const data = (await res.json()) as { items?: { id: string; status: string; amount: number }[] };
  return (data.items ?? []).map((p) => ({ id: p.id, status: p.status, amount: Math.round(p.amount / 100) }));
}

/**
 * Ask Razorpay to refund `amount` rupees of a captured payment back to the customer's UPI / card / bank.
 * Razorpay answers at once (status "pending" or "processed"); the final result also arrives by webhook
 * (refund.processed / refund.failed). Only for real Razorpay payments (test or live keys).
 */
export async function createGatewayRefund(gatewayPaymentId: string, amount: number, notes: Record<string, string> = {}):
  Promise<{ ok: true; refundId: string; status: string } | { ok: false; error: string }> {
  const { mode, problem } = paymentsConfig();
  if (problem || (mode !== "test" && mode !== "live")) return { ok: false, error: "Refunds to the original payment method need Razorpay keys." };
  if (mode === "live" && !ALLOW_LIVE) return { ok: false, error: "Live Razorpay keys are blocked." };
  if (!Number.isInteger(amount) || amount < 1) return { ok: false, error: "Invalid refund amount." };
  if (!/^pay_[A-Za-z0-9]+$/.test(gatewayPaymentId)) return { ok: false, error: "Not a Razorpay payment id." };
  const res = await fetch(`${API}/payments/${encodeURIComponent(gatewayPaymentId)}/refund`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth() },
    body: JSON.stringify({ amount: amount * 100, speed: "normal", notes }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  const data = res ? ((await res.json().catch(() => null)) as { id?: string; status?: string; error?: { description?: string } } | null) : null;
  if (!res || !res.ok || !data?.id) {
    await logError("PAYMENT", "razorpay/refunds", `Refund failed (HTTP ${res?.status ?? "no answer"}) ${data?.error?.description ?? ""}`);
    return { ok: false, error: data?.error?.description ? `Razorpay: ${data.error.description}`.slice(0, 300) : "Could not reach Razorpay. Try again later." };
  }
  return { ok: true, refundId: data.id, status: data.status ?? "pending" };
}

/** The payment method Razorpay reports for a payment (upi, card, netbanking, wallet, emi…), lower-case. */
export const cleanMethod = (m: unknown) => (typeof m === "string" && /^[a-z_]{2,20}$/.test(m) ? m : null);
