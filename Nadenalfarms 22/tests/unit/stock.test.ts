// Unit tests for Phase 8 module 5 (inventory automation). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { alertLevel, stockEvents, stockForecast } from "../../src/lib/stockRules.ts";
import { LOW_STOCK_AT } from "../../src/lib/productRules.ts";

test("alert level: each product's own, or the shop default", () => {
  assert.equal(alertLevel({ lowStockAt: null }, LOW_STOCK_AT), LOW_STOCK_AT);
  assert.equal(alertLevel({ lowStockAt: 25 }, LOW_STOCK_AT), 25);
  assert.equal(alertLevel({ lowStockAt: 0 }, LOW_STOCK_AT), 0, "0 = only when sold out");
});

test("low-stock alert: once when crossing the level, not again until stock is back above it", () => {
  assert.deepEqual(stockEvents(12, 10, 10, false), { lowStock: true, clearAlert: false, backInStock: false });
  assert.equal(stockEvents(10, 9, 10, true).lowStock, false, "already told");
  assert.equal(stockEvents(5, 8, 10, false).lowStock, false, "going up is not an alert");
  assert.deepEqual(stockEvents(9, 30, 10, true), { lowStock: false, clearAlert: true, backInStock: false });
  assert.equal(stockEvents(3, 0, 10, false).lowStock, true, "sold out");
});

test("back in stock: only when it goes from sold out to available", () => {
  assert.equal(stockEvents(0, 5, 10, true).backInStock, true);
  assert.equal(stockEvents(2, 5, 10, true).backInStock, false);
  assert.equal(stockEvents(0, 0, 10, true).backInStock, false);
});

test("days of stock left from real sales; no guess when nothing sold", () => {
  assert.deepEqual(stockForecast(30, 28, 14), { perDay: 2, daysLeft: 15, restock: 0 });
  assert.deepEqual(stockForecast(5, 42, 14), { perDay: 3, daysLeft: 1, restock: 16 });
  assert.deepEqual(stockForecast(40, 0, 14), { perDay: 0, daysLeft: null, restock: 0 });
});
