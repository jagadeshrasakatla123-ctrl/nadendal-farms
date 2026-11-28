// SALES REPORT – pure calculations over real orders (no database here, so it is unit-tested).
// "Sales" = the totals of orders that were not cancelled. Refunds are shown separately.

export interface ReportOrder {
  createdAt: Date;
  status: string;
  paymentMethod: string;
  total: number;
  discount: number;
  deliveryFee: number;
  amountRefunded: number;
  farm: string;
  items: { productId: string; name: string; price: number; qty: number; category: string }[];
}

const CLOSED_BAD = ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"];
const IST = 330 * 60_000;
export const istDate = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);

export function salesReport(orders: ReportOrder[], days: number, now = new Date()) {
  const from = new Date(now.getTime() - days * 86_400_000);
  const inRange = orders.filter((o) => o.createdAt >= from && o.createdAt <= now);
  const live = inRange.filter((o) => !CLOSED_BAD.includes(o.status));
  const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

  const byDayMap = new Map<string, { orders: number; sales: number }>();
  for (let i = days - 1; i >= 0; i--) byDayMap.set(istDate(new Date(now.getTime() - i * 86_400_000)), { orders: 0, sales: 0 });
  for (const o of live) {
    const d = byDayMap.get(istDate(o.createdAt));
    if (d) { d.orders++; d.sales += o.total; }
  }

  const group = <K extends string>(rows: { key: K; units: number; revenue: number }[]) => {
    const m = new Map<K, { key: K; units: number; revenue: number }>();
    for (const r of rows) { const g = m.get(r.key) ?? { key: r.key, units: 0, revenue: 0 }; g.units += r.units; g.revenue += r.revenue; m.set(r.key, g); }
    return [...m.values()].sort((a, b) => b.revenue - a.revenue || b.units - a.units);
  };
  const lines = live.flatMap((o) => o.items.map((i) => ({ ...i, farm: o.farm })));

  return {
    from, to: now, days,
    totals: {
      orders: live.length,
      cancelled: inRange.length - live.length,
      sales: sum(live.map((o) => o.total)),
      delivered: sum(live.filter((o) => o.status === "DELIVERED").map((o) => o.total)),
      averageOrder: live.length ? Math.round(sum(live.map((o) => o.total)) / live.length) : 0,
      itemsSold: sum(lines.map((l) => l.qty)),
      discounts: sum(live.map((o) => o.discount)),
      deliveryFees: sum(live.map((o) => o.deliveryFee)),
      refunded: sum(inRange.map((o) => o.amountRefunded)),
    },
    byDay: [...byDayMap.entries()].map(([date, v]) => ({ date, ...v })),
    byMethod: group(live.map((o) => ({ key: o.paymentMethod, units: 1, revenue: o.total }))),
    topProducts: group(lines.map((l) => ({ key: l.name, units: l.qty, revenue: l.price * l.qty }))).slice(0, 10),
    byCategory: group(lines.map((l) => ({ key: l.category, units: l.qty, revenue: l.price * l.qty }))),
    byFarm: group(lines.map((l) => ({ key: l.farm, units: l.qty, revenue: l.price * l.qty }))),
  };
}

// ---------------------------------------------------------------------------
// PHASE 10 ANALYTICS – also pure calculations over real records.

/**
 * Order counts by stage. "Pending" = not yet delivered and not cancelled; "completed" = delivered.
 * Each row is one order, or a group of `count` orders with the same status (from a database groupBy).
 */
export function orderStatusSummary(orders: { status: string; count?: number }[]) {
  let pending = 0, completed = 0, cancelled = 0;
  for (const o of orders) {
    const n = o.count ?? 1;
    if (o.status === "DELIVERED") completed += n;
    else if (CLOSED_BAD.includes(o.status)) cancelled += n;
    else pending += n;
  }
  return { total: pending + completed + cancelled, pending, completed, cancelled };
}

export type Period = "week" | "month";
/** Start (as an India-time date "YYYY-MM-DD") of the week (Monday) or month that `d` is in. */
export function periodStart(d: Date, period: Period): string {
  const ist = new Date(d.getTime() + IST);
  if (period === "month") return `${ist.toISOString().slice(0, 7)}-01`;
  const day = (ist.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(ist.getTime() - day * 86_400_000).toISOString().slice(0, 10);
}
/** The last `count` periods, oldest first, ending with the one `now` is in. */
export function lastPeriods(period: Period, count: number, now = new Date()): string[] {
  const out: string[] = [];
  let cursor = periodStart(now, period);
  for (let i = 0; i < count; i++) {
    out.unshift(cursor);
    const d = new Date(`${cursor}T00:00:00Z`);
    if (period === "week") d.setUTCDate(d.getUTCDate() - 7); else d.setUTCMonth(d.getUTCMonth() - 1);
    cursor = d.toISOString().slice(0, 10);
  }
  return out;
}

/** Revenue trend: orders and sales (cancelled orders left out) per week or month. */
export function revenueTrend(orders: { createdAt: Date; status: string; total: number }[], period: Period, count: number, now = new Date()) {
  const keys = lastPeriods(period, count, now);
  const map = new Map(keys.map((k) => [k, { start: k, orders: 0, sales: 0 }]));
  for (const o of orders) {
    if (CLOSED_BAD.includes(o.status) || o.createdAt > now) continue;
    const b = map.get(periodStart(o.createdAt, period));
    if (b) { b.orders++; b.sales += o.total; }
  }
  return keys.map((k) => map.get(k)!);
}

/** Customer growth: new customer accounts per week or month, and the running total. */
export function customerGrowth(joined: Date[], period: Period, count: number, now = new Date()) {
  const keys = lastPeriods(period, count, now);
  const first = keys[0];
  const map = new Map(keys.map((k) => [k, 0]));
  let before = 0;
  for (const d of joined) {
    if (d > now) continue;
    const k = periodStart(d, period);
    if (k < first) before++;
    else if (map.has(k)) map.set(k, map.get(k)! + 1);
  }
  let total = before;
  return keys.map((k) => { const n = map.get(k)!; total += n; return { start: k, joined: n, total }; });
}

/**
 * CSV text for Excel / Google Sheets. Cells that start with = + - @ (or a tab / return) get a leading ' so a
 * spreadsheet never runs them as a formula (CSV injection). Starts with a BOM so Excel shows ₹ and Telugu correctly.
 */
export function toCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (v: string | number | boolean | null | undefined) => {
    if (v === null || v === undefined) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
