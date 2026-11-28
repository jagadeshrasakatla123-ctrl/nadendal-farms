// Unit tests for Phase 8 module 2 (recommendations from real orders). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { boughtTogether, buyAgainOrder, MIN_CUSTOMERS, pick } from "../../src/lib/recommendRules.ts";

const baskets = [
  { customer: "c1", items: ["tomato", "onion", "chilli"] },
  { customer: "c2", items: ["tomato", "onion"] },
  { customer: "c3", items: ["tomato", "onion", "honey"] },
  { customer: "c3", items: ["tomato", "honey"] }, // same customer again: still ONE customer for honey
  { customer: "c4", items: ["rice", "dal"] },
];

test("bought together counts DIFFERENT customers and hides pairs seen with fewer than 2", () => {
  assert.equal(MIN_CUSTOMERS, 2);
  assert.deepEqual(boughtTogether(baskets, ["tomato"]), [{ id: "onion", customers: 3 }]);
  assert.deepEqual(boughtTogether(baskets, ["tomato"], 1).map((x) => x.id), ["onion", "chilli", "honey"], "honey: one customer (c3) even though bought twice");
  assert.deepEqual(boughtTogether(baskets, ["rice"]), [], "one customer only → nothing claimed");
  assert.deepEqual(boughtTogether(baskets, ["mango"]), [], "never bought → nothing");
});

test("several seeds (a cart): the seeds themselves are never suggested", () => {
  const r = boughtTogether(baskets, ["tomato", "onion"], 1).map((x) => x.id);
  assert.ok(!r.includes("tomato") && !r.includes("onion"));
  assert.deepEqual(r, ["chilli", "honey"]);
});

test("buy again: most often first, then most recent", () => {
  assert.deepEqual(buyAgainOrder([
    { id: "rice", orderedAt: 1 }, { id: "tomato", orderedAt: 5 }, { id: "rice", orderedAt: 2 }, { id: "honey", orderedAt: 9 },
  ]), ["rice", "honey", "tomato"]);
  assert.deepEqual(buyAgainOrder([]), []);
});

test("pick: only allowed (on sale) items, no repeats, nothing excluded, at most the limit", () => {
  const onSale = new Set(["a", "b", "c", "d"]);
  assert.deepEqual(pick(["a", "x", "b", "a", "c", "d"], (id) => onSale.has(id), ["b"], 2), ["a", "c"]);
  assert.deepEqual(pick([], () => true, [], 5), []);
});
