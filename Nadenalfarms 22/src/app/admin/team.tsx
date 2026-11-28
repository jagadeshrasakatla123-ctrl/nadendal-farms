import Link from "next/link";
import { db } from "@/lib/db";
import { can, PERMISSIONS } from "@/lib/staff";
import { rupees, STATUS_LABEL, type OrderStatus } from "@/lib/rules";
import { lowStockCount } from "@/lib/stockAlerts";
import { salesReport } from "@/lib/reports";
import { getSetting } from "@/lib/settings";
import { paymentsConfig, webhookConfigured } from "@/lib/payments";
import { getLoyaltyRules } from "@/lib/loyalty";
import { messagingStatus } from "@/lib/messaging";
import { COD_ADVANCE_PERCENT, DELIVERY_FEE, FREE_DELIVERY_ABOVE, FREE_DELIVERY_FIRST_ORDER_ONLY, ONLINE_REFUND_TO, WALLET_RULES } from "@/lib/rules";
import { saveStoreSettings, toggleStaffActive, updateStaffPermissions, saveLoyaltyRules } from "@/lib/actions/adminTeam";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, Icon, inputCls, type IconName } from "@/components/kit";
import { StaffCreateForm, StaffLinkForm } from "./AdminTools";
import type { SessionUser } from "@/lib/types";
import { textMatch } from "@/lib/dbText";

// ADMIN DASHBOARD (Phase 6): overview, staff, store settings, activity log, and the page switcher.

const ist = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** "Page 2 of 7" with previous / next links. Shown only when there is more than one page. */
export function Pager({ page, total, perPage, href }: { page: number; total: number; perPage: number; href: (n: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1 && page <= 1) return null;
  const p = page;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-2 pt-1 text-sm">
      {p > 1 ? <Link href={href(Math.min(p - 1, pages))} className="btn-outline h-10 min-h-0 text-sm"><Icon name="back" className="h-4 w-4" /> Previous</Link> : <span />}
      <span className="tnum text-muted">{p > pages ? `Past the last page (${pages})` : `Page ${p} of ${pages}`}</span>
      {p < pages ? <Link href={href(p + 1)} className="btn-outline h-10 min-h-0 text-sm">Next <Icon name="next" className="h-4 w-4" /></Link> : <span />}
    </nav>
  );
}

