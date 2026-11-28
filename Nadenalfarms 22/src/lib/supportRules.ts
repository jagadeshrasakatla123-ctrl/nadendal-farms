// SUPPORT, FEEDBACK, PRIVACY AND ERROR-LOG RULES (Phase 10) – plain functions with no database,
// so they are unit tested (npm test). The database parts are in support.ts, accountDeletion.ts and errorLog.ts.

// ---- Support requests (the Enquiry table) ----
export const SUPPORT_TOPICS = ["ORDER", "COMPLAINT", "REFUND", "FARMER", "DELIVERY", "BULK", "OTHER"] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];
export const TOPIC_LABEL: Record<SupportTopic, string> = {
  ORDER: "Question about an order",
  COMPLAINT: "Complaint",
  REFUND: "Refund request",
  FARMER: "Selling as a farmer",
  DELIVERY: "Delivery",
  BULK: "Bulk order",
  OTHER: "Other",
};
/** Topics a signed-in customer can choose on "My support requests" (farmer / bulk enquiries use the Contact page). */
export const CUSTOMER_TOPICS: SupportTopic[] = ["ORDER", "COMPLAINT", "REFUND", "DELIVERY", "OTHER"];
/** These must be about one of the customer's own orders. */
export const NEEDS_ORDER: SupportTopic[] = ["REFUND"];

// "READ" is the old name for "In progress" – kept so messages saved before Phase 10 still show correctly.
export const SUPPORT_STATUSES = ["NEW", "READ", "WAITING", "CLOSED"] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export const SUPPORT_STATUS_LABEL: Record<SupportStatus, string> = {
  NEW: "New",
  READ: "In progress",
  WAITING: "Waiting for customer",
  CLOSED: "Resolved",
};
export const isSupportStatus = (s: unknown): s is SupportStatus => (SUPPORT_STATUSES as readonly string[]).includes(String(s));
export const isSupportTopic = (s: unknown): s is SupportTopic => (SUPPORT_TOPICS as readonly string[]).includes(String(s));
export const topicLabel = (t: string) => (isSupportTopic(t) ? TOPIC_LABEL[t] : t);
export const statusLabel = (s: string) => (isSupportStatus(s) ? SUPPORT_STATUS_LABEL[s] : s);

/** Status after a new message: a customer writing re-opens the request; a team reply waits for the customer. */
export function statusAfterMessage(current: string, fromTeam: boolean, teamChose?: string): SupportStatus {
  if (fromTeam) return isSupportStatus(teamChose) ? teamChose : "WAITING";
  return current === "NEW" ? "NEW" : "READ"; // the customer answered: back to the team
}

export const MAX_SUPPORT_MESSAGE = 2000;
export const MAX_OPEN_REQUESTS = 10; // per customer, so the inbox can't be flooded

// ---- Feedback ----
export const FEEDBACK_WINDOW_DAYS = 30; // a delivered order can be rated for 30 days
export const MAX_FEEDBACK_COMMENT = 600;

export function feedbackProblem(o: { status: string; deliveredAt: Date | null; customerId: string }, userId: string, now = new Date()): string | null {
  if (o.customerId !== userId) return "You can only rate your own orders.";
  if (o.status !== "DELIVERED" || !o.deliveredAt) return "You can rate an order after it has been delivered.";
  if (now.getTime() - o.deliveredAt.getTime() > FEEDBACK_WINDOW_DAYS * 86_400_000) return `Orders can be rated for ${FEEDBACK_WINDOW_DAYS} days after delivery.`;
  return null;
}
export function cleanRating(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}
export function feedbackSummary(rows: { rating: number }[]) {
  const counts = [0, 0, 0, 0, 0]; // 1★ … 5★
  for (const r of rows) if (r.rating >= 1 && r.rating <= 5) counts[r.rating - 1]++;
  const total = counts.reduce((s, x) => s + x, 0);
  const average = total ? Math.round((counts.reduce((s, x, i) => s + x * (i + 1), 0) / total) * 10) / 10 : 0;
  return { total, average, counts };
}

// ---- Deleting a customer's personal data ----
export interface DeletionFacts {
  role: string;
  deleted: boolean;
  walletBalance: number;
  openOrders: number; // orders not yet delivered / cancelled / refunded
  unfinishedRefunds: number; // refunds not yet completed
  paymentsInProgress: number; // online payments started in the last hour and not finished
  heldPreorders: number; // pre-orders booked (advance paid) or being paid right now
}
/** Why the account can't be deleted yet (empty = it can). Each reason protects the customer's money or an order. */
export function deletionBlockers(f: DeletionFacts): string[] {
  if (f.deleted) return ["This account has already been deleted."];
  if (f.role !== "CUSTOMER") return ["Only customer accounts can be deleted here. Farmers, delivery partners and team members: please contact Nadendla Farms."];
  const out: string[] = [];
  if (f.openOrders > 0) out.push(`${f.openOrders} order${f.openOrders === 1 ? " is" : "s are"} still in progress. Please wait until ${f.openOrders === 1 ? "it is" : "they are"} delivered or cancelled.`);
  if (f.unfinishedRefunds > 0) out.push("A refund is still being processed. Please wait until it is complete.");
  if (f.paymentsInProgress > 0) out.push("An online payment was started in the last hour. Please wait an hour and try again.");
  if (f.walletBalance > 0) out.push(`Your wallet still has ₹${f.walletBalance}. Please use it or contact us to get it back first – deleting the account would lose it.`);
  if (f.heldPreorders > 0) out.push("You have a pre-order with an advance paid. Please contact us first.");
  return out;
}
export const DELETED_NAME = "Deleted customer";
export const deletedPhone = (userId: string) => `deleted-${userId}`; // never a real mobile number, stays unique

// ---- Error log ----
/** Removes things that must never be stored: phone numbers, emails, keys, tokens, passwords, card-like numbers. */
export function redactSecrets(input: string): string {
  return input
    .replace(/\b(rzp_(?:live|test)_)[A-Za-z0-9]+/g, "$1[hidden]")
    .replace(/\b(sk|pk|re|key|whsec)_[A-Za-z0-9_-]{8,}/gi, "[hidden key]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [hidden]")
    .replace(/(password|passwd|secret|token|otp|authorization|cookie)(["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi, "$1$2[hidden]")
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgresql://[hidden]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[number]")
    .replace(/(?<!\d)(?:\+?91[ -]?)?[6-9]\d{9}(?!\d)/g, "[phone]");
}
export function cleanErrorMessage(err: unknown, max = 500): string {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : typeof err === "string" ? err : (() => { try { return JSON.stringify(err); } catch { return String(err); } })();
  return redactSecrets(raw ?? "Unknown error").replace(/\s+/g, " ").trim().slice(0, max) || "Unknown error";
}
/** Keeps only the path of a URL (no query string – it may hold search words, tokens or phone numbers). */
export function cleanPath(p: unknown): string {
  const s = String(p ?? "");
  const path = s.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0];
  return redactSecrets(path).slice(0, 200);
}
export const ERROR_SOURCES = ["PAGE", "API", "ACTION", "PAYMENT", "NOTIFY", "CLIENT", "OTHER"] as const;
export type ErrorSource = (typeof ERROR_SOURCES)[number];
export const ERROR_KEEP_DAYS = 90;
