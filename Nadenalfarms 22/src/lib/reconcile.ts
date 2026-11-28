import "server-only";
import { db } from "./db";
import { fetchOrderPayments } from "./payments";
import { fulfilPayment } from "./fulfil";

// STUCK PAYMENT CHECK
// If a customer paid but their browser never reported back (closed tab, lost signal) and the
// webhook didn't arrive either, the Payment row stays "CREATED". This asks Razorpay directly:
//   - captured payment found (right amount)  → create the order / wallet top-up (fulfilPayment)
//   - nothing paid after 24 hours            → mark EXPIRED
//   - test-mode ("demo_order_…") payments    → EXPIRED after 1 hour (no gateway to ask)
// Run it from the admin panel, or on a schedule via POST /api/payments/reconcile.

const HOUR = 60 * 60 * 1000;

export async function reconcilePayments() {
  const now = Date.now();
  const stuck = await db.payment.findMany({
    where: { status: { in: ["CREATED", "FAILED"] }, createdAt: { lt: new Date(now - 10 * 60 * 1000) } },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  const report = { checked: stuck.length, rescued: 0, expired: 0, unreachable: 0, notes: [] as string[] };

  for (const p of stuck) {
    const age = now - p.createdAt.getTime();
    if (p.gatewayOrderId.startsWith("demo_order_")) {
      if (age > HOUR) { await expire(p.id, "Test payment never completed"); report.expired++; }
      continue;
    }
    const payments = await fetchOrderPayments(p.gatewayOrderId);
    if (!payments) { report.unreachable++; continue; }
    const captured = payments.find((x) => x.status === "captured");
    if (captured) {
      if (captured.amount !== p.amount) {
        report.notes.push(`${p.gatewayOrderId}: captured ₹${captured.amount} but expected ₹${p.amount} – check manually`);
        continue;
      }
      const r = await fulfilPayment(p.gatewayOrderId, captured.id);
      if (r.ok === true) report.rescued++;
      else if (r.ok === false) report.notes.push(`${p.gatewayOrderId}: ${r.error}`);
      continue;
    }
    if (age > 24 * HOUR) { await expire(p.id, "No successful payment within 24 hours"); report.expired++; }
  }
  // Pre-orders whose online advance never came (24 hours) are closed. No money was taken; if the bank still
  // takes it later, fulfilPayment puts it in the wallet.
  const closed = await db.preorderRecord.updateMany({ where: { status: "ADVANCE_PENDING", createdAt: { lt: new Date(now - 24 * HOUR) } }, data: { status: "CANCELLED", cancelReason: "The advance payment was never completed", cancelledAt: new Date() } });
  if (closed.count) report.notes.push(`pre-orders not paid in 24 h closed: ${closed.count}`);
  // Refunds that were saved but never reached Razorpay (e.g. the server restarted) are sent now.
  const unsent = await db.refund.findMany({ where: { status: "PENDING", gatewayRefundId: null, createdAt: { lt: new Date(now - 5 * 60 * 1000) } }, take: 20 });
  for (const r of unsent) {
    const { submitRefund } = await import("./refunds");
    const after = await submitRefund(r.id);
    report.notes.push(`refund ${r.id.slice(-6)}: ${after?.status ?? "?"}`);
  }
  // Emails / SMS still waiting to be sent.
  const { deliverPending } = await import("./notify");
  const sent = await deliverPending();
  if (sent.checked) report.notes.push(`messages: ${sent.sent} sent, ${sent.failed} failed`);
  return report;
}

async function expire(id: string, reason: string) {
  await db.payment.updateMany({ where: { id, status: { in: ["CREATED", "FAILED"] } }, data: { status: "EXPIRED", failureReason: reason } });
}
