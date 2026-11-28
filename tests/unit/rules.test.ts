// Unit tests for the money and cancellation rules in src/lib/rules.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { canCancel, codSplit, deliveryFeeFor, freeDeliveryGap, FREE_DELIVERY_FIRST_ORDER_ONLY, FREE_DELIVERY_TEXT, FREE_DELIVERY_ABOVE, DELIVERY_FEE, DEFAULT_CATEGORIES, comingSoonFor, preorderSplit } from "../../src/lib/rules.ts";

test("delivery fee: free ONLY on the first order of ₹299 or more; every later order pays", () => {
  assert.equal(deliveryFeeFor(0), 0, "empty cart");
  assert.equal(deliveryFeeFor(FREE_DELIVERY_ABOVE - 1, null, true), DELIVERY_FEE, "first order but below ₹299");
  assert.equal(deliveryFeeFor(FREE_DELIVERY_ABOVE, null, true), 0, "first order of ₹299 → free");
  assert.equal(deliveryFeeFor(5000, null, false), DELIVERY_FEE, "a later order pays, however big");
  assert.equal(deliveryFeeFor(FREE_DELIVERY_ABOVE, null, null), DELIVERY_FEE, "signed out: the cart shows the fee; checkout decides");
  assert.equal(FREE_DELIVERY_FIRST_ORDER_ONLY, true);
  assert.equal(freeDeliveryGap(250, true), FREE_DELIVERY_ABOVE - 250);
  assert.equal(freeDeliveryGap(250, false), null, "no 'add ₹49 for free delivery' for returning customers");
  assert.equal(freeDeliveryGap(400, null), 0);
  assert.match(FREE_DELIVERY_TEXT.short, /first order above ₹299/);
});

test("cash on delivery: a 20% advance is rounded UP, parts add up to the total", () => {
  for (const total of [1, 29, 84, 113, 299, 1000, 4567]) {
    const { advance, balance } = codSplit(total, 20);
    assert.equal(advance + balance, total, `parts of ${total}`);
    assert.ok(advance >= total * 0.2, `advance never below 20% for ${total}`);
    assert.ok(advance - total * 0.2 < 1, `advance at most ₹1 above 20% for ${total}`);
  }
  assert.deepEqual(codSplit(113, 20), { advance: 23, balance: 90 });
  assert.deepEqual(codSplit(113, 0), { advance: 0, balance: 113 }, "0% = everything in cash at the door");
});

test("cancellation allowed only before harvesting", () => {
  assert.equal(canCancel("PLACED"), true);
  assert.equal(canCancel("CONFIRMED"), true);
  for (const s of ["HARVESTING", "PACKED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]) assert.equal(canCancel(s), false, s);
});

test("default categories: the client's 11 on sale + Non-Veg coming soon; never dairy", () => {
  const active = DEFAULT_CATEGORIES.filter((c) => c.status === "ACTIVE").map((c) => c.name);
  assert.deepEqual(active, ["Vegetables", "Leafy Vegetables", "Fruits", "Grains", "Pulses", "Flowers", "Eggs", "Dry Fruits", "Seeds", "Spices", "Honey"]);
  assert.deepEqual(DEFAULT_CATEGORIES.filter((c) => c.status === "COMING_SOON").map((c) => c.name), ["Non-Veg"]);
  assert.ok(!DEFAULT_CATEGORIES.some((c) => /dairy|milk/i.test(c.id + c.name)), "Nadendla Farms does not sell dairy");
  assert.ok(!DEFAULT_CATEGORIES.filter((c) => c.status === "ACTIVE").some((c) => /meat|chicken|fish|mutton|non|dairy|milk/i.test(c.id + c.name)));
  assert.equal(new Set(DEFAULT_CATEGORIES.map((c) => c.id)).size, DEFAULT_CATEGORIES.length, "ids are unique");
  assert.ok(DEFAULT_CATEGORIES.every((c) => /^[a-z0-9-]{2,40}$/.test(c.id)), "ids are link-safe");
});

test("search words point to coming-soon categories", () => {
  assert.equal(comingSoonFor("milk", DEFAULT_CATEGORIES), null, "no dairy section, not even 'coming soon'");
  assert.equal(comingSoonFor("chicken", DEFAULT_CATEGORIES)?.id, "non-veg");
  assert.equal(comingSoonFor("tomato", DEFAULT_CATEGORIES), null);
  assert.equal(comingSoonFor("chicken", DEFAULT_CATEGORIES.map((c) => ({ ...c, status: "ACTIVE" }))), null, "not once Non-Veg is open");
});

test("pre-order: 20% advance rounded UP, parts add up", () => {
  for (const total of [1, 99, 250, 1234]) {
    const { advance, remaining } = preorderSplit(total);
    assert.equal(advance + remaining, total);
    assert.ok(advance >= total * 0.2 && advance - total * 0.2 < 1);
  }
});
