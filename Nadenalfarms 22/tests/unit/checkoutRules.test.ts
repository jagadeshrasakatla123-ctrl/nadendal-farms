// Unit tests for the checkout calculations in src/lib/checkoutRules.ts and the order rules in
// src/lib/rules.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allocate, checkAddressInput, checkCouponSettings, checkSlotSettings, cleanMobile, computeBill, evaluateCoupon,
  formatAddress, initialPaymentStatus, isCheckoutKey, isIndianPin, paymentStatusAfterRefund, preorderQuote, slotCalendar,
  type BillItem, type BillSettings, type CouponRow, type SlotRow,
} from "../../src/lib/checkoutRules.ts";
import { canMove, deliveryFeeFor, ORDER_STATUSES, STATUS_LABEL, walletRuleProblem } from "../../src/lib/rules.ts";

const ADDRESS = { label: "Home", name: "Lakshmi", phone: "9876543210", house: "4-12", street: "Station Road", area: "Brodipet", landmark: "", city: "Guntur", state: "Andhra Pradesh", pin: "522002", instructions: "" };

test("PIN code: 6 digits, not starting with 0", () => {
  for (const ok of ["522002", "110001", "999999"]) assert.equal(isIndianPin(ok), true, ok);
  for (const bad of ["022002", "52200", "5220021", "52 002", "abcdef", "", null]) assert.equal(isIndianPin(bad), false, String(bad));
});

test("mobile: 10 digits starting 6–9; +91, 0 and spaces removed", () => {
  assert.equal(cleanMobile("98765 43210"), "9876543210");
  assert.equal(cleanMobile("+91-98765-43210"), "9876543210");
  assert.equal(cleanMobile("09876543210"), "9876543210");
  for (const bad of ["5876543210", "987654321", "98765432101", "", "abc"]) assert.equal(cleanMobile(bad), null, bad);
});

test("address: cleaned and accepted; each wrong field gets its own message", () => {
  const r = checkAddressInput({ ...ADDRESS, name: "  Lakshmi   Devi ", phone: "+91 98765 43210" });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.value.name, "Lakshmi Devi"); assert.equal(r.value.phone, "9876543210"); }
  const bad = checkAddressInput({ ...ADDRESS, name: "1", phone: "123", house: "", street: "x", area: "", city: "", state: "Nowhere", pin: "000000", instructions: "x".repeat(201) });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.deepEqual(Object.keys(bad.errors).sort(), ["area", "city", "house", "instructions", "name", "phone", "pin", "state", "street"]);
  assert.equal(formatAddress(ADDRESS), "4-12, Station Road, Brodipet, Guntur, Andhra Pradesh - 522002");
});

const item = (over: Partial<BillItem> = {}): BillItem => ({ productId: "p1", name: "Tomatoes", unit: "500 g", price: 40, qty: 2, farmerId: "f1", category: "vegetables", ...over });
const settings = (over: Partial<BillSettings> = {}): BillSettings => ({
  method: "COD", codAdvancePercent: 0, discount: 0, deliveryFee: 29, slotFee: 0, extraCharges: [], tax: { pricesIncludeTax: false, ratesByCategory: {} }, ...over,
});

test("bill: items + delivery; no taxes or extra charges unless configured", () => {
  const b = computeBill([item()], settings());
  assert.equal(b.subtotal, 80);
  assert.equal(b.total, 109);
  assert.deepEqual(b.lines.map((l) => l.id), ["items", "delivery"]);
  assert.equal(b.taxTotal, 0);
  assert.equal(b.payNow, 0, "cash on delivery with 0% advance: nothing now");
  assert.equal(b.balanceDue, 109);
});

