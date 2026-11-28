// Unit tests for the Phase 10 support, feedback, privacy and error-log rules (src/lib/supportRules.ts) – npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanErrorMessage, cleanPath, cleanRating, CUSTOMER_TOPICS, deletedPhone, deletionBlockers, feedbackProblem, feedbackSummary,
  isSupportStatus, NEEDS_ORDER, redactSecrets, statusAfterMessage, statusLabel, topicLabel,
} from "../../src/lib/supportRules.ts";

test("support statuses: a team reply waits for the customer; a customer message goes back to the team", () => {
  assert.equal(statusAfterMessage("NEW", true), "WAITING");
  assert.equal(statusAfterMessage("READ", true, "CLOSED"), "CLOSED", "the team may resolve with the reply");
  assert.equal(statusAfterMessage("READ", true, "nonsense"), "WAITING", "unknown choice → waiting");
  assert.equal(statusAfterMessage("WAITING", false), "READ");
  assert.equal(statusAfterMessage("CLOSED", false), "READ", "writing again re-opens a resolved request");
  assert.equal(statusAfterMessage("NEW", false), "NEW", "still new if the team hasn't looked yet");
  assert.equal(statusLabel("READ"), "In progress", "old 'READ' rows show as In progress");
  assert.equal(isSupportStatus("DONE"), false);
  assert.equal(topicLabel("REFUND"), "Refund request");
  assert.ok(CUSTOMER_TOPICS.includes("COMPLAINT") && NEEDS_ORDER.includes("REFUND"));
});

test("feedback: only the customer's own delivered order, within 30 days; ratings 1–5 only", () => {
  const now = new Date("2026-11-28T10:00:00Z");
  const delivered = { status: "DELIVERED", deliveredAt: new Date("2026-11-20T10:00:00Z"), customerId: "u1" };
  assert.equal(feedbackProblem(delivered, "u1", now), null);
  assert.match(feedbackProblem(delivered, "u2", now)!, /own orders/);
  assert.match(feedbackProblem({ ...delivered, status: "PACKED", deliveredAt: null }, "u1", now)!, /after it has been delivered/);
  assert.match(feedbackProblem({ ...delivered, deliveredAt: new Date("2026-10-01T10:00:00Z") }, "u1", now)!, /30 days/);
  for (const bad of [0, 6, 2.5, "x", null, "-1"]) assert.equal(cleanRating(bad), null, String(bad));
  assert.equal(cleanRating("4"), 4);
  assert.deepEqual(feedbackSummary([{ rating: 5 }, { rating: 4 }, { rating: 4 }, { rating: 9 }]), { total: 3, average: 4.3, counts: [0, 0, 0, 2, 1] });
  assert.deepEqual(feedbackSummary([]), { total: 0, average: 0, counts: [0, 0, 0, 0, 0] });
});

test("account deletion is refused while money or an order is still in progress", () => {
  const ok = { role: "CUSTOMER", deleted: false, walletBalance: 0, openOrders: 0, unfinishedRefunds: 0, paymentsInProgress: 0, heldPreorders: 0 };
  assert.deepEqual(deletionBlockers(ok), []);
  assert.match(deletionBlockers({ ...ok, openOrders: 2 })[0], /2 orders are still in progress/);
  assert.match(deletionBlockers({ ...ok, walletBalance: 150 })[0], /₹150/);
  assert.match(deletionBlockers({ ...ok, unfinishedRefunds: 1 })[0], /refund/);
  assert.match(deletionBlockers({ ...ok, paymentsInProgress: 1 })[0], /payment/);
  assert.match(deletionBlockers({ ...ok, heldPreorders: 1 })[0], /pre-order/);
  assert.equal(deletionBlockers({ ...ok, openOrders: 1, walletBalance: 5 }).length, 2, "every reason is listed");
  assert.match(deletionBlockers({ ...ok, role: "FARMER" })[0], /Only customer accounts/);
  assert.match(deletionBlockers({ ...ok, deleted: true })[0], /already been deleted/);
  assert.ok(!/^[6-9]\d{9}$/.test(deletedPhone("abc123")), "the replacement phone is never a real mobile number");
});

test("error log: phone numbers, emails, keys, passwords and card numbers are never stored", () => {
  const raw = "Failed for 9876543210 / +91 98765 43210? no: +919876543210, ravi@example.com, rzp_live_AbC123xyz, key=sk_live_abcdefgh1234, password: hunter2, card 4111 1111 1111 1111, postgresql://u:p@host:5432/db, Bearer abc.def.ghi";
  const s = redactSecrets(raw);
  for (const leak of ["9876543210", "ravi@example.com", "AbC123xyz", "sk_live_abcdefgh1234", "hunter2", "4111 1111 1111 1111", "u:p@host", "abc.def.ghi"]) assert.ok(!s.includes(leak), `${leak} → ${s}`);
  assert.match(s, /\[phone\]/);
  assert.match(s, /rzp_live_\[hidden\]/);
  assert.equal(redactSecrets("Order NF2K9QX7 failed at 12:30"), "Order NF2K9QX7 failed at 12:30", "normal text is kept");
  assert.equal(cleanErrorMessage(new TypeError("x is undefined")), "TypeError: x is undefined");
  assert.equal(cleanErrorMessage("a".repeat(900)).length, 500);
  assert.equal(cleanErrorMessage(""), "Unknown error");
  assert.equal(cleanPath("https://nadendlafarms.in/search?q=9876543210#top"), "/search", "query strings are dropped");
  assert.equal(cleanPath("/reset-password/abc"), "/reset-password/abc");
});