function Tile({ icon, label, value, href, warn }: { icon: IconName; label: string; value: string | number; href?: string; warn?: boolean }) {
  const body = (
    <div className={`card h-full p-3 sm:p-4 ${warn ? "border-turmeric bg-turmeric-50" : ""} ${href ? "transition hover:border-brand" : ""}`}>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Icon name={icon} className="h-4 w-4" /> {label}</p>
      <p className="tnum mt-1 text-2xl font-extrabold">{value}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

// ---------------------------------------------------------------------------
export async function OverviewTab({ me }: { me: SessionUser }) {
  const istNow = new Date(Date.now() + 330 * 60_000); istNow.setUTCHours(0, 0, 0, 0);
  const today = new Date(istNow.getTime() - 330 * 60_000);
  const [ordersToday, placed, ready, failedRefunds, lowStock, outOfStock, approvals, messages, customers, farmers, productsOn, recent, weekOrders, paused, activity] = await Promise.all([
    can(me, "orders") ? db.order.count({ where: { createdAt: { gte: today } } }) : null,
    can(me, "orders") ? db.order.count({ where: { status: "PLACED" } }) : null,
    can(me, "orders") ? db.order.count({ where: { status: "READY_FOR_DISPATCH", deliveryBoyId: null } }) : null,
    can(me, "payments") ? db.refund.count({ where: { status: "FAILED" } }) : null,
    can(me, "inventory") ? lowStockCount(false) : null, // each product's own alert level (Phase 8)
    can(me, "inventory") ? db.product.count({ where: { isActive: true, deletedAt: null, stock: 0, availability: "AVAILABLE" } }) : null,
    can(me, "customers") ? db.user.count({ where: { approved: false, blocked: false, role: { in: ["FARMER", "DELIVERY"] } } }) : null,
    can(me, "messages") ? db.enquiry.count({ where: { status: { in: ["NEW", "READ"] } } }) : null, // support requests waiting for the team
    can(me, "customers") ? db.user.count({ where: { role: "CUSTOMER" } }) : null,
    can(me, "customers") ? db.user.count({ where: { role: "FARMER", approved: true } }) : null,
    can(me, "products") ? db.product.count({ where: { isActive: true, deletedAt: null } }) : null,
    can(me, "orders") ? db.order.findMany({ include: { customer: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 8 }) : [],
    can(me, "reports") ? db.order.findMany({ where: { createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } }, select: { createdAt: true, status: true, paymentMethod: true, total: true, discount: true, deliveryFee: true, amountRefunded: true } }) : null,
    getSetting("orders.paused"),
    can(me, "activity") ? db.adminLog.findMany({ orderBy: { createdAt: "desc" }, take: 6 }) : [],
  ]);
  const week = weekOrders ? salesReport(weekOrders.map((o) => ({ ...o, farm: "", items: [] })), 7) : null;
  const pl = (n: number, one: string, many: string) => (n === 1 ? one : many);
  const todo = [
    placed ? { n: placed, text: pl(placed, "order waiting for the farmer to confirm", "orders waiting for the farmer to confirm"), href: "/admin?tab=orders&status=PLACED" } : null,
    ready ? { n: ready, text: pl(ready, "order ready for dispatch with no delivery partner", "orders ready for dispatch with no delivery partner"), href: "/admin?tab=delivery" } : null,
    failedRefunds ? { n: failedRefunds, text: pl(failedRefunds, "refund Razorpay could not complete", "refunds Razorpay could not complete"), href: "/admin?tab=payments" } : null,
    outOfStock ? { n: outOfStock, text: pl(outOfStock, "product on sale but out of stock", "products on sale but out of stock"), href: "/admin?tab=inventory&show=low" } : null,
    approvals ? { n: approvals, text: pl(approvals, "farmer / delivery partner waiting for approval", "farmers / delivery partners waiting for approval"), href: "/admin?tab=people" } : null,
    messages ? { n: messages, text: pl(messages, "support request waiting for a reply", "support requests waiting for a reply"), href: "/admin?tab=messages" } : null,
  ].filter((x): x is { n: number; text: string; href: string } => !!x);

  return (
    <div className="space-y-4">
      {paused === "1" && <p className="flex items-center gap-2 rounded-2xl bg-danger-50 p-3 text-sm font-semibold text-danger"><Icon name="clock" className="h-5 w-5" /> New orders are paused (Settings).</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ordersToday !== null && <Tile icon="receipt" label="Orders today" value={ordersToday} href="/admin?tab=orders" />}
        {week && <Tile icon="wallet" label="Sales, last 7 days" value={rupees(week.totals.sales)} href="/admin?tab=reports&days=7" />}
        {week && <Tile icon="receipt" label="Orders, last 7 days" value={week.totals.orders} href="/admin?tab=reports&days=7" />}
        {lowStock !== null && <Tile icon="box" label="Low stock (at alert level)" value={lowStock} href="/admin?tab=inventory" warn={lowStock > 0} />}
        {customers !== null && <Tile icon="users" label="Customers" value={customers} href="/admin?tab=people&role=CUSTOMER" />}
        {farmers !== null && <Tile icon="leaf" label="Approved farmers" value={farmers} href="/admin?tab=people&role=FARMER" />}
        {productsOn !== null && <Tile icon="store" label="Products on sale" value={productsOn} href="/admin?tab=products&show=on" />}
      </div>

      <section className="card space-y-2 p-4 sm:p-5">
        <h2 className="h-section">Needs attention</h2>
        {todo.length === 0 ? <p className="flex items-center gap-2 text-sm text-brand-dark"><Icon name="check" className="h-5 w-5" /> Nothing waiting right now.</p> : (
          <ul className="divide-y divide-line">{todo.map((t) => (
            <li key={t.href}><Link href={t.href} className="flex min-h-[48px] items-center justify-between gap-3 text-sm hover:text-brand"><span><b className="tnum">{t.n}</b> {t.text}</span><Icon name="next" className="h-4 w-4" /></Link></li>
          ))}</ul>
        )}
      </section>

      {can(me, "orders") && (
        <section className="card space-y-2 p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="h-section">Latest orders</h2><Link href="/admin?tab=orders" className="text-sm font-bold text-brand">All orders</Link></div>
          {recent.length === 0 ? <p className="text-sm text-muted">No orders yet.</p> : (
            <ul className="divide-y divide-line">{recent.map((o) => (
              <li key={o.id} className="tnum flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><Link href={`/orders/${o.id}`} className="font-mono font-bold hover:text-brand">#{o.id.slice(-6).toUpperCase()}</Link> · {o.customer.name} <span className="text-muted">· {ist(o.createdAt)}</span></span>
                <span><b>{rupees(o.total)}</b> <span className="chip ml-1 bg-page text-xs">{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span></span>
              </li>
            ))}</ul>
          )}
        </section>
      )}

      {can(me, "activity") && activity.length > 0 && (
        <section className="card space-y-2 p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="h-section">Recent admin activity</h2><Link href="/admin?tab=activity" className="text-sm font-bold text-brand">Activity log</Link></div>
          <ul className="divide-y divide-line text-sm">{activity.map((a) => <li key={a.id} className="py-1.5"><b>{a.actorName}</b> · {a.action}{a.details && <span className="text-muted"> · {a.details}</span>} <span className="text-xs text-muted">· {ist(a.createdAt)}</span></li>)}</ul>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function StaffTab() {
  const staff = await db.user.findMany({ where: { role: "STAFF" }, orderBy: [{ blocked: "asc" }, { name: "asc" }] });
  const perms = Object.entries(PERMISSIONS);
  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4 sm:p-5">
        <h2 className="h-section">Add a team member</h2>
        <p className="text-sm text-muted">They get their own login and see only the sections you tick. You get a one-time link to send them, so they choose their own password. Only you (the owner) can manage the team, settings, blocking and password links.</p>
        <StaffCreateForm permissions={perms} />
      </section>
      {staff.length === 0 ? <EmptyState icon="users" title="No team members yet" text="Add people who help run the shop – for example someone to handle orders and stock." /> : staff.map((u) => {
        const has = u.permissions.split(",").filter(Boolean);
        return (
          <section key={u.id} className={`card space-y-3 p-4 sm:p-5 ${u.blocked ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-extrabold">{u.name} {u.blocked && <span className="chip ml-1 bg-danger-50 text-danger">Login off</span>}</p><p className="tnum text-sm text-muted">{u.phone} · added {u.createdAt.toLocaleDateString("en-IN")}</p></div>
              <div className="flex flex-wrap gap-2">
                <StaffLinkForm userId={u.id} />
                <ActionForm action={toggleStaffActive}><input type="hidden" name="id" value={u.id} /><SubmitButton className={u.blocked ? "btn-outline h-9 min-h-0 px-3 text-xs" : "btn-danger h-9 min-h-0 px-3 text-xs"} pendingText="…" confirm={u.blocked ? undefined : `Turn off ${u.name}'s login? They are logged out everywhere at once.`}>{u.blocked ? "Turn login on" : "Turn login off"}</SubmitButton></ActionForm>
              </div>
            </div>
            <ActionForm action={updateStaffPermissions} okText="Permissions saved" className="space-y-2">
              <input type="hidden" name="id" value={u.id} />
              <fieldset className="grid gap-1.5 sm:grid-cols-2"><legend className="mb-1 text-sm font-bold">May use</legend>
                {perms.map(([k, label]) => <label key={k} className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="permissions" value={k} defaultChecked={has.includes(k)} className="h-4 w-4 accent-[#476E19]" /> {label}</label>)}
              </fieldset>
              <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">Save permissions</SubmitButton>
            </ActionForm>
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function StoreSettingsTab() {
  const [paused, message, loyalty] = await Promise.all([getSetting("orders.paused"), getSetting("orders.pausedMessage"), getLoyaltyRules()]);
  const pay = paymentsConfig();
  const msg = messagingStatus();
  const rows: [string, string][] = [
    ["Online payment (Razorpay)", pay.mode === "off" ? "Not set up – add keys in .env" : pay.mode === "demo" ? "Developer test window" : pay.mode === "test" ? "TEST mode" : "LIVE"],
    ["Razorpay webhook", webhookConfigured() ? "Secret set" : "Not set up"],
    ["Email (Resend)", msg.email ? "Set up" : "Not set up"],
    ["SMS (MSG91)", msg.sms ? `Set up – ${msg.smsTemplates.length} message types` : "Not set up"],
    ["Refunds for online payments", (process.env.ONLINE_REFUND_TO === "SOURCE" || process.env.ONLINE_REFUND_TO === "WALLET" ? process.env.ONLINE_REFUND_TO : ONLINE_REFUND_TO) === "SOURCE" ? "Back to UPI / card / bank" : "To the Nadendla wallet"],
    ["Delivery charge", FREE_DELIVERY_FIRST_ORDER_ONLY ? `${rupees(DELIVERY_FEE)}; free only on a customer's first order of ${rupees(FREE_DELIVERY_ABOVE)} or more (fee and amount can be set per PIN code in Delivery)` : `${rupees(DELIVERY_FEE)} below ${rupees(FREE_DELIVERY_ABOVE)}, free above (per PIN code in Delivery)`],
    ["Cash-on-delivery advance", `${COD_ADVANCE_PERCENT}%`],
    ["Wallet ₹ rule", WALLET_RULES.appliesTo.length ? `${rupees(WALLET_RULES.minBalance)} needed for ${WALLET_RULES.appliesTo.join(", ")}` : `Only the ${rupees(300)} minimum top-up`],
  ];
  return (
    <div className="space-y-4">
      <section className="card space-y-3 p-4 sm:p-5">
        <h2 className="h-section">Taking orders</h2>
        <ActionForm action={saveStoreSettings} okText="Saved" className="space-y-3">
          <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold"><input type="checkbox" name="paused" defaultChecked={paused === "1"} className="h-5 w-5 accent-[#B91C1C]" /> Pause new orders (customers can still browse; checkout shows the message below)</label>
          <label className="block text-sm"><span className="mb-1 block font-bold">Message shown at checkout while paused</span>
            <input name="pausedMessage" defaultValue={message} maxLength={200} placeholder="e.g. Closed for Sankranti – orders open again on 16 January." className={inputCls} /></label>
          <SubmitButton className="btn-primary h-11 min-h-0" pendingText="Saving…">Save</SubmitButton>
        </ActionForm>
      </section>
      <section className="card space-y-3 p-4 sm:p-5">
        <h2 className="h-section">Reward points</h2>
        <p className="text-sm text-muted">Starting rules – <b>to confirm</b>. Changes apply to new points and checkouts; points customers already have keep their value and expiry.</p>
        <ActionForm action={saveLoyaltyRules} okText="Saved" className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold sm:col-span-2"><input type="checkbox" name="enabled" defaultChecked={loyalty.enabled} className="h-5 w-5 accent-[#476E19]" /> Customers earn and use points</label>
          <label className="block text-sm"><span className="mb-1 block font-bold">Points earned per ₹100 of items</span><input name="earnPer100" type="number" min={0} max={100} required defaultValue={loyalty.earnPer100} className={inputCls} /></label>
          <label className="block text-sm"><span className="mb-1 block font-bold">Points for ₹1 off</span><input name="pointsPerRupee" type="number" min={1} max={100} required defaultValue={loyalty.pointsPerRupee} className={inputCls} /></label>
          <label className="block text-sm"><span className="mb-1 block font-bold">Points expire after (months)</span><input name="expiryMonths" type="number" min={1} max={60} required defaultValue={loyalty.expiryMonths} className={inputCls} /></label>
          <div className="flex items-end"><SubmitButton className="btn-primary h-11 min-h-0" pendingText="Saving…">Save rules</SubmitButton></div>
        </ActionForm>
      </section>
      <section className="card space-y-2 p-4 sm:p-5">
        <h2 className="h-section">How the shop is set up</h2>
        <p className="text-sm text-muted">Secret keys live only in the server&apos;s <code>.env</code> file and are never shown here. Business numbers are in <code>src/lib/rules.ts</code> (see the docs).</p>
        <dl className="divide-y divide-line text-sm">{rows.map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-2 py-2"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
export async function ActivityTab({ page, q }: { page: number; q?: string }) {
  const term = (q ?? "").trim().slice(0, 60);
  const where = term ? { OR: [{ action: textMatch(term) }, { actorName: textMatch(term) }, { target: textMatch(term) }, { details: textMatch(term) }] } : {};
  const [total, rows] = await Promise.all([
    db.adminLog.count({ where }),
    db.adminLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }),
  ]);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="tab" value="activity" />
        <input name="q" defaultValue={term} placeholder="Search person, action or record" aria-label="Search activity" className="h-10 w-64 rounded-xl border border-line px-3 text-sm" />
        <button type="submit" className="btn-outline h-10 min-h-0 text-sm">Search</button>
      </form>
      <p className="text-sm text-muted">Every important change made in the dashboard or the admin API, newest first. The log cannot be edited.</p>
      {rows.length === 0 ? <EmptyState icon="receipt" title={term ? "Nothing matches" : "No admin activity yet"} /> : (
        <div className="card overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-page text-xs text-muted"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">What</th><th className="p-3">Record</th><th className="p-3">Details</th></tr></thead>
          <tbody className="divide-y divide-line">{rows.map((r) => (
            <tr key={r.id} className="align-top"><td className="whitespace-nowrap p-3 text-xs">{ist(r.createdAt)}</td><td className="p-3 font-semibold">{r.actorName}</td><td className="p-3 font-mono text-xs">{r.action}</td><td className="p-3 font-mono text-[11px] text-muted">{r.target}</td><td className="p-3 text-xs">{r.details}</td></tr>
          ))}</tbody>
        </table></div>
      )}
      <Pager page={page} total={total} perPage={50} href={(n) => `/admin?${new URLSearchParams({ tab: "activity", ...(term ? { q: term } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />
    </div>
  );
}