test("bill: one order per farm, delivery on the first, coupon shared so parts add up exactly", () => {
  const items = [item(), item({ productId: "p2", price: 101, qty: 1, farmerId: "f2" }), item({ productId: "p3", price: 33, qty: 3, farmerId: "f3" })];
  const b = computeBill(items, settings({ discount: 31, couponCode: "SAVE" }));
  assert.equal(b.orders.length, 3);
  assert.equal(b.orders.reduce((s, o) => s + o.discount, 0), 31);
  assert.equal(b.orders.reduce((s, o) => s + o.total, 0), b.total);
  assert.equal(b.total, 80 + 101 + 99 - 31 + 29);
  assert.deepEqual(b.orders.map((o) => o.deliveryFee), [29, 0, 0]);
  assert.equal(b.lines.find((l) => l.id === "coupon")?.amount, -31);
});

test("bill: discount can never exceed the items total; slot fee, extra charges and taxes when configured", () => {
  assert.equal(computeBill([item()], settings({ discount: 500 })).total, 29);
  const b = computeBill([item({ category: "honey", price: 100, qty: 1 })], settings({
    slotFee: 10, extraCharges: [{ id: "pack", label: "Packing", amount: 5, whenBelow: 200 }], tax: { pricesIncludeTax: false, ratesByCategory: { honey: 5 } },
  }));
  assert.deepEqual(b.lines.map((l) => [l.id, l.amount]), [["items", 100], ["delivery", 29], ["slot", 10], ["charge:pack", 5], ["tax", 5]]);
  assert.equal(b.total, 149);
  const incl = computeBill([item({ category: "honey", price: 105, qty: 1 })], settings({ tax: { pricesIncludeTax: true, ratesByCategory: { honey: 5 } } }));
  assert.equal(incl.taxTotal, 0);
  assert.equal(incl.taxIncluded, 5);
});

test("bill: COD advance rounds up; online pays everything now", () => {
  const b = computeBill([item({ price: 113, qty: 1 })], settings({ deliveryFee: 0, codAdvancePercent: 20 }));
  assert.deepEqual([b.payNow, b.balanceDue], [23, 90]);
  const o = computeBill([item()], settings({ method: "ONLINE" }));
  assert.deepEqual([o.payNow, o.balanceDue], [109, 0]);
  assert.equal(computeBill([], settings()).total, 0, "empty cart: no delivery fee");
});

test("allocate: whole rupees that always add up", () => {
  for (const [amt, w] of [[10, [1, 1, 1]], [31, [80, 101, 99]], [1, [5, 5]], [0, [1, 2]]] as const) {
    const parts = allocate(amt, [...w]);
    assert.equal(parts.reduce((s, x) => s + x, 0), amt);
    assert.ok(parts.every((x) => Number.isInteger(x) && x >= 0));
  }
});

test("delivery fee: a delivery area can change the fee and the free-delivery amount", () => {
  assert.equal(deliveryFeeFor(250), 29);
  assert.equal(deliveryFeeFor(250, { deliveryFee: 15, freeDeliveryAbove: 500 }, true), 15);
  assert.equal(deliveryFeeFor(600, { deliveryFee: 15, freeDeliveryAbove: 500 }, true), 0, "first order above the area's amount");
  assert.equal(deliveryFeeFor(600, { deliveryFee: 15, freeDeliveryAbove: 500 }, false), 15, "later orders pay the area's fee");
  assert.equal(deliveryFeeFor(250, { deliveryFee: null, freeDeliveryAbove: 200 }, true), 0);
});

const coupon = (over: Partial<CouponRow> = {}): CouponRow => ({ code: "FRESH10", discountType: "PERCENT", value: 10, maxDiscount: 50, minOrderValue: 300, startsAt: null, expiresAt: null, usageLimit: null, perCustomerLimit: 1, usedCount: 0, active: true, ...over });
const now = new Date("2026-11-27T10:00:00Z");

