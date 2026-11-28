import Link from "next/link";
import { db } from "@/lib/db";
import { rupees } from "@/lib/rules";
import { alertLevel } from "@/lib/stockRules";
import { LOW_STOCK_AT } from "@/lib/productRules";
import { customerGrowth, istDate, orderStatusSummary, revenueTrend, type Period } from "@/lib/reports";

// ADMIN → REPORTS: BUSINESS ANALYTICS (Phase 10) – all-time order stages, revenue trend, customer growth,
// stock levels and CSV downloads. Every number is counted from real database records when the page opens.

const label = (start: string, period: Period) =>
  new Date(`${start}T00:00:00Z`).toLocaleDateString("en-IN", period === "month" ? { month: "short", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });

function Bars({ rows, period }: { rows: { start: string; value: number; text: string }[]; period: Period }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.start} className="grid grid-cols-[72px_1fr_auto] items-center gap-2 text-xs">
          <span className="text-muted">{period === "week" ? "w/c " : ""}{label(r.start, period)}</span>
          <span className="h-3 overflow-hidden rounded-full bg-page"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round((r.value / max) * 100)}%` }} /></span>
          <span className="tnum font-bold">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-4">
      <div><h2 className="h-section">{title}</h2>{note && <p className="text-xs text-muted">{note}</p>}</div>
      {children}
    </section>
  );
}

export async function AnalyticsSection({ period, days }: { period: Period; days: number }) {
  const count = 12;
  const since = new Date(Date.now() - (period === "month" ? 370 : 12 * 7 + 7) * 86_400_000);
  const [byStatus, trendRows, customers, products] = await Promise.all([
    db.order.groupBy({ by: ["status"], _count: true, _sum: { total: true } }),
    db.order.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, status: true, total: true } }),
    db.user.findMany({ where: { role: "CUSTOMER", deletedAt: null }, select: { createdAt: true } }),
    db.product.findMany({ where: { deletedAt: null, isActive: true }, select: { id: true, name: true, unit: true, stock: true, lowStockAt: true, availability: true } }),
  ]);
  const stages = orderStatusSummary(byStatus.map((g) => ({ status: g.status, count: g._count })));
  const allTimeSales = byStatus.filter((g) => !["CANCELLED", "REFUND_PROCESSING", "REFUNDED"].includes(g.status)).reduce((s, g) => s + (g._sum.total ?? 0), 0);
  const trend = revenueTrend(trendRows, period, count);
  const growth = customerGrowth(customers.map((c) => c.createdAt), period, count);
  const sellable = products.filter((p) => p.availability === "AVAILABLE");
  const out = sellable.filter((p) => p.stock <= 0);
  const low = sellable.filter((p) => p.stock > 0 && p.stock <= alertLevel(p, LOW_STOCK_AT));
  const lowest = [...sellable].sort((a, b) => a.stock - b.stock).slice(0, 8);
  const today = istDate(new Date());
  const tab = (p: Period) => `/admin?tab=reports&days=${days}${p === "month" ? "&trend=month" : ""}`;

  return (
    <div className="space-y-4">
      <Card title="All orders so far" note="Every order ever placed. Pending = not yet delivered or cancelled. Sales leave out cancelled orders.">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[["Total orders", String(stages.total), "/admin?tab=orders"], ["Total sales", rupees(allTimeSales), ""], ["Pending", String(stages.pending), "/admin?tab=orders"],
            ["Completed (delivered)", String(stages.completed), "/admin?tab=orders&status=DELIVERED"], ["Cancelled / refunded", String(stages.cancelled), "/admin?tab=orders&status=CANCELLED"]].map(([l, v, href]) => {
            const body = <><p className="text-xs font-semibold text-muted">{l}</p><p className="tnum text-xl font-extrabold">{v}</p></>;
            return href ? <Link key={l} href={href} className="rounded-xl bg-page p-3 hover:ring-1 hover:ring-brand">{body}</Link> : <div key={l} className="rounded-xl bg-page p-3">{body}</div>;
          })}
        </div>
      </Card>

      <div className="flex flex-wrap gap-2">
        {(["week", "month"] as const).map((p) => <Link key={p} href={tab(p)} className={`chip h-9 px-4 ${p === period ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>{p === "week" ? "By week (12 weeks)" : "By month (12 months)"}</Link>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Revenue trend" note="Sales of orders placed in each period (cancelled orders left out). India time.">
          {trend.every((t) => t.orders === 0) ? <p className="text-sm text-muted">No orders in this time yet.</p> : <Bars period={period} rows={trend.map((t) => ({ start: t.start, value: t.sales, text: `${rupees(t.sales)} · ${t.orders}` }))} />}
        </Card>
        <Card title="Customer growth" note={`New customer accounts in each period. ${growth[growth.length - 1]?.total ?? 0} customers now.`}>
          {growth.every((g) => g.joined === 0) ? <p className="text-sm text-muted">No new customers in this time.</p> : <Bars period={period} rows={growth.map((g) => ({ start: g.start, value: g.joined, text: `+${g.joined} · ${g.total}` }))} />}
        </Card>
      </div>

      <Card title="Stock levels now" note="Products on sale (not coming soon). Low = at or below each product's alert level.">
        <div className="grid grid-cols-3 gap-3 text-center">
          <Link href="/admin?tab=inventory&show=all" className="rounded-xl bg-page p-3 hover:ring-1 hover:ring-brand"><p className="tnum text-xl font-extrabold">{sellable.length - out.length - low.length}</p><p className="text-xs text-muted">In stock</p></Link>
          <Link href="/admin?tab=inventory&show=low" className="rounded-xl bg-turmeric-50 p-3 hover:ring-1 hover:ring-brand"><p className="tnum text-xl font-extrabold">{low.length}</p><p className="text-xs text-muted">Low</p></Link>
          <Link href="/admin?tab=inventory&show=low" className="rounded-xl bg-danger-50 p-3 hover:ring-1 hover:ring-brand"><p className="tnum text-xl font-extrabold">{out.length}</p><p className="text-xs text-muted">Out of stock</p></Link>
        </div>
        {lowest.length > 0 && (
          <ul className="divide-y divide-line text-sm">
            {lowest.map((p) => <li key={p.id} className="tnum flex justify-between gap-2 py-1.5"><span className="min-w-0 truncate">{p.name} <span className="text-muted">· {p.unit}</span></span><span className={`font-bold ${p.stock <= 0 ? "text-danger" : ""}`}>{p.stock} left</span></li>)}
          </ul>
        )}
      </Card>

      <Card title="Download reports (CSV – opens in Excel / Google Sheets)" note="Each download is written to the activity log.">
        <div className="flex flex-wrap items-end gap-3">
          <form action="/api/admin/reports/orders" method="get" className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-muted">Daily orders for
              <input type="date" name="date" defaultValue={today} max={today} required className="ml-1 h-10 rounded-xl border border-line px-2 text-sm text-ink" />
            </label>
            <button type="submit" className="btn-outline h-10 min-h-0 text-sm">Download</button>
          </form>
          <a href="/api/admin/reports/inventory" className="btn-outline h-10 min-h-0 text-sm">Inventory (all products)</a>
          <a href={`/api/admin/reports/sales?days=${days}`} className="btn-outline h-10 min-h-0 text-sm">Sales by day (last {days} days)</a>
        </div>
      </Card>
    </div>
  );
}
