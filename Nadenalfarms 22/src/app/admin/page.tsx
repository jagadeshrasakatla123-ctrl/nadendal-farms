import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can, type OwnerOnly, type Permission } from "@/lib/staff";
import { lowStockCount } from "@/lib/stockAlerts";
import { archiveProduct, restoreProduct } from "@/lib/actions/adminTeam";
import { db } from "@/lib/db";
import { ADMIN_CANCELLABLE_STATUSES, ORDER_STATUSES, PAYMENT_LABEL, PAYMENT_STATUS_LABEL, rupees, STATUS_LABEL, TRANSITIONS, type OrderStatus, type PaymentStatus } from "@/lib/rules";
import { CategoriesTab, InventoryTab, PaymentsTab, ReportsTab, DeliveryTab, CouponsTab } from "./sections";
import { ActivityTab, OverviewTab, Pager, StaffTab, StoreSettingsTab } from "./team";
import { deleteCustomerAccount, toggleApproval, toggleBlocked, toggleVerified } from "@/lib/actions/admin";
import { SupportTab } from "./support";
import { HealthTab } from "./health";
import PreorderBookings from "@/components/PreorderBookings";
import { paymentsConfig } from "@/lib/payments";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState, Icon, type IconName } from "@/components/kit";
import ProductEditor from "@/components/ProductEditor";
import { getCatalog } from "@/lib/catalog";
import { AddProductForm, CancelOrderForm, MoveOrderForm, ReassignForm, ReconcileButton, RefundForm, ResetLinkForm } from "./AdminTools";
import type { SessionUser } from "@/lib/types";
import { textMatch } from "@/lib/dbText";

export const metadata: Metadata = { title: "Admin dashboard" };

const ROLE_LABEL: Record<string, string> = { FARMER: "Farmer", DELIVERY: "Delivery", CUSTOMER: "Customer" };
const MODULES: { tab: string; label: string; need: Permission | OwnerOnly | null }[] = [
  { tab: "overview", label: "Overview", need: null },
  { tab: "orders", label: "Orders", need: "orders" },
  { tab: "preorders", label: "Pre-orders", need: "orders" },
  { tab: "products", label: "Products", need: "products" },
  { tab: "categories", label: "Categories", need: "products" },
  { tab: "inventory", label: "Inventory", need: "inventory" },
  { tab: "people", label: "Customers & partners", need: "customers" },
  { tab: "payments", label: "Payments", need: "payments" },
  { tab: "delivery", label: "Delivery", need: "delivery" },
  { tab: "coupons", label: "Offers & coupons", need: "coupons" },
  { tab: "reports", label: "Reports", need: "reports" },
  { tab: "messages", label: "Support", need: "messages" },
  { tab: "health", label: "System health", need: "system" },
  { tab: "staff", label: "Staff", need: "staff" },
  { tab: "settings", label: "Settings", need: "settings" },
  { tab: "activity", label: "Activity log", need: "activity" },
];
type SP = { tab?: string; farmer?: string; days?: string; show?: string; status?: string; q?: string; role?: string; page?: string; cat?: string; view?: string; topic?: string; trend?: string };