test("coupon: percentage with a maximum, flat amount, minimum order", () => {
  assert.deepEqual(evaluateCoupon(coupon(), { subtotal: 400, now, usedByCustomer: 0 }), { ok: true, discount: 40 });
  assert.deepEqual(evaluateCoupon(coupon(), { subtotal: 900, now, usedByCustomer: 0 }), { ok: true, discount: 50 });
  assert.deepEqual(evaluateCoupon(coupon({ discountType: "FLAT", value: 75, maxDiscount: null }), { subtotal: 300, now, usedByCustomer: 0 }), { ok: true, discount: 75 });
  const short = evaluateCoupon(coupon(), { subtotal: 250, now, usedByCustomer: 0 });
  assert.equal(short.ok, false);
  if (!short.ok) assert.match(short.error, /₹50 more/);
});

test("coupon: unknown, switched off, not started, expired, used up, already used by this customer", () => {
  const ctx = { subtotal: 500, now, usedByCustomer: 0 };
  const err = (c: CouponRow | null, x = ctx) => { const r = evaluateCoupon(c, x); return r.ok ? "" : r.error; };
  assert.match(err(null), /not valid/);
  assert.match(err(coupon({ active: false })), /not valid/);
  assert.match(err(coupon({ startsAt: new Date("2026-12-01") })), /not active yet/);
  assert.match(err(coupon({ expiresAt: new Date("2026-11-01") })), /expired/);
  assert.match(err(coupon({ usageLimit: 5, usedCount: 5 })), /fully used/);
  assert.match(err(coupon(), { ...ctx, usedByCustomer: 1 }), /already used/);
  assert.equal(evaluateCoupon(coupon({ perCustomerLimit: null }), { ...ctx, usedByCustomer: 9 }).ok, true);
});

test("coupon settings: checked before saving", () => {
  assert.equal(checkCouponSettings({ code: "fresh-10", discountType: "PERCENT", value: 10 }).ok, true);
  for (const bad of [{ code: "ab", discountType: "PERCENT", value: 10 }, { code: "OK10", discountType: "PERCENT", value: 101 }, { code: "OK10", discountType: "BOGO", value: 1 },
    { code: "OK10", discountType: "FLAT", value: 0 }, { code: "OK10", discountType: "FLAT", value: 10, startsAt: "2026-12-02", expiresAt: "2026-12-01" }]) {
    assert.equal(checkCouponSettings(bad).ok, false, JSON.stringify(bad));
  }
});

const slot = (over: Partial<SlotRow> = {}): SlotRow => ({ id: "s1", label: "Morning", startTime: "07:00", endTime: "10:00", daysOfWeek: "0,1,2,3,4,5,6", cutoffMinutes: 180, capacity: null, fee: 0, active: true, sortOrder: 0, ...over });

test("delivery slots: only configured slots; cut-off, capacity and weekdays respected (India time)", () => {
  // 2026-11-27 05:00 India time (Friday) = 2026-11-26 23:30 UTC
  const t = Date.UTC(2026, 10, 26, 23, 30);
  assert.deepEqual(slotCalendar([], t, { days: 3, offsetMinutes: 330, booked: () => 0 }), []);
  const days = slotCalendar([slot(), slot({ id: "s2", label: "Evening", startTime: "17:00", endTime: "19:00", capacity: 2 })], t, { days: 2, offsetMinutes: 330, booked: (id) => (id === "s2" ? 2 : 0) });
  assert.equal(days[0].date, "2026-11-27");
  assert.equal(days[0].dayLabel, "Today");
  const today = Object.fromEntries(days[0].slots.map((s) => [s.slotId, s]));
  assert.equal(today.s1.available, false, "7 am is less than 3 hours away");
  assert.equal(today.s1.reason, "Booking closed");
  assert.equal(today.s2.reason, "Full");
  assert.equal(days[1].slots.find((s) => s.slotId === "s1")!.available, true);
  const sundays = slotCalendar([slot({ daysOfWeek: "0" })], t, { days: 3, offsetMinutes: 330, booked: () => 0 });
  assert.deepEqual(sundays.map((d) => d.date), ["2026-11-29"]);
  assert.equal(slotCalendar([slot({ active: false })], t, { days: 3, offsetMinutes: 330, booked: () => 0 }).length, 0);
});

