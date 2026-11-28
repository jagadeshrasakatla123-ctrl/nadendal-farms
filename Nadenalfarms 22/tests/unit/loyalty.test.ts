// Unit tests for Phase 8 module 3 (loyalty points): rules, earning, spending at checkout, taking back, expiry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, checkLoyaltyForm, consumeOldestFirst, DEFAULT_LOYALTY, loyaltyRulesFrom, pointsEarned, pointsToTakeBack, redeemPlan } from "../../src/lib/loyaltyRules.ts";
import { computeBill } from "../../src/lib/checkoutRules.ts";

const R = DEFAULT_LOYALTY;

test("starting rules: 1 point per ₹100, 1 point = ₹1, 12 months; owner settings override; broken values fall back", () => {
  assert.deepEqual(R, { enabled: true, earnPer100: 1, pointsPerRupee: 1, expiryMonths: 12 });
  assert.deepEqual(loyaltyRulesFrom({ "loyalty.enabled": "off", "loyalty.earnPer100": "5", "loyalty.pointsPerRupee": "4", "loyalty.expiryMonths": "6" }), { enabled: false, earnPer100: 5, pointsPerRupee: 4, expiryMonths: 6 });
  assert.deepEqual(loyaltyRulesFrom({ "loyalty.earnPer100": "-3", "loyalty.pointsPerRupee": "0", "loyalty.expiryMonths": "abc" }), R);
  assert.equal(checkLoyaltyForm({ enabled: "on", earnPer100: "2", pointsPerRupee: "1", expiryMonths: "12" }).ok, true);
  assert.match((checkLoyaltyForm({ enabled: "on", earnPer100: "2.5", pointsPerRupee: "1", expiryMonths: "12" }) as any).error, /whole number/);
  assert.match((checkLoyaltyForm({ enabled: "on", earnPer100: "2", pointsPerRupee: "0", expiryMonths: "12" }) as any).error, /₹1 off/);
  assert.match((checkLoyaltyForm({ enabled: "on", earnPer100: "2", pointsPerRupee: "1", expiryMonths: "61" }) as any).error, /1 to 60/);
});

test("earning: whole points from the items value; nothing when switched off", () => {
  assert.equal(pointsEarned(399, R), 3);
  assert.equal(pointsEarned(99, R), 0);
  assert.equal(pointsEarned(1000, { ...R, earnPer100: 5 }), 50);
  assert.equal(pointsEarned(1000, { ...R, enabled: false }), 0);
});

test("spending: never more than the customer has, never more than the items after the coupon, whole rupees", () => {
  assert.deepEqual(redeemPlan(120, 500, R), { points: 120, rupees: 120 });
  assert.deepEqual(redeemPlan(800, 500, R), { points: 500, rupees: 500 });
  assert.deepEqual(redeemPlan(7, 500, { ...R, pointsPerRupee: 4 }), { points: 4, rupees: 1 }, "4 points = ₹1: 7 points buy ₹1, 3 stay");
  assert.deepEqual(redeemPlan(0, 500, R), { points: 0, rupees: 0 });
  assert.deepEqual(redeemPlan(100, 500, { ...R, enabled: false }), { points: 0, rupees: 0 });
});

test("bill with points: shown as its own line, split across farmers' orders, delivery fee not paid with points", () => {
  const items = [
    { productId: "a", name: "A", unit: "1", price: 100, qty: 2, farmerId: "f1", category: "vegetables" },
    { productId: "b", name: "B", unit: "1", price: 100, qty: 1, farmerId: "f2", category: "vegetables" },
  ];
  const base = { method: "COD" as const, codAdvancePercent: 0, discount: 30, couponCode: "FARM10", deliveryFee: 40, slotFee: 0, extraCharges: [], tax: { pricesIncludeTax: true, ratesByCategory: {} } };
  const b = computeBill(items, { ...base, points: { rupees: 50, perRupee: 1 } });
  assert.deepEqual(b.lines.map((l) => [l.id, l.amount]), [["items", 300], ["coupon", -30], ["points", -50], ["delivery", 40]]);
  assert.equal(b.lines[2].label, "Reward points (50)");
  assert.deepEqual([b.discount, b.pointsDiscount, b.pointsUsed, b.total], [80, 50, 50, 260]);
  assert.deepEqual(b.orders.map((o) => o.pointsDiscount), [33, 17]);
  assert.equal(b.orders.reduce((s, o) => s + o.pointsUsed, 0), 50);
  for (const o of b.orders) assert.equal(o.total, o.subtotal - o.discount + o.deliveryFee + o.otherCharges + o.taxTotal);
  const capped = computeBill(items, { ...base, points: { rupees: 999, perRupee: 1 } });
  assert.deepEqual([capped.pointsDiscount, capped.total], [270, 40], "only items after the coupon; the ₹40 delivery is still paid");
  const none = computeBill(items, base);
  assert.deepEqual([none.pointsDiscount, none.pointsUsed, none.lines.some((l) => l.id === "points")], [0, 0, false]);
});

test("refunds take back what that money earned – never more than earned, never below zero", () => {
  assert.equal(pointsToTakeBack(200, 5, 0, 100, R), 2);
  assert.equal(pointsToTakeBack(2000, 5, 0, 100, R), 5, "capped at points earned");
  assert.equal(pointsToTakeBack(200, 5, 4, 100, R), 1, "already took 4 of 5");
  assert.equal(pointsToTakeBack(500, 5, 0, 2, R), 2, "only 2 left in the account (rest already spent)");
});

test("oldest-expiring points are used first; not enough → nothing taken", () => {
  const lots = [{ id: "b", remaining: 10, expiresAt: 300 }, { id: "a", remaining: 5, expiresAt: 100 }, { id: "c", remaining: 20, expiresAt: 200 }];
  assert.deepEqual(consumeOldestFirst(lots, 12), [{ id: "a", take: 5 }, { id: "c", take: 7 }]);
  assert.deepEqual(consumeOldestFirst(lots, 36), []);
  assert.equal(addMonths(new Date("2026-01-31T10:00:00Z"), 1).toISOString(), "2026-02-28T10:00:00.000Z");
  assert.equal(addMonths(new Date("2026-11-27T10:00:00Z"), 12).toISOString(), "2027-11-27T10:00:00.000Z");
});
