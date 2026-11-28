// Unit tests for the pre-order rules in src/lib/preorderRules.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bookingProblem, customerCanCancel, MAX_PREORDER_QTY, preorderQuote, teamCanAct, unitsLeft } from "../../src/lib/preorderRules.ts";
import { PREORDER_ADVANCE_PERCENT } from "../../src/lib/rules.ts";

const open = { preorderEnabled: true, isActive: true, deletedAt: null, preorderLimit: null, farmerApproved: true, categoryOk: true };

test("pre-order money: 20% advance of items + delivery, rounded UP; the rest on delivery; parts add up", () => {
  assert.equal(PREORDER_ADVANCE_PERCENT, 20);
  assert.deepEqual(preorderQuote(120, 3, 29, 20), { items: 360, deliveryFee: 29, total: 389, advance: 78, remaining: 311 });
  assert.deepEqual(preorderQuote(150, 2, 0, 20), { items: 300, deliveryFee: 0, total: 300, advance: 60, remaining: 240 });
  for (const [price, qty, fee] of [[1, 1, 0], [33, 7, 29], [999, 20, 0]]) {
    const q = preorderQuote(price, qty, fee, 20);
    assert.equal(q.advance + q.remaining, q.total);
    assert.ok(q.advance >= q.total * 0.2 && q.advance < q.total * 0.2 + 1);
  }
});

test("booking checks: product open, quantity 1–20, booking limit", () => {
  assert.equal(bookingProblem(open, 3, 0), null);
  assert.match(bookingProblem(null, 1, 0)!, /not available/);
  assert.match(bookingProblem({ ...open, isActive: false }, 1, 0)!, /not available/);
  assert.match(bookingProblem({ ...open, categoryOk: false }, 1, 0)!, /not available/, "hidden / coming-soon / dairy category");
  assert.match(bookingProblem({ ...open, farmerApproved: false }, 1, 0)!, /not available/);
  assert.match(bookingProblem({ ...open, preorderEnabled: false }, 1, 0)!, /closed/);
  for (const bad of [0, -1, 1.5, "x", MAX_PREORDER_QTY + 1]) assert.match(bookingProblem(open, bad, 0)!, /quantity/, String(bad));
  const limited = { ...open, preorderLimit: 10 };
  assert.equal(bookingProblem(limited, 7, 3), null, "exactly fills the harvest");
  assert.match(bookingProblem(limited, 8, 3)!, /Only 7 left/);
  assert.match(bookingProblem(limited, 1, 10)!, /fully booked/);
  assert.deepEqual([unitsLeft(10, 3), unitsLeft(10, 12), unitsLeft(null, 50)], [7, 0, null]);
});

test("who can do what: customers cancel only paid bookings; the team acts only on paid bookings", () => {
  assert.deepEqual(["ADVANCE_PENDING", "ADVANCE_PAID", "CONVERTED", "CANCELLED"].map(customerCanCancel), [false, true, false, false]);
  assert.deepEqual(["ADVANCE_PENDING", "ADVANCE_PAID", "CONVERTED", "CANCELLED"].map(teamCanAct), [false, true, false, false]);
});