test("delivery slot settings: checked before saving", () => {
  assert.equal(checkSlotSettings({ label: "Morning", startTime: "07:00", endTime: "10:00" }).ok, true);
  for (const bad of [{ label: "M", startTime: "07:00", endTime: "10:00" }, { label: "Morning", startTime: "7am", endTime: "10:00" }, { label: "Morning", startTime: "10:00", endTime: "09:00" },
    { label: "Morning", startTime: "07:00", endTime: "10:00", daysOfWeek: "1,8" }, { label: "Morning", startTime: "07:00", endTime: "10:00", capacity: 0 }]) {
    assert.equal(checkSlotSettings(bad).ok, false, JSON.stringify(bad));
  }
});

test("payment status: cash orders start Pending, online orders are saved only once Paid; refunds", () => {
  assert.equal(initialPaymentStatus("COD", 0, 109), "PENDING");
  assert.equal(initialPaymentStatus("ONLINE", 109, 109), "PAID");
  assert.equal(paymentStatusAfterRefund(100, 100, "PAID"), "REFUNDED");
  assert.equal(paymentStatusAfterRefund(100, 40, "PAID"), "PARTIALLY_REFUNDED");
  assert.equal(paymentStatusAfterRefund(100, 0, "PAID"), "PAID");
});

test("order statuses: every status has a label; only allowed people move an order, one step at a time", () => {
  for (const s of ORDER_STATUSES) assert.ok(STATUS_LABEL[s], s);
  assert.equal(STATUS_LABEL.PLACED, "Pending confirmation");
  assert.equal(canMove("PLACED", "CONFIRMED", "FARMER"), true);
  assert.equal(canMove("PLACED", "CONFIRMED", "CUSTOMER"), false);
  assert.equal(canMove("PLACED", "DELIVERED", "ADMIN"), false, "no skipping steps");
  assert.equal(canMove("READY_FOR_DISPATCH", "ASSIGNED", "DELIVERY"), true);
  assert.equal(canMove("OUT_FOR_DELIVERY", "DELIVERED", "FARMER"), false);
  assert.equal(canMove("CANCELLED", "REFUND_PROCESSING", "ADMIN"), true);
});

test("wallet rule: configurable – nothing is blocked unless the rule is switched on for that use", () => {
  assert.equal(walletRuleProblem(0, "WALLET_PAYMENT", { minBalance: 300, appliesTo: [] }), null);
  assert.match(walletRuleProblem(250, "COD", { minBalance: 300, appliesTo: ["COD"] })!, /₹300/);
  assert.equal(walletRuleProblem(250, "WALLET_PAYMENT", { minBalance: 300, appliesTo: ["COD"] }), null);
});

test("pre-order: 20% advance rounded up, 80% later, limit respected, only when opened", () => {
  assert.deepEqual(preorderQuote({ price: 333, preorderEnabled: true, preorderLimit: null }, 1, 0, 20), { ok: true, total: 333, advance: 67, remaining: 266 });
  assert.equal(preorderQuote({ price: 100, preorderEnabled: false, preorderLimit: null }, 1, 0, 20).ok, false);
  const full = preorderQuote({ price: 100, preorderEnabled: true, preorderLimit: 10 }, 1, 10, 20);
  assert.equal(full.ok, false);
  assert.equal(preorderQuote({ price: 100, preorderEnabled: true, preorderLimit: null }, 0, 0, 20).ok, false);
});

test("duplicate-order key: random 16–64 safe characters only", () => {
  assert.equal(isCheckoutKey("a1b2c3d4e5f6a7b8c9d0e1f2"), true);
  for (const bad of ["short", "x".repeat(65), "has spaces in it!!", 42, null]) assert.equal(isCheckoutKey(bad), false, String(bad));
});
