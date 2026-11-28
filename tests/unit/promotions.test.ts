// Unit tests for Phase 8 module 4 (coupons and promotions). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestOffer, checkCouponSettings, computeBill, evaluateCoupon, type CouponRow } from "../../src/lib/checkoutRules.ts";
import { couponStats } from "../../src/lib/promoStats.ts";

const now = new Date("2026-11-27T10:00:00Z");
const C = (o: Partial<CouponRow>): CouponRow => ({ code: "X", discountType: "PERCENT", value: 10, maxDiscount: null, minOrderValue: 0, startsAt: null, expiresAt: null, usageLimit: null, perCustomerLimit: 1, usedCount: 0, active: true, ...o });

test("first-order-only coupons: only when the customer has no earlier (not cancelled) orders", () => {
  const c = C({ firstOrderOnly: true });
  assert.deepEqual(evaluateCoupon(c, { subtotal: 500, now, usedByCustomer: 0, previousOrders: 0 }), { ok: true, discount: 50 });
  assert.deepEqual(evaluateCoupon(c, { subtotal: 500, now, usedByCustomer: 0, previousOrders: 2 }), { ok: false, error: "This coupon is for your first order only." });
});

test("category coupons: only that category's items count, for the minimum and the discount", () => {
  const c = C({ categoryId: "fruits", value: 20, minOrderValue: 200 });
  assert.deepEqual(evaluateCoupon(c, { subtotal: 900, now, usedByCustomer: 0, categorySubtotal: 300, categoryName: "Fruits" }), { ok: true, discount: 60 });
  assert.match((evaluateCoupon(c, { subtotal: 900, now, usedByCustomer: 0, categorySubtotal: 0, categoryName: "Fruits" }) as any).error, /only for Fruits items/);
  assert.match((evaluateCoupon(c, { subtotal: 900, now, usedByCustomer: 0, categorySubtotal: 150, categoryName: "Fruits" }) as any).error, /Add Fruits items worth ₹50 more/);
  // the bill shares a category discount only across the orders that have that category
  const items = [
    { productId: "a", name: "Mango", unit: "1", price: 300, qty: 1, farmerId: "f1", category: "fruits" },
    { productId: "b", name: "Rice", unit: "1", price: 600, qty: 1, farmerId: "f2", category: "grains" },
  ];
  const b = computeBill(items, { method: "COD", codAdvancePercent: 0, discount: 60, couponCode: "FRUIT20", couponCategory: "fruits", deliveryFee: 0, slotFee: 0, extraCharges: [], tax: { pricesIncludeTax: true, ratesByCategory: {} } });
  assert.deepEqual(b.orders.map((o) => o.discount), [60, 0]);
});

test("free-delivery coupons save the delivery charge; refused when delivery is already free", () => {
  const c = C({ discountType: "FREE_DELIVERY", value: 0, minOrderValue: 100 });
  assert.deepEqual(evaluateCoupon(c, { subtotal: 150, now, usedByCustomer: 0, deliveryFee: 30 }), { ok: true, discount: 30, freeDelivery: true });
  assert.deepEqual(evaluateCoupon(c, { subtotal: 600, now, usedByCustomer: 0, deliveryFee: 0 }), { ok: false, error: "Delivery is already free for this order." });
  const items = [{ productId: "a", name: "A", unit: "1", price: 150, qty: 1, farmerId: "f1", category: "vegetables" }];
  const b = computeBill(items, { method: "COD", codAdvancePercent: 0, discount: 0, couponCode: "FREESHIP", freeDeliveryBy: "FREESHIP", deliveryFee: 0, slotFee: 0, extraCharges: [], tax: { pricesIncludeTax: true, ratesByCategory: {} } });
  assert.deepEqual(b.lines.find((l) => l.id === "delivery"), { id: "delivery", label: "Delivery charge (coupon FREESHIP)", amount: 0, note: "FREE" });
  assert.equal(b.total, 150);
});

test("automatic offers: the biggest saving wins; ties go to the first code (stable)", () => {
  assert.deepEqual(bestOffer([{ code: "B10", discount: 40 }, { code: "A50", discount: 50 }, { code: "C50", discount: 50 }]), { code: "A50", discount: 50 });
  assert.equal(bestOffer([]), null);
});

test("admin settings: free delivery needs no value; automatic offers need a description; category ids are checked", () => {
  const ok = checkCouponSettings({ code: "freeship", discountType: "FREE_DELIVERY", value: "", minOrderValue: "100", autoApply: "on", description: "Free delivery above ₹100" });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual([ok.value.code, ok.value.value, ok.value.autoApply, ok.value.firstOrderOnly, ok.value.categoryId], ["FREESHIP", 0, true, false, null]);
  assert.match((checkCouponSettings({ code: "AUTO5", discountType: "PERCENT", value: "5", autoApply: "on" }) as any).error, /description/);
  assert.match((checkCouponSettings({ code: "BAD", discountType: "PERCENT", value: "5", categoryId: "<x>" }) as any).error, /category/);
  assert.match((checkCouponSettings({ code: "BAD", discountType: "BOGO", value: "5" }) as any).error, /FREE_DELIVERY/);
  const fruit = checkCouponSettings({ code: "FRUIT20", discountType: "PERCENT", value: "20", categoryId: "fruits", firstOrderOnly: "on" });
  assert.ok(fruit.ok && fruit.value.categoryId === "fruits" && fruit.value.firstOrderOnly);
});

test("coupon performance: uses, different customers, money saved and sales – cancelled checkouts don't count", () => {
  const s = couponStats(
    [
      { couponId: "c1", userId: "u1", groupId: "g1", discount: 50, releasedAt: null },
      { couponId: "c1", userId: "u1", groupId: "g2", discount: 30, releasedAt: null },
      { couponId: "c1", userId: "u2", groupId: "g3", discount: 40, releasedAt: new Date() },
    ],
    [
      { groupId: "g1", total: 450, status: "DELIVERED" }, { groupId: "g1", total: 100, status: "CANCELLED" },
      { groupId: "g2", total: 270, status: "PLACED" }, { groupId: "g3", total: 360, status: "CANCELLED" },
    ],
  );
  assert.deepEqual(s.get("c1"), { uses: 2, customers: 1, saved: 80, sales: 720, cancelled: 1 });
});
