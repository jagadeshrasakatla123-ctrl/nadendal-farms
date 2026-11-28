// Unit tests for the sales report in src/lib/reports.ts – run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { customerGrowth, istDate, lastPeriods, orderStatusSummary, periodStart, revenueTrend, salesReport, toCsv, type ReportOrder } from "../../src/lib/reports.ts";

const now = new Date("2026-11-27T12:00:00Z");
const o = (over: Partial<ReportOrder>): ReportOrder => ({
  createdAt: new Date("2026-11-26T10:00:00Z"), status: "DELIVERED", paymentMethod: "COD", total: 100, discount: 0, deliveryFee: 0, amountRefunded: 0, farm: "Farm A",
  items: [{ productId: "p1", name: "Tomatoes", price: 50, qty: 2, category: "vegetables" }], ...over,
});

test("sales leave out cancelled orders; refunds counted separately; empty days shown", () => {
  const r = salesReport([
    o({}),
    o({ status: "PLACED", total: 229, deliveryFee: 29, paymentMethod: "ONLINE", items: [{ productId: "p2", name: "Honey", price: 200, qty: 1, category: "honey" }], farm: "Farm B" }),
    o({ status: "CANCELLED", total: 500, amountRefunded: 500 }),
    o({ createdAt: new Date("2026-10-01T00:00:00Z"), total: 999 }), // outside the 7 days
  ], 7, now);
  assert.equal(r.totals.orders, 2);
  assert.equal(r.totals.cancelled, 1);
  assert.equal(r.totals.sales, 329);
  assert.equal(r.totals.delivered, 100);
  assert.equal(r.totals.averageOrder, 165);
  assert.equal(r.totals.itemsSold, 3);
  assert.equal(r.totals.refunded, 500);
  assert.equal(r.byDay.length, 7);
  assert.equal(r.byDay.find((d) => d.date === "2026-11-26")?.sales, 329);
  assert.deepEqual(r.topProducts.map((p) => p.key), ["Honey", "Tomatoes"]);
  assert.deepEqual(r.byMethod.map((m) => [m.key, m.units]), [["ONLINE", 1], ["COD", 1]]);
});

test("report days follow India time", () => {
  assert.equal(istDate(new Date("2026-11-26T19:00:00Z")), "2026-11-27"); // 00:30 in India
  assert.equal(istDate(new Date("2026-11-26T18:00:00Z")), "2026-11-26");
});

test("order stages: pending / completed / cancelled, from single orders or grouped counts", () => {
  assert.deepEqual(orderStatusSummary([{ status: "PLACED" }, { status: "PACKED" }, { status: "DELIVERED" }, { status: "CANCELLED" }, { status: "REFUNDED" }]), { total: 5, pending: 2, completed: 1, cancelled: 2 });
  assert.deepEqual(orderStatusSummary([{ status: "DELIVERED", count: 40 }, { status: "OUT_FOR_DELIVERY", count: 3 }, { status: "REFUND_PROCESSING", count: 1 }]), { total: 44, pending: 3, completed: 40, cancelled: 1 });
  assert.deepEqual(orderStatusSummary([]), { total: 0, pending: 0, completed: 0, cancelled: 0 });
});

test("weeks start on Monday and months on the 1st, in India time", () => {
  const sat = new Date("2026-11-28T06:00:00Z");
  assert.equal(periodStart(sat, "week"), "2026-11-23");
  assert.equal(periodStart(new Date("2026-11-29T19:00:00Z"), "week"), "2026-11-30", "00:30 Monday in India is already the new week");
  assert.equal(periodStart(new Date("2026-11-30T19:00:00Z"), "month"), "2026-12-01", "1 Dec 00:30 India time");
  assert.deepEqual(lastPeriods("week", 3, sat), ["2026-11-09", "2026-11-16", "2026-11-23"]);
  assert.deepEqual(lastPeriods("month", 3, new Date("2026-01-15T00:00:00Z")), ["2025-11-01", "2025-12-01", "2026-01-01"], "across the new year");
});

test("revenue trend leaves out cancelled orders and empty periods stay at zero", () => {
  const now = new Date("2026-11-28T06:00:00Z");
  const t = revenueTrend([
    { createdAt: new Date("2026-11-24T05:00:00Z"), status: "DELIVERED", total: 300 },
    { createdAt: new Date("2026-11-25T05:00:00Z"), status: "PLACED", total: 200 },
    { createdAt: new Date("2026-11-25T05:00:00Z"), status: "CANCELLED", total: 999 },
    { createdAt: new Date("2026-11-10T05:00:00Z"), status: "DELIVERED", total: 50 },
  ], "week", 3, now);
  assert.deepEqual(t, [{ start: "2026-11-09", orders: 1, sales: 50 }, { start: "2026-11-16", orders: 0, sales: 0 }, { start: "2026-11-23", orders: 2, sales: 500 }]);
});

test("customer growth counts new accounts per period and the running total (older accounts included)", () => {
  const now = new Date("2026-11-28T06:00:00Z");
  const g = customerGrowth([new Date("2025-01-01"), new Date("2026-10-05"), new Date("2026-11-02"), new Date("2026-11-20"), new Date("2027-01-01")], "month", 2, now);
  assert.deepEqual(g, [{ start: "2026-10-01", joined: 1, total: 2 }, { start: "2026-11-01", joined: 2, total: 4 }], "a future date is ignored");
});

test("CSV: commas, quotes and new lines are escaped; formulas can't run in Excel", () => {
  const c = toCsv([["Name", "Note"], ["Tomatoes, red", 'He said "fresh"'], ["=HYPERLINK(1)", "-5"], [12, null], ["+91", "@x"]]);
  assert.ok(c.startsWith("\uFEFF"), "BOM for Excel");
  const lines = c.slice(1).split("\r\n");
  assert.equal(lines[1], '"Tomatoes, red","He said ""fresh"""');
  assert.equal(lines[2], "'=HYPERLINK(1),'-5");
  assert.equal(lines[3], "12,");
  assert.equal(lines[4], "'+91,'@x");
});

