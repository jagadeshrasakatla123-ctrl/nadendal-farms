import { AnalyticsSection } from "./analytics";
import Link from "next/link";
import { db } from "@/lib/db";
import { searchInsights } from "@/lib/searchInsights";
import { couponStats } from "@/lib/promoStats";
import { alertLevel, stockForecast } from "@/lib/stockRules";
import { unitsSold } from "@/lib/sales";
import { getCatalog } from "@/lib/catalog";
import { INDIAN_STATES, slotText } from "@/lib/checkoutRules";
import { PAYMENT_LABEL, rupees } from "@/lib/rules";
import { LOW_STOCK_AT } from "@/lib/productRules";
import { salesReport } from "@/lib/reports";
import { paymentsConfig, webhookConfigured } from "@/lib/payments";
import { messagingStatus } from "@/lib/messaging";
import {
  deleteServiceAreaForm, deleteSlotForm, refundToWalletForm, retryRefundForm, saveCategoryForm, saveCouponForm, setAlertLevelForm,
  saveServiceAreaForm, saveSlotForm, setStockForm,
} from "@/lib/actions/adminManage";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, inputCls } from "@/components/kit";
import { ReassignForm, ReconcileButton, SendPendingButton } from "./AdminTools";
import { Pager } from "./team";
import { textMatch } from "@/lib/dbText";

// ADMIN DASHBOARD SECTIONS (Phase 4): reports, categories, inventory, payments & refunds, delivery & coupons.
// Rendered on the server; every button is a server action that checks the ADMIN role again.

const small = `${inputCls} h-9 min-h-0 py-1 text-xs`;
const btn = "btn-outline h-9 min-h-0 px-3 text-xs";
const ist = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const Th = ({ children }: { children: React.ReactNode }) => <th className="p-3 font-semibold">{children}</th>;

function Card({ title, children, note }: { title: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section className="card space-y-3 p-4 sm:p-5">
      <div><h2 className="h-section">{title}</h2>{note && <p className="text-sm text-muted">{note}</p>}</div>
      {children}
    </section>
  );
}

function Bar({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
      <span className="truncate">{label}</span><span className="tnum font-bold">{text}</span>
      <span className="col-span-2 h-2 overflow-hidden rounded-full bg-brand-50"><span className="block h-full rounded-full bg-brand" style={{ width: `${max && value > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0}%` }} /></span>
    </li>
  );
}