// ADMIN DASHBOARD – for the owner (ADMIN) and team members (STAFF). Each module is shown only to people with its
// permission (src/lib/staff.ts), and every button checks the permission again on the server.
// All numbers come from real database records.
export default async function AdminPanel({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await requireUser(["ADMIN", "STAFF"], "/admin");
  const sp = await searchParams;
  const allowed = MODULES.filter((m) => m.need === null || can(me, m.need));
  const tab = allowed.find((m) => m.tab === sp.tab)?.tab ?? "overview";
  const page = Math.max(1, Math.min(10_000, Number.parseInt(sp.page ?? "1", 10) || 1));

  const [pending, newMessages, lowStock, waitingOrders, bookings] = await Promise.all([
    can(me, "customers") ? db.user.count({ where: { approved: false, blocked: false, role: { in: ["FARMER", "DELIVERY"] } } }) : 0,
    can(me, "messages") ? db.enquiry.count({ where: { status: { in: ["NEW", "READ"] } } }) : 0, // waiting for the team
    can(me, "inventory") ? lowStockCount(true) : 0, // each product's own alert level (Phase 8)
    can(me, "orders") ? db.order.count({ where: { status: "PLACED" } }) : 0,
    can(me, "orders") ? db.preorderRecord.count({ where: { status: "ADVANCE_PAID" } }) : 0,
  ]);
  const badge: Record<string, number> = { people: pending, messages: newMessages, inventory: lowStock, orders: waitingOrders, preorders: bookings };

  return (
    <div className="container-x space-y-5 py-5 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="h-page">Admin dashboard</h1>
          <p className="text-sm text-muted">Signed in as <b className="text-ink">{me.name}</b> · {me.role === "ADMIN" ? "Owner (all sections)" : `Staff – ${(me.permissions ?? []).map((p) => p).join(", ") || "no sections yet"}`}</p>
        </div>
      </div>

      <nav aria-label="Admin sections" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:rounded-2xl sm:border sm:border-line sm:bg-white sm:p-1">
        {allowed.map((m) => (
          <TabLink key={m.tab} href={`/admin?tab=${m.tab}`} active={tab === m.tab}>{m.label}{badge[m.tab] > 0 && <Badge n={badge[m.tab]} />}</TabLink>
        ))}
      </nav>

      {tab === "overview" && <OverviewTab me={me} />}
      {tab === "orders" && <OrdersTab status={sp.status} q={sp.q} page={page} me={me} />}
      {tab === "preorders" && <PreorderBookings />}
      {tab === "products" && <ProductsTab sp={sp} page={page} />}
      {tab === "categories" && <CategoriesTab />}
      {tab === "inventory" && <InventoryTab show={sp.show === "all" ? "all" : "low"} q={sp.q} page={page} />}
      {tab === "people" && <PeopleTab q={sp.q} role={sp.role} page={page} me={me} />}
      {tab === "payments" && <PaymentsTab page={page} status={sp.status} />}
      {tab === "delivery" && <DeliveryTab />}
      {tab === "coupons" && <CouponsTab />}
      {tab === "reports" && <ReportsTab days={[7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30} trend={sp.trend === "month" ? "month" : "week"} />}
      {tab === "messages" && <SupportTab view={sp.view} status={sp.status} topic={sp.topic} page={page} />}
      {tab === "health" && <HealthTab />}
      {tab === "staff" && <StaffTab />}
      {tab === "settings" && <StoreSettingsTab />}
      {tab === "activity" && <ActivityTab page={page} q={sp.q} />}
    </div>
  );
}

const PER_PAGE = 25;

async function ProductsTab({ sp, page }: { sp: SP; page: number }) {
  const show = ["on", "off", "archived"].includes(sp.show ?? "") ? sp.show! : "all";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const catalog = await getCatalog();
  const categories = catalog.categories.map((c) => ({ id: c.id, name: c.name, status: c.status }));
  const where = {
    ...(show === "archived" ? { deletedAt: { not: null } } : { deletedAt: null }),
    ...(show === "on" ? { isActive: true } : show === "off" ? { isActive: false } : {}),
    ...(sp.farmer ? { farmerId: sp.farmer } : {}),
    ...(sp.cat ? { category: sp.cat } : {}),
    ...(q ? { OR: [{ name: textMatch(q) }, { sku: textMatch(q) }, { slug: textMatch(q.toLowerCase()) }] } : {}),
  };
  const [farmerList, total, products] = await Promise.all([
    db.user.findMany({ where: { role: "FARMER" }, select: { id: true, name: true, farmName: true, approved: true }, orderBy: { name: "asc" } }),
    db.product.count({ where }),
    db.product.findMany({ where, include: { farmer: { select: { farmName: true, name: true } } }, orderBy: [{ updatedAt: "desc" }], skip: (page - 1) * PER_PAGE, take: PER_PAGE }),
  ]);
  const qs = (over: Record<string, string | undefined>) => {
    const u = new URLSearchParams({ tab: "products", ...(show !== "all" ? { show } : {}), ...(q ? { q } : {}), ...(sp.farmer ? { farmer: sp.farmer } : {}), ...(sp.cat ? { cat: sp.cat } : {}) });
    for (const [k, v] of Object.entries(over)) { if (v) u.set(k, v); else u.delete(k); }
    return `/admin?${u}`;
  };
  return (
    <div className="space-y-3">
      <AddProductForm farmers={farmerList.map((f) => ({ id: f.id, name: `${f.farmName ?? f.name}${f.approved ? "" : " (not approved)"}` }))} categories={categories} />
      <form className="flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="tab" value="products" />
        <input name="q" defaultValue={q} placeholder="Search name or SKU" aria-label="Search products" className="h-10 w-56 rounded-xl border border-line px-3 text-sm" />
        <select name="cat" defaultValue={sp.cat ?? ""} aria-label="Category" className="h-10 rounded-xl border border-line px-2 text-sm"><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select name="farmer" defaultValue={sp.farmer ?? ""} aria-label="Farmer" className="h-10 rounded-xl border border-line px-2 text-sm"><option value="">All farmers</option>{farmerList.map((f) => <option key={f.id} value={f.id}>{f.farmName ?? f.name}</option>)}</select>
        <select name="show" defaultValue={show === "all" ? "" : show} aria-label="Status" className="h-10 rounded-xl border border-line px-2 text-sm"><option value="">On + off</option><option value="on">On sale</option><option value="off">Switched off</option><option value="archived">Archived</option></select>
        <button type="submit" className="btn-outline h-10 min-h-0 text-sm">Apply</button>
        {(q || sp.cat || sp.farmer || show !== "all") && <Link href="/admin?tab=products" className="btn-ghost h-10 min-h-0 text-sm">Clear</Link>}
      </form>
      <p className="text-sm text-muted"><b className="tnum text-ink">{total}</b> product{total === 1 ? "" : "s"}{show === "archived" ? " in the archive" : ""}. Farmers can also add products from their own panel.</p>
      {products.length === 0 && <EmptyState icon="leaf" title={q || sp.cat || sp.farmer || show !== "all" ? "No products match" : "No products yet"} text={q || sp.cat || sp.farmer || show !== "all" ? "Try clearing the filters." : "Add the first real product above, or let farmers add theirs."} />}
      {products.map((p) => p.deletedAt ? (
        <div key={p.id} className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
          <span><b>{p.name}</b> · {p.unit} · {rupees(p.price)} <span className="text-muted">· {p.farmer.farmName ?? p.farmer.name} · archived {p.deletedAt.toLocaleDateString("en-IN")}</span></span>
          <ActionForm action={restoreProduct} okText="Restored (switched off)"><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">Restore</SubmitButton></ActionForm>
        </div>
      ) : (
        <div key={p.id} className="space-y-1">
          <ProductEditor p={{ ...p, farmName: p.farmer.farmName ?? p.farmer.name }} categories={categories.filter((c) => c.status === "ACTIVE")} />
          <ActionForm action={archiveProduct} className="flex justify-end" okText="Archived"><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn-ghost h-9 min-h-0 text-xs text-danger" pendingText="…" confirm={`Archive ${p.name}? It disappears from the shop and from carts; old orders keep it. You can restore it later.`}>Archive</SubmitButton></ActionForm>
        </div>
      ))}
      <Pager page={page} total={total} perPage={PER_PAGE} href={(n) => qs({ page: n > 1 ? String(n) : undefined })} />
    </div>
  );
}

async function PeopleTab({ q, role, page, me }: { q?: string; role?: string; page: number; me: SessionUser }) {
  const term = (q ?? "").trim().slice(0, 60);
  const roleOk = ["FARMER", "DELIVERY", "CUSTOMER"].includes(role ?? "") ? role! : null;
  const where = {
    role: roleOk ? roleOk : { in: ["FARMER", "DELIVERY", "CUSTOMER"] },
    ...(term ? { OR: [{ name: textMatch(term) }, { phone: textMatch(term.replace(/\D/g, "") || term) }, { farmName: textMatch(term) }] } : {}),
  };
  const [total, people] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({ where, orderBy: [{ approved: "asc" }, { blocked: "desc" }, { role: "asc" }, { createdAt: "desc" }], skip: (page - 1) * PER_PAGE, take: PER_PAGE }),
  ]);
  const owner = can(me, "accounts");
  const spend = await db.order.groupBy({ by: ["customerId"], where: { customerId: { in: people.map((p) => p.id) }, status: { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } }, _count: true, _sum: { total: true } });
  const spendOf = (id: string) => spend.find((x) => x.customerId === id);
  return (
    <div className="space-y-2">
      <form className="flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="tab" value="people" />
        <input name="q" defaultValue={term} placeholder="Search name, phone or farm" aria-label="Search people" className="h-10 w-64 rounded-xl border border-line px-3 text-sm" />
        <select name="role" defaultValue={roleOk ?? ""} aria-label="Role" className="h-10 rounded-xl border border-line px-2 text-sm"><option value="">Everyone</option><option value="CUSTOMER">Customers</option><option value="FARMER">Farmers</option><option value="DELIVERY">Delivery partners</option></select>
        <button type="submit" className="btn-outline h-10 min-h-0 text-sm">Search</button>
      </form>
      <p className="text-sm text-muted">New farmers and delivery partners appear first. <b className="tnum text-ink">{total}</b> {total === 1 ? "person" : "people"}.{!owner && " Blocking accounts and password-reset links are for the owner only."}</p>
      {people.length === 0 && <EmptyState icon="users" title={term || roleOk ? "Nobody matches" : "No accounts yet"} />}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-page text-xs text-muted">
            <tr><th className="p-3">Name</th><th className="p-3">Role</th><th className="p-3">Phone</th><th className="p-3">Joined</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {people.map((u) => {
              const needsApproval = u.role === "FARMER" || u.role === "DELIVERY";
              const status = u.deletedAt ? { t: "Deleted on request", c: "bg-page text-muted" } : u.blocked ? { t: "Blocked", c: "bg-danger-50 text-danger" } : needsApproval && !u.approved ? { t: "Waiting approval", c: "bg-turmeric text-ink" } : { t: "Active", c: "bg-brand-50 text-brand-dark" };
              return (
                <tr key={u.id} className={!u.blocked && needsApproval && !u.approved ? "bg-turmeric-50/60" : ""}>
                  <td className="p-3 font-bold">{u.name}{u.farmName && <span className="block text-xs font-normal text-muted">{u.farmName}{u.location && ` · ${u.location}`}</span>}
                    {u.role === "CUSTOMER" && <span className="tnum block text-xs font-normal text-muted">{spendOf(u.id)?._count ?? 0} orders · {rupees(spendOf(u.id)?._sum.total ?? 0)} · wallet {rupees(u.walletBalance)}</span>}</td>
                  <td className="p-3">{ROLE_LABEL[u.role] ?? u.role}</td>
                  <td className="tnum p-3"><a href={`tel:${u.phone}`} className="hover:text-brand">{u.phone}</a></td>
                  <td className="p-3 text-xs">{u.createdAt.toLocaleDateString("en-IN")}</td>
                  <td className="p-3"><span className={`chip ${status.c}`}>{status.t}</span></td>
                  <td className="p-3">
                    {u.deletedAt ? <span className="text-xs text-muted">Personal data removed {u.deletedAt.toLocaleDateString("en-IN")}. Orders kept for records.</span> : (
                    <div className="flex flex-wrap items-start gap-2">
                      {needsApproval && (
                        <ActionForm action={toggleApproval}>
                          <input type="hidden" name="id" value={u.id} />
                          <SubmitButton className={u.approved ? "btn-outline h-9 min-h-0 px-3 text-xs" : "btn-primary h-9 min-h-0 px-3 text-xs"} pendingText="…"
                            confirm={u.approved ? `Remove approval for ${u.name}? They will not be able to use their panel.` : undefined}>
                            {u.approved ? "Unapprove" : "Approve"}
                          </SubmitButton>
                        </ActionForm>
                      )}
                      {u.role === "FARMER" && (
                        <ActionForm action={toggleVerified}>
                          <input type="hidden" name="id" value={u.id} />
                          <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">{u.verified ? "Remove ✔ badge" : "Give ✔ badge"}</SubmitButton>
                        </ActionForm>
                      )}
                      {owner && <ResetLinkForm userId={u.id} name={u.name} />}
                      {owner && <ActionForm action={toggleBlocked}>
                        <input type="hidden" name="id" value={u.id} />
                        <SubmitButton className={u.blocked ? "btn-outline h-9 min-h-0 px-3 text-xs" : "btn-danger h-9 min-h-0 px-3 text-xs"} pendingText="…"
                          confirm={u.blocked ? undefined : `Block ${u.name}? They are logged out everywhere and cannot log in or order.`}>
                          {u.blocked ? "Unblock" : "Block"}
                        </SubmitButton>
                      </ActionForm>}
                      {owner && u.role === "CUSTOMER" && (
                        <details className="text-xs">
                          <summary className="btn-ghost h-9 min-h-0 cursor-pointer list-none px-2 text-xs text-danger">Delete data…</summary>
                          <ActionForm action={deleteCustomerAccount} okText="Personal data removed" className="mt-1 flex flex-wrap items-center gap-1">
                            <input type="hidden" name="id" value={u.id} />
                            <input name="confirm" placeholder="Type DELETE" aria-label="Type DELETE to confirm" required className="h-9 w-28 rounded-lg border border-line px-2 text-xs" />
                            <SubmitButton className="btn-danger h-9 min-h-0 px-3 text-xs" pendingText="…" confirm={`Remove ${u.name}'s personal data? Only when the customer asked for it. Orders stay (without name, phone or address). This can't be undone.`}>Remove</SubmitButton>
                          </ActionForm>
                        </details>
                      )}
                    </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={total} perPage={PER_PAGE} href={(n) => `/admin?${new URLSearchParams({ tab: "people", ...(term ? { q: term } : {}), ...(roleOk ? { role: roleOk } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />
    </div>
  );
}

async function OrdersTab({ status, q, page, me }: { status?: string; q?: string; page: number; me: SessionUser }) {
  const st = ORDER_STATUSES.includes(status as OrderStatus) ? (status as OrderStatus) : null;
  const term = (q ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 30);
  const where = { ...(st ? { status: st } : {}), ...(term ? { OR: [{ groupId: textMatch(term) }, { id: { endsWith: term.toLowerCase() } }, { phone: textMatch(term) }] } : {}) };
  const [total, orders, partners, stuck, counts, paidOnline] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      include: { customer: { select: { name: true } }, farmer: { select: { farmName: true, name: true } }, deliveryBoy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    db.user.findMany({ where: { role: "DELIVERY", approved: true, blocked: false }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.payment.count({ where: { status: { in: ["CREATED", "FAILED"] }, createdAt: { lt: new Date(Date.now() - 10 * 60 * 1000) } } }),
    db.order.groupBy({ by: ["status"], _count: true }),
    db.payment.findMany({ where: { purpose: "CHECKOUT", status: "PAID", provider: "RAZORPAY", gatewayPaymentId: { startsWith: "pay_" } }, select: { groupId: true } }),
  ]);
  const pay = paymentsConfig();
  const online = new Set(paidOnline.map((p) => p.groupId));
  const moves = (from: string) => TRANSITIONS.filter((t) => t.from === from && t.roles.includes("ADMIN") && t.to !== "ASSIGNED" && (can(me, "payments") || !["REFUND_PROCESSING", "REFUNDED"].includes(t.to))).map((t) => ({ to: t.to, label: t.label }));
  const n = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return (
    <div className="space-y-3">
      {can(me, "payments") && (
        <div className="card flex flex-wrap items-start justify-between gap-3 p-4">
          <div className="text-sm">
            <p className="font-bold">Online payments: <span className="uppercase">{pay.mode === "off" ? "not set up (no Razorpay keys)" : pay.mode === "demo" ? "test pop-up (no gateway)" : pay.mode === "test" ? "Razorpay TEST mode" : "Razorpay LIVE"}</span></p>
            {pay.problem && <p className="text-danger">{pay.problem}</p>}
            <p className="text-muted">{stuck} unfinished payment{stuck === 1 ? "" : "s"} older than 10 minutes.</p>
          </div>
          <ReconcileButton />
        </div>
      )}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip href="/admin?tab=orders" active={!st}>All</Chip>
        {ORDER_STATUSES.filter((s) => n(s) > 0).map((s) => <Chip key={s} href={`/admin?tab=orders&status=${s}`} active={st === s}>{STATUS_LABEL[s]} ({n(s)})</Chip>)}
      </div>
      <form className="flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="tab" value="orders" />
        {st && <input type="hidden" name="status" value={st} />}
        <input name="q" defaultValue={q ?? ""} placeholder="Order ID, #number or phone" aria-label="Search orders" className="h-10 w-64 rounded-xl border border-line px-3 text-sm" />
        <button type="submit" className="btn-outline h-10 min-h-0 text-sm">Search</button>
      </form>
      {orders.length === 0 ? <EmptyState icon="receipt" title={st || term ? "No matching orders" : "No orders yet"} /> : (
        <>
          <p className="text-sm text-muted"><b className="tnum text-ink">{total}</b>{st ? ` “${STATUS_LABEL[st]}”` : ""} order{total === 1 ? "" : "s"}, newest first.</p>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-page text-xs text-muted">
                <tr><th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Farmer</th><th className="p-3">Delivery</th><th className="p-3">Payment</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((o) => (
                  <tr key={o.id} className="align-top">
                    <td className="p-3"><Link href={`/orders/${o.id}`} className="font-mono text-xs font-bold hover:text-brand">#{o.id.slice(-6).toUpperCase()}</Link><span className="block text-xs text-muted">{o.createdAt.toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span></td>
                    <td className="p-3">{o.customer.name}</td>
                    <td className="p-3">{o.farmer.farmName ?? o.farmer.name}</td>
                    <td className="p-3">{o.deliveryBoy?.name ?? <span className="text-muted">—</span>}</td>
                    <td className="p-3 text-xs">{PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod}{o.balanceDue > 0 && o.status !== "CANCELLED" && <span className="tnum block text-muted">{rupees(o.balanceDue)} due</span>}<span className="block text-[11px] text-muted">{PAYMENT_STATUS_LABEL[o.paymentStatus as PaymentStatus] ?? o.paymentStatus}</span></td>
                    <td className="tnum p-3 font-bold">{rupees(o.total)}</td>
                    <td className="p-3"><span className={`chip ${o.status === "CANCELLED" ? "bg-danger-50 text-danger" : o.status === "DELIVERED" ? "bg-brand-50 text-brand-dark" : "bg-turmeric-50 text-turmeric-ink"}`}>{STATUS_LABEL[o.status as OrderStatus] ?? o.status}</span></td>
                    <td className="p-3">
                      {ADMIN_CANCELLABLE_STATUSES.includes(o.status as OrderStatus) && <CancelOrderForm orderId={o.id} />}
                      {["READY_FOR_DISPATCH", "ASSIGNED", "OUT_FOR_DELIVERY"].includes(o.status) && <ReassignForm orderId={o.id} current={o.deliveryBoyId} partners={partners} canRelease={o.status === "ASSIGNED"} />}
                      <MoveOrderForm orderId={o.id} options={moves(o.status)} />
                      {can(me, "payments") && o.amountPaid - o.amountRefunded > 0 && <RefundForm orderId={o.id} max={o.amountPaid - o.amountRefunded} canSource={o.paymentMethod === "ONLINE" && online.has(o.groupId)} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} total={total} perPage={PER_PAGE} href={(n) => `/admin?${new URLSearchParams({ tab: "orders", ...(st ? { status: st } : {}), ...(q ? { q } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`} />
        </>
      )}
    </div>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-[44px] shrink-0 items-center rounded-xl px-4 text-sm font-bold ${active ? "bg-brand text-white" : "text-ink hover:bg-brand-50"}`}>{children}</Link>;
}
function Badge({ n }: { n: number }) {
  return <span className="tnum ml-1.5 rounded-full bg-turmeric px-1.5 text-[11px] font-extrabold text-ink">{n}</span>;
}
function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return <Link href={href} aria-current={active ? "page" : undefined} className={`flex h-10 shrink-0 items-center rounded-full border px-4 text-[13px] font-semibold ${active ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>{children}</Link>;
}
function Stat({ icon, label, value, highlight, href }: { icon: IconName; label: string; value: number | string; highlight?: boolean; href?: string }) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><Icon name={icon} className="h-4 w-4" /> {label}</p>
      <p className="tnum mt-1 text-2xl font-extrabold">{value}</p>
    </>
  );
  const cls = `card block p-4 ${highlight ? "border-turmeric bg-turmeric-50" : ""}`;
  return href ? <Link href={href} className={`${cls} hover:shadow-card`}>{body}</Link> : <div className={cls}>{body}</div>;
}