// ---------------------------------------------------------------------------
export async function ReportsTab({ days, trend = "week" }: { days: number; trend?: "week" | "month" }) {
  const from = new Date(Date.now() - days * 86_400_000);
  const [rows, categories] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: from } },
      select: { createdAt: true, status: true, paymentMethod: true, total: true, discount: true, deliveryFee: true, amountRefunded: true,
        farmer: { select: { farmName: true, name: true } }, items: { select: { productId: true, name: true, price: true, qty: true, product: { select: { category: true } } } } },
    }),
    getCatalog().then((c) => c.categories),
  ]);
  const r = salesReport(rows.map((o) => ({ ...o, farm: o.farmer.farmName ?? o.farmer.name, items: o.items.map((i) => ({ ...i, category: i.product.category })) })), days);
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const maxDay = Math.max(1, ...r.byDay.map((d) => d.sales));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[7, 30, 90].map((d) => <Link key={d} href={`/admin?tab=reports&days=${d}${trend === "month" ? "&trend=month" : ""}`} className={`chip h-9 px-4 ${d === days ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>Last {d} days</Link>)}
      </div>
      <p className="text-sm text-muted">From real orders only. “Sales” leaves out cancelled orders. Dates in India time.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Orders", String(r.totals.orders)], ["Sales", rupees(r.totals.sales)], ["Delivered sales", rupees(r.totals.delivered)], ["Average order", rupees(r.totals.averageOrder)],
          ["Items sold", String(r.totals.itemsSold)], ["Discounts (coupons & points)", rupees(r.totals.discounts)], ["Cancelled orders", String(r.totals.cancelled)], ["Refunded", rupees(r.totals.refunded)]].map(([l, v]) => (
          <div key={l} className="card p-3"><p className="text-xs font-semibold text-muted">{l}</p><p className="tnum text-xl font-extrabold">{v}</p></div>
        ))}
      </div>
      {r.totals.orders === 0 && r.totals.cancelled === 0 ? <EmptyState icon="receipt" title="No orders in this period" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Sales by day">
            <ul className="space-y-2">{r.byDay.filter((d) => days <= 30 || d.orders > 0).map((d) => <Bar key={d.date} label={new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })} value={d.sales} max={maxDay} text={`${rupees(d.sales)} · ${d.orders}`} />)}</ul>
          </Card>
          <Card title="Top products">
            <ul className="space-y-2">{r.topProducts.map((p) => <Bar key={p.key} label={p.key} value={p.revenue} max={r.topProducts[0]?.revenue ?? 1} text={`${rupees(p.revenue)} · ${p.units} sold`} />)}</ul>
          </Card>
          <Card title="By category">
            <ul className="space-y-2">{r.byCategory.map((c) => <Bar key={c.key} label={catName(c.key)} value={c.revenue} max={r.byCategory[0]?.revenue ?? 1} text={rupees(c.revenue)} />)}</ul>
          </Card>
          <Card title="By farm and payment method">
            <ul className="space-y-2">{r.byFarm.map((f) => <Bar key={f.key} label={f.key} value={f.revenue} max={r.byFarm[0]?.revenue ?? 1} text={rupees(f.revenue)} />)}</ul>
            <ul className="space-y-1 border-t border-line pt-2 text-sm">{r.byMethod.map((m) => <li key={m.key} className="tnum flex justify-between"><span>{PAYMENT_LABEL[m.key] ?? m.key}</span><span className="font-bold">{m.units} orders · {rupees(m.revenue)}</span></li>)}</ul>
          </Card>
        </div>
      )}
      <SearchInsightsCard days={days} />
      <AnalyticsSection period={trend} days={days} />
    </div>
  );
}

/** What customers searched for (anonymous search log – words only, never who searched). */
async function SearchInsightsCard({ days }: { days: number }) {
  const rows = await db.searchLog.findMany({ where: { createdAt: { gte: new Date(Date.now() - days * 86_400_000) } }, select: { query: true, results: true, correctedTo: true }, take: 20_000, orderBy: { createdAt: "desc" } });
  const s = searchInsights(rows);
  const list = (items: { query: string; count: number }[], empty: string) =>
    items.length ? <ul className="space-y-1 text-sm">{items.map((i) => <li key={i.query} className="flex justify-between gap-2"><span className="min-w-0 truncate">{i.query}</span><span className="tnum shrink-0 font-bold">{i.count}</span></li>)}</ul> : <p className="text-sm text-muted">{empty}</p>;
  return (
    <Card title={`What customers searched for (${s.total} searches)`} note="Only the words typed and how many products matched are saved – never who searched.">
      <div className="grid gap-4 md:grid-cols-3">
        <div><p className="mb-1 text-xs font-bold uppercase text-muted">Most searched</p>{list(s.topSearches, "No searches yet.")}</div>
        <div><p className="mb-1 text-xs font-bold uppercase text-danger">Found nothing</p>{list(s.notFound, "Every search found something.")}</div>
        <div><p className="mb-1 text-xs font-bold uppercase text-muted">Typos the shop fixed</p>{list(s.typosFixed, "None yet.")}</div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
export async function CategoriesTab() {
  const cats = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: { where: { deletedAt: null } } } }, subcategories: { select: { name: true } } } });
  const statusSel = (v: string) => (
    <select name="status" defaultValue={v} aria-label="Status" className={`${small} w-36`}>
      <option value="ACTIVE">On sale</option><option value="COMING_SOON">Coming soon</option><option value="HIDDEN">Hidden</option>
    </select>
  );
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">“Coming soon” shows the category without products; “Hidden” removes it from the shop. Lower numbers come first.</p>
      <div className="card divide-y divide-line">
        {cats.map((c) => (
          <ActionForm key={c.id} action={saveCategoryForm} okText="Saved" className="flex flex-wrap items-center gap-2 p-3">
            <input type="hidden" name="id" value={c.id} />
            <span className="w-8 text-xl" aria-hidden="true">{c.emoji}</span>
            <input name="name" defaultValue={c.name} aria-label="Name" className={`${small} w-44`} required />
            {statusSel(c.status)}
            <input name="sortOrder" defaultValue={c.sortOrder} inputMode="numeric" aria-label="Order" className={`${small} w-16`} />
            <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="perishable" defaultChecked={c.perishable} /> Perishable</label>
            <input name="description" defaultValue={c.description} aria-label="Description" placeholder="Description" className={`${small} min-w-[160px] flex-1`} />
            <span className="text-xs text-muted">{c._count.products} products{c.subcategories.length ? ` · ${c.subcategories.map((s) => s.name).join(", ")}` : ""}</span>
            <SubmitButton className={btn} pendingText="…">Save</SubmitButton>
          </ActionForm>
        ))}
      </div>
      <Card title="Add a category" note="New categories start hidden until you choose “On sale”.">
        <ActionForm action={saveCategoryForm} okText="Category added" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="isNew" value="1" />
          <input name="name" placeholder="Name, e.g. Mushrooms" aria-label="Name" className={`${small} w-48`} required />
          <input name="emoji" placeholder="Emoji" aria-label="Emoji" className={`${small} w-20`} required />
          {statusSel("HIDDEN")}
          <input name="sortOrder" placeholder="Order" inputMode="numeric" aria-label="Order" className={`${small} w-20`} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="perishable" defaultChecked /> Perishable</label>
          <SubmitButton className="btn-primary h-9 min-h-0 px-3 text-xs" pendingText="…">Add</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function InventoryTab({ show, q, page }: { show: string; q?: string; page: number }) {
  const term = (q ?? "").trim().slice(0, 60);
  const base = { deletedAt: null, ...(term ? { OR: [{ name: textMatch(term) }, { sku: textMatch(term) }] } : {}) };
  // "Low" uses each product's own alert level (or the default) – worked out here because the database can't compare two columns.
  const lowIds = show === "low"
    ? (await db.product.findMany({ where: base, select: { id: true, stock: true, lowStockAt: true } })).filter((p) => p.stock <= alertLevel(p, LOW_STOCK_AT)).map((p) => p.id)
    : null;
  const where = lowIds ? { ...base, id: { in: lowIds } } : base;
  const [total, products, moves, sold] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({ where, include: { farmer: { select: { farmName: true, name: true } }, _count: { select: { stockAlerts: { where: { notifiedAt: null } } } } }, orderBy: [{ stock: "asc" }, { name: "asc" }], skip: (page - 1) * 30, take: 30 }),
    db.inventoryMovement.findMany({ include: { product: { select: { name: true, unit: true } } }, orderBy: { createdAt: "desc" }, take: 30 }),
    unitsSold(14),
  ]);
  const REASON: Record<string, string> = { INITIAL: "Added", ORDER: "Sold", CANCEL: "Cancelled order", RESTOCK: "Restocked", ADJUST: "Corrected" };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Link href="/admin?tab=inventory&show=low" className={`chip h-9 px-4 ${show === "low" ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>Low / out of stock (at or below each alert level)</Link>
        <Link href="/admin?tab=inventory&show=all" className={`chip h-9 px-4 ${show !== "low" ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>All products</Link>
        <form className="flex items-center gap-2" role="search">
          <input type="hidden" name="tab" value="inventory" /><input type="hidden" name="show" value={show} />
          <input name="q" defaultValue={term} placeholder="Search product or SKU" aria-label="Search inventory" className="h-9 w-48 rounded-xl border border-line px-3 text-sm" />
          <button type="submit" className="btn-outline h-9 min-h-0 text-xs">Search</button>
        </form>
      </div>
      <p className="text-sm text-muted"><b className="tnum text-ink">{total}</b> product{total === 1 ? "" : "s"}. Selling speed is from the last 14 days of real orders (cancelled orders left out). The farmer and the owner get a message when stock falls to the alert level.</p>
      {products.length === 0 ? <EmptyState icon="box" title={show === "low" ? "Nothing is low on stock" : "No products yet"} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-page text-xs text-muted"><tr><Th>Product</Th><Th>Farm</Th><Th>Status</Th><Th>Selling speed</Th><Th>Stock count (every change is recorded)</Th><Th>Alert at</Th></tr></thead>
            <tbody className="divide-y divide-line">
              {products.map((p) => {
                const level = alertLevel(p, LOW_STOCK_AT);
                const f = stockForecast(p.stock, sold.get(p.id) ?? 0, 14);
                return (
                <tr key={p.id} className={p.stock === 0 ? "bg-danger-50/40" : p.stock <= level ? "bg-turmeric-50/50" : ""} data-inventory-row={p.id}>
                  <td className="p-3 font-semibold">{p.name} <span className="font-normal text-muted">· {p.unit}</span>{p.isSample && <span className="ml-1 chip bg-turmeric-50 text-[10px] text-turmeric-ink">Sample</span>}
                    {p._count.stockAlerts > 0 && <span className="block text-xs font-normal text-brand-dark">{p._count.stockAlerts} customer{p._count.stockAlerts === 1 ? "" : "s"} waiting for it</span>}</td>
                  <td className="p-3 text-xs">{p.farmer.farmName ?? p.farmer.name}</td>
                  <td className="p-3 text-xs">{!p.isActive ? "Switched off" : p.availability === "AVAILABLE" ? p.stock === 0 ? "Out of stock" : p.stock <= level ? "Low stock" : "In stock" : p.availability === "COMING_SOON" ? "Coming soon" : "Unavailable"}</td>
                  <td className="tnum p-3 text-xs" data-forecast>{f.perDay > 0 ? <>~{f.perDay}/day · {f.daysLeft === 0 ? "runs out today" : `~${f.daysLeft} days left`}{f.restock > 0 && <span className="block font-semibold text-turmeric-ink">Add {f.restock} for a week</span>}</> : <span className="text-muted">No recent sales</span>}</td>
                  <td className="p-3">
                    <ActionForm action={setStockForm} okText="Saved" className="flex flex-wrap items-center gap-1.5">
                      <input type="hidden" name="id" value={p.id} />
                      <input name="stock" defaultValue={p.stock} inputMode="numeric" aria-label={`Stock of ${p.name}`} className={`${small} tnum w-20`} />
                      <input name="note" placeholder="Reason (e.g. harvest arrived)" aria-label="Reason" maxLength={120} className={`${small} w-48`} />
                      <SubmitButton className={btn} pendingText="…">Update</SubmitButton>
                    </ActionForm>
                  </td>
                  <td className="p-3">
                    <ActionForm action={setAlertLevelForm} okText="Saved" className="flex items-center gap-1.5">
                      <input type="hidden" name="id" value={p.id} />
                      <input name="lowStockAt" defaultValue={p.lowStockAt ?? ""} placeholder={String(LOW_STOCK_AT)} inputMode="numeric" aria-label={`Alert level for ${p.name}`} className={`${small} tnum w-16`} />
                      <SubmitButton className={btn} pendingText="…">Set</SubmitButton>
                    </ActionForm>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} total={total} perPage={30} href={(n) => `/admin?${new URLSearchParams({ tab: "inventory", show, ...(term ? { q: term } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />
      <Card title="Latest stock changes">
        {moves.length === 0 ? <p className="text-sm text-muted">No stock changes yet.</p> : (
          <ul className="divide-y divide-line text-sm">
            {moves.map((m) => (
              <li key={m.id} className="tnum flex flex-wrap justify-between gap-2 py-1.5">
                <span>{m.product.name} <span className="text-muted">· {REASON[m.reason] ?? m.reason}{m.note ? ` · ${m.note}` : ""}</span></span>
                <span><b className={m.change < 0 ? "text-danger" : "text-brand-dark"}>{m.change > 0 ? "+" : ""}{m.change}</b> → {m.stockAfter} <span className="text-xs text-muted">· {ist(m.createdAt)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function PaymentsTab({ page, status }: { page: number; status?: string }) {
  const pStatus = ["CREATED", "PAID", "FAILED", "EXPIRED", "REFUNDED_TO_WALLET"].includes(status ?? "") ? status! : null;
  const [total, payments, refunds, stuck, deliveries] = await Promise.all([
    db.payment.count({ where: pStatus ? { status: pStatus } : {} }),
    db.payment.findMany({ where: pStatus ? { status: pStatus } : {}, include: { user: { select: { name: true, phone: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * 25, take: 25 }),
    db.refund.findMany({ include: { payment: { select: { gatewayPaymentId: true } } }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.payment.count({ where: { status: { in: ["CREATED", "FAILED"] }, createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } } }),
    db.notificationDelivery.groupBy({ by: ["status"], _count: true }),
  ]);
  const pay = paymentsConfig();
  const msg = messagingStatus();
  const P_STATUS: Record<string, string> = { CREATED: "Started", PAID: "Paid", FAILED: "Failed", EXPIRED: "Not completed", REFUNDED_TO_WALLET: "Paid → wallet (order failed)" };
  const R_STATUS: Record<string, string> = { PENDING: "With Razorpay", PROCESSED: "Refunded", FAILED: "Failed", MOVED_TO_WALLET: "Sent to wallet instead" };
  const count = (s: string) => deliveries.find((d) => d.status === s)?._count ?? 0;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Razorpay">
          <ul className="space-y-1 text-sm">
            <li>Mode: <b>{pay.mode === "off" ? "Not set up (no keys) – online payment is switched off" : pay.mode === "demo" ? "Developer test window (no money)" : pay.mode === "test" ? "TEST mode (test money only)" : "LIVE"}</b></li>
            {pay.problem && <li className="text-danger">{pay.problem}</li>}
            <li>Webhook: <b>{webhookConfigured() ? "secret set" : "not set up (RAZORPAY_WEBHOOK_SECRET)"}</b></li>
            <li>{stuck} unfinished payment{stuck === 1 ? "" : "s"} older than 10 minutes.</li>
          </ul>
          <ReconcileButton />
        </Card>
        <Card title="Email & SMS messages">
          <ul className="space-y-1 text-sm">
            <li>Email (Resend): <b>{msg.email ? "set up" : "not set up"}</b></li>
            <li>SMS (MSG91): <b>{msg.sms ? `set up – templates for ${msg.smsTemplates.length ? msg.smsTemplates.join(", ") : "no message types yet"}` : "not set up"}</b></li>
            <li className="tnum">Sent {count("SENT")} · waiting {count("PENDING")} · failed {count("FAILED")} · not set up {count("NOT_CONFIGURED")} · no address {count("NO_ADDRESS")}</li>
          </ul>
          <SendPendingButton />
        </Card>
      </div>

      <Card title="Refunds to UPI / card / bank" note="A refund is counted only when Razorpay confirms it. Failed ones can be retried or given to the customer's wallet.">
        {refunds.length === 0 ? <p className="text-sm text-muted">No refunds to original payment methods yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-page text-xs text-muted"><tr><Th>When</Th><Th>Order</Th><Th>Amount</Th><Th>Status</Th><Th>Actions</Th></tr></thead>
            <tbody className="divide-y divide-line">
              {refunds.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="p-3 text-xs">{ist(r.createdAt)}</td>
                  <td className="p-3 text-xs">{r.orderId ? <Link href={`/orders/${r.orderId}`} className="font-mono font-bold hover:text-brand">#{r.orderId.slice(-6).toUpperCase()}</Link> : "—"}<span className="block text-muted">{r.reason}</span></td>
                  <td className="tnum p-3 font-bold">{rupees(r.amount)}</td>
                  <td className="p-3 text-xs"><b>{R_STATUS[r.status] ?? r.status}</b>{r.gatewayRefundId && <span className="block font-mono text-muted">{r.gatewayRefundId}</span>}{r.failureReason && <span className="block text-danger">{r.failureReason}</span>}</td>
                  <td className="p-3">{r.status === "FAILED" && (
                    <div className="flex flex-wrap gap-1.5">
                      <ActionForm action={retryRefundForm}><input type="hidden" name="id" value={r.id} /><SubmitButton className={btn} pendingText="…">Retry</SubmitButton></ActionForm>
                      <ActionForm action={refundToWalletForm}><input type="hidden" name="id" value={r.id} /><SubmitButton className={btn} pendingText="…" confirm={`Add ${rupees(r.amount)} to the customer's wallet instead?`}>To wallet</SubmitButton></ActionForm>
                    </div>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>

      <Card title="Online payment history" note="Every online payment attempt, newest first. A payment is “Paid” only after the server verified it with Razorpay. Payment records cannot be edited from the dashboard.">
        <div className="flex flex-wrap gap-2">
          {[["", "All"], ["PAID", "Paid"], ["FAILED", "Failed"], ["CREATED", "Started"], ["EXPIRED", "Not completed"], ["REFUNDED_TO_WALLET", "Refunded to wallet"]].map(([v, l]) => (
            <Link key={v} href={`/admin?tab=payments${v ? `&status=${v}` : ""}`} className={`chip h-9 px-4 ${(pStatus ?? "") === v ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>{l}</Link>
          ))}
        </div>
        {payments.length === 0 ? <p className="text-sm text-muted">{pStatus ? "No payments with this status." : "No online payments yet."}</p> : (<>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-page text-xs text-muted"><tr><Th>When</Th><Th>Customer</Th><Th>For</Th><Th>Amount</Th><Th>Status</Th><Th>Razorpay</Th></tr></thead>
            <tbody className="divide-y divide-line">
              {payments.map((p) => (
                <tr key={p.id} className="align-top">
                  <td className="p-3 text-xs">{ist(p.createdAt)}</td>
                  <td className="p-3">{p.user.name}<span className="tnum block text-xs text-muted">{p.user.phone}</span></td>
                  <td className="p-3 text-xs">{p.purpose === "TOPUP" ? "Wallet top-up" : p.groupId ? <Link href={`/order-confirmation?group=${p.groupId}`} className="font-mono font-bold hover:text-brand">{p.groupId}</Link> : "Order"}{p.provider === "TEST" && <span className="block text-turmeric-ink">Test window</span>}</td>
                  <td className="tnum p-3 font-bold">{rupees(p.amount)}{p.amountRefunded > 0 && <span className="block text-xs font-normal text-muted">refunded {rupees(p.amountRefunded)}</span>}</td>
                  <td className="p-3 text-xs"><b>{P_STATUS[p.status] ?? p.status}</b>{p.method && <span className="block uppercase text-muted">{p.method}</span>}{p.failureReason && <span className="block text-muted">{p.failureReason}</span>}</td>
                  <td className="p-3 font-mono text-[11px] text-muted">{p.gatewayOrderId}{p.gatewayPaymentId && <span className="block">{p.gatewayPaymentId}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <Pager page={page} total={total} perPage={25} href={(n) => `/admin?${new URLSearchParams({ tab: "payments", ...(pStatus ? { status: pStatus } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />
        </>)}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function DeliveryTab() {
  const startOfDay = new Date(Date.now() + 330 * 60_000); startOfDay.setUTCHours(0, 0, 0, 0);
  const since = new Date(startOfDay.getTime() - 330 * 60_000);
  const [partners, waiting, active] = await Promise.all([
    db.user.findMany({ where: { role: "DELIVERY" }, select: { id: true, name: true, phone: true, approved: true, blocked: true }, orderBy: { name: "asc" } }),
    db.order.findMany({ where: { status: "READY_FOR_DISPATCH", deliveryBoyId: null }, include: { farmer: { select: { farmName: true, name: true } } }, orderBy: { updatedAt: "asc" }, take: 30 }),
    db.order.groupBy({ by: ["deliveryBoyId", "status"], where: { deliveryBoyId: { not: null }, OR: [{ status: { in: ["ASSIGNED", "OUT_FOR_DELIVERY"] } }, { status: "DELIVERED", deliveredAt: { gte: since } }] }, _count: true }),
  ]);
  const usable = partners.filter((p) => p.approved && !p.blocked);
  const n = (id: string, st: string) => active.find((a) => a.deliveryBoyId === id && a.status === st)?._count ?? 0;
  return (
    <div className="space-y-4">
      <Card title="Delivery partners" note="Approve new partners in “Customers & partners”. Counts are live.">
        {partners.length === 0 ? <p className="text-sm text-muted">No delivery partners have signed up yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-page text-xs text-muted"><tr><Th>Partner</Th><Th>Status</Th><Th>Assigned</Th><Th>Out for delivery</Th><Th>Delivered today</Th></tr></thead>
            <tbody className="divide-y divide-line">{partners.map((p) => (
              <tr key={p.id}><td className="p-3 font-semibold">{p.name}<a href={`tel:${p.phone}`} className="tnum block text-xs font-normal text-brand">{p.phone}</a></td>
                <td className="p-3 text-xs">{p.blocked ? "Blocked" : p.approved ? "Active" : "Waiting approval"}</td>
                <td className="tnum p-3">{n(p.id, "ASSIGNED")}</td><td className="tnum p-3">{n(p.id, "OUT_FOR_DELIVERY")}</td><td className="tnum p-3">{n(p.id, "DELIVERED")}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
      <Card title={`Ready for dispatch – nobody assigned (${waiting.length})`} note="Give an order to a partner, or let partners accept it themselves in their panel.">
        {waiting.length === 0 ? <p className="text-sm text-muted">Nothing is waiting.</p> : (
          <ul className="divide-y divide-line">{waiting.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span><Link href={`/orders/${o.id}`} className="font-mono font-bold hover:text-brand">#{o.id.slice(-6).toUpperCase()}</Link> · from {o.farmer.farmName ?? o.farmer.name} · to {o.pin || o.address.split(",").pop()?.trim()}{o.slotLabel && <span className="text-brand-dark"> · {o.slotLabel}</span>}</span>
              {usable.length ? <ReassignForm orderId={o.id} current={null} partners={usable} canRelease={false} /> : <span className="text-xs text-muted">No approved partner yet</span>}
            </li>
          ))}</ul>
        )}
      </Card>
      <SettingsTab part="delivery" />
    </div>
  );
}

export async function CouponsTab() {
  return <SettingsTab part="coupons" />;
}

async function SettingsTab({ part }: { part: "delivery" | "coupons" }) {
  const [areas, slots, coupons, cats, redemptions] = await Promise.all([
    db.serviceArea.findMany({ orderBy: { pin: "asc" } }),
    db.deliverySlot.findMany({ orderBy: [{ sortOrder: "asc" }, { startTime: "asc" }] }),
    db.coupon.findMany({ orderBy: { createdAt: "desc" } }),
    part === "coupons" ? db.category.findMany({ where: { status: { not: "HIDDEN" } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }) : Promise.resolve([]),
    part === "coupons" ? db.couponRedemption.findMany({ select: { couponId: true, userId: true, groupId: true, discount: true, releasedAt: true }, take: 50_000, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const groupOrders = redemptions.length ? await db.order.findMany({ where: { groupId: { in: [...new Set(redemptions.map((r) => r.groupId))] } }, select: { groupId: true, total: true, status: true } }) : [];
  const stats = couponStats(redemptions, groupOrders);
  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name ?? id ?? "";
  const kind = (c: (typeof coupons)[number]) => c.discountType === "FREE_DELIVERY" ? "Free delivery" : c.discountType === "PERCENT" ? `${c.value}%${c.maxDiscount ? ` up to ${rupees(c.maxDiscount)}` : ""}` : `${rupees(c.value)} off`;
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const day = (d: Date | null) => (d ? new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10) : "");
  return (
    <div className="space-y-4">
      {part === "delivery" && <>
      <Card title="Delivery PIN codes" note={areas.length === 0 ? "None yet – orders are taken as “Pending confirmation” and no delivery is promised. Once you add one, other PIN codes are refused." : "Only these PIN codes can order. Empty fee fields use the standard rule."}>
        {areas.length > 0 && (
          <ul className="divide-y divide-line text-sm">
            {areas.map((a) => (
              <li key={a.pin} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b className="tnum">{a.pin}</b> {a.area && `· ${a.area}`} {a.city && `· ${a.city}`} {!a.active && <span className="chip bg-page text-muted">off</span>}
                  <span className="block text-xs text-muted">Fee {a.deliveryFee ?? "standard"} · free above {a.freeDeliveryAbove ?? "standard"} · minimum {a.minOrderValue ?? "none"} · COD {a.codAvailable ? "yes" : "no"}{a.estimate && ` · “${a.estimate}”`}</span></span>
                <ActionForm action={deleteServiceAreaForm}><input type="hidden" name="pin" value={a.pin} /><SubmitButton className="btn-ghost h-9 min-h-0 text-xs text-danger" pendingText="…" confirm={`Remove PIN code ${a.pin}?`}>Remove</SubmitButton></ActionForm>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={saveServiceAreaForm} okText="Saved" className="flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-3">
          <input name="pin" placeholder="PIN code" inputMode="numeric" maxLength={6} aria-label="PIN code" className={`${small} w-24`} required />
          <input name="area" placeholder="Area / town" aria-label="Area" className={`${small} w-36`} />
          <input name="city" placeholder="City" aria-label="City" className={`${small} w-28`} />
          <select name="state" aria-label="State" className={`${small} w-40`} defaultValue="Andhra Pradesh"><option value="">State…</option>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>
          <input name="deliveryFee" placeholder="Fee ₹" inputMode="numeric" aria-label="Delivery fee" className={`${small} w-20`} />
          <input name="freeDeliveryAbove" placeholder="Free above ₹" inputMode="numeric" aria-label="Free delivery above" className={`${small} w-28`} />
          <input name="minOrderValue" placeholder="Minimum ₹" inputMode="numeric" aria-label="Minimum order" className={`${small} w-24`} />
          <input name="estimate" placeholder="Estimate (only if true), e.g. Next day" aria-label="Delivery estimate" className={`${small} w-56`} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="codAvailable" defaultChecked /> COD</label>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked /> On</label>
          <SubmitButton className="btn-primary h-9 min-h-0 px-3 text-xs" pendingText="…">Add / update PIN</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="Delivery slots" note="Shown as “Scheduled delivery” for the next 3 days. Bookings close before the slot by the cut-off.">
        {slots.length > 0 && (
          <ul className="divide-y divide-line text-sm">
            {slots.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{slotText(s)}</b> {!s.active && <span className="chip bg-page text-muted">off</span>}
                  <span className="block text-xs text-muted">{s.daysOfWeek.split(",").map((d) => DAYS[Number(d)]).join(", ")} · cut-off {s.cutoffMinutes} min · {s.capacity ? `${s.capacity} per day` : "no limit"} · {s.fee ? `+${rupees(s.fee)}` : "no extra charge"}</span></span>
                <ActionForm action={deleteSlotForm}><input type="hidden" name="id" value={s.id} /><SubmitButton className="btn-ghost h-9 min-h-0 text-xs text-danger" pendingText="…" confirm="Remove this slot? (Slots used by orders are switched off instead.)">Remove</SubmitButton></ActionForm>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={saveSlotForm} okText="Slot added" className="flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-3">
          <input name="label" placeholder="Name, e.g. Morning" aria-label="Slot name" className={`${small} w-36`} required />
          <label className="text-xs">From <input name="startTime" type="time" aria-label="Start" className={`${small} w-28`} required /></label>
          <label className="text-xs">to <input name="endTime" type="time" aria-label="End" className={`${small} w-28`} required /></label>
          <fieldset className="flex flex-wrap gap-1 text-xs"><legend className="sr-only">Days</legend>{DAYS.map((d, i) => <label key={d} className="flex items-center gap-0.5"><input type="checkbox" name="days" value={i} defaultChecked />{d}</label>)}</fieldset>
          <input name="cutoffMinutes" placeholder="Cut-off min (180)" inputMode="numeric" aria-label="Cut-off minutes" className={`${small} w-32`} />
          <input name="capacity" placeholder="Per day (empty = no limit)" inputMode="numeric" aria-label="Capacity" className={`${small} w-44`} />
          <input name="fee" placeholder="Extra ₹ (0)" inputMode="numeric" aria-label="Slot fee" className={`${small} w-24`} />
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked /> On</label>
          <SubmitButton className="btn-primary h-9 min-h-0 px-3 text-xs" pendingText="…">Add slot</SubmitButton>
        </ActionForm>
      </Card>

      </>}
      {part === "coupons" && <Card title="Offers & coupons" note="Only codes listed here work at checkout. Automatic offers apply by themselves when they fit the cart (the best one wins; a code the customer types replaces it). Coupons are never deleted – switch them off instead.">
        {coupons.length > 0 && (
          <ul className="divide-y divide-line">
            {coupons.map((c) => (
              <li key={c.id} className="py-2">
                <details>
                  <summary className="cursor-pointer text-sm"><b className="font-mono">{c.code}</b> · {kind(c)}{c.categoryId ? ` on ${catName(c.categoryId)}` : ""} · min {rupees(c.minOrderValue)} · used {c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}
                    {c.autoApply && <span className="chip ml-1 bg-brand-50 text-brand-dark">automatic offer</span>}{c.firstOrderOnly && <span className="chip ml-1 bg-turmeric-50 text-turmeric-ink">first order</span>}
                    {!c.active && <span className="chip bg-page text-muted">off</span>}{c.expiresAt && <span className="text-xs text-muted"> · until {day(c.expiresAt)}</span>}</summary>
                  {(() => { const st = stats.get(c.id); return (
                    <p className="tnum mt-1 text-xs text-muted" data-coupon-stats={c.code}>
                      {st ? `${st.uses} uses by ${st.customers} ${st.customers === 1 ? "customer" : "customers"} · customers saved ${rupees(st.saved)} · sales ${rupees(st.sales)}${st.cancelled ? ` · ${st.cancelled} cancelled (use given back)` : ""}` : "Not used yet."}
                    </p>); })()}
                  <CouponForm c={c} />
                </details>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-dashed border-line pt-3"><p className="mb-2 text-sm font-bold">New coupon</p><CouponForm /></div>
      </Card>}
    </div>
  );

  function CouponForm({ c }: { c?: (typeof coupons)[number] }) {
    return (
      <ActionForm action={saveCouponForm} okText="Saved" className="mt-2 flex flex-wrap items-center gap-2">
        {c && <input type="hidden" name="id" value={c.id} />}
        <input name="code" defaultValue={c?.code} placeholder="CODE" aria-label="Code" className={`${small} w-28 uppercase`} required />
        <select name="discountType" defaultValue={c?.discountType ?? "PERCENT"} aria-label="Type" className={`${small} w-32`}><option value="PERCENT">% off</option><option value="FLAT">₹ off</option><option value="FREE_DELIVERY">Free delivery</option></select>
        <input name="value" defaultValue={c?.discountType === "FREE_DELIVERY" ? "" : c?.value} placeholder="Value" inputMode="numeric" aria-label="Value" className={`${small} w-20`} />
        <select name="categoryId" defaultValue={c?.categoryId ?? ""} aria-label="Only for category" className={`${small} w-36`}><option value="">Whole cart</option>{cats.map((k) => <option key={k.id} value={k.id}>{k.name} only</option>)}</select>
        <input name="maxDiscount" defaultValue={c?.maxDiscount ?? ""} placeholder="Max ₹ (for %)" inputMode="numeric" aria-label="Maximum discount" className={`${small} w-28`} />
        <input name="minOrderValue" defaultValue={c?.minOrderValue ?? ""} placeholder="Min order ₹" inputMode="numeric" aria-label="Minimum order" className={`${small} w-28`} />
        <input name="usageLimit" defaultValue={c?.usageLimit ?? ""} placeholder="Total uses" inputMode="numeric" aria-label="Total uses" className={`${small} w-24`} />
        <input name="perCustomerLimit" defaultValue={c ? c.perCustomerLimit ?? "" : 1} placeholder="Per customer" inputMode="numeric" aria-label="Uses per customer" className={`${small} w-28`} />
        <label className="text-xs">From <input name="startsAt" type="date" defaultValue={day(c?.startsAt ?? null)} aria-label="Starts" className={`${small} w-36`} /></label>
        <label className="text-xs">until <input name="expiresAt" type="date" defaultValue={day(c?.expiresAt ?? null)} aria-label="Expires" className={`${small} w-36`} /></label>
        <input name="description" defaultValue={c?.description} placeholder="Note (optional)" aria-label="Description" className={`${small} w-44`} />
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="firstOrderOnly" defaultChecked={c?.firstOrderOnly ?? false} /> First order only</label>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="autoApply" defaultChecked={c?.autoApply ?? false} /> Automatic offer (no code)</label>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={c ? c.active : true} /> On</label>
        <SubmitButton className={c ? btn : "btn-primary h-9 min-h-0 px-3 text-xs"} pendingText="…">{c ? "Save" : "Create coupon"}</SubmitButton>
      </ActionForm>
    );
  }
}
