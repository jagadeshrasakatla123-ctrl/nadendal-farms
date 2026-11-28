"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertPermission, logAdmin, teamActor } from "@/lib/staff";
import { checkCategoryInput } from "@/lib/productRules";
import { CatalogError, createCategory, updateCategory, updateStockCount } from "@/lib/catalogAdmin";
import { checkCouponSettings, checkServiceAreaInput, checkSlotSettings } from "@/lib/checkoutRules";
import { adminRefund, failedRefundToWallet, retryRefund } from "@/lib/refunds";
import { deliverPending } from "@/lib/notify";
import { adminResetLink } from "@/lib/passwordReset";
import { int, text } from "@/lib/validate";
import type { FormState } from "./auth";

// ADMIN DASHBOARD ACTIONS (Phase 4) – every function checks the ADMIN role on the server first.
// Each one uses the same checks as the admin API, so a form and an API call follow identical rules.

const refresh = () => revalidatePath("/", "layout");
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const on = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";
const orNull = (v: string) => (v === "" ? null : v);
function fail(e: unknown): never {
  throw e instanceof CatalogError ? new Error(e.message) : e;
}

// ---- Categories ----
export async function saveCategoryForm(form: FormData) {
  const me = await assertPermission("products");
  const id = str(form, "id");
  const raw = { id: id || undefined, name: str(form, "name"), description: str(form, "description"), emoji: str(form, "emoji") || undefined, status: str(form, "status"), sortOrder: str(form, "sortOrder") || 0, perishable: on(form, "perishable") };
  const isNew = form.get("isNew") === "1";
  const c = checkCategoryInput(raw, !isNew);
  if (!c.ok) throw new Error(c.error);
  try { if (isNew) await createCategory(c.value); else await updateCategory(id, c.value); } catch (e) { fail(e); }
  await logAdmin(db, me, isNew ? "category.create" : "category.update", id || c.value.id || "", `${c.value.name ?? ""} ${c.value.status ?? ""}`.trim());
  refresh();
}

// ---- Inventory ----
export async function setStockForm(form: FormData) {
  const a = await assertPermission("inventory");
  const stock = int(form.get("stock"), 0, 100_000);
  if (stock === null) throw new Error("Stock must be a whole number from 0 to 1,00,000.");
  const note = text(form.get("note"), 1, 120) ?? "Stock count by admin";
  try { await updateStockCount(str(form, "id"), stock, teamActor(a), note); } catch (e) { fail(e); }
  await logAdmin(db, a, "stock.set", str(form, "id"), `${stock} – ${note}`);
  refresh();
}

/** Low-stock alert level for one product (empty = the shop default). Phase 8, module 5. */
export async function setAlertLevelForm(form: FormData) {
  const a = await assertPermission("inventory");
  const raw = str(form, "lowStockAt");
  const level = raw === "" ? null : int(raw, 0, 10_000);
  if (raw !== "" && level === null) throw new Error("Alert level must be a whole number from 0 to 10,000 (or empty for the default).");
  const r = await db.product.updateMany({ where: { id: str(form, "id"), deletedAt: null }, data: { lowStockAt: level, lowStockAlertedAt: null } });
  if (r.count === 0) throw new Error("Product not found.");
  await logAdmin(db, a, "stock.alert_level", str(form, "id"), level === null ? "default" : String(level));
  refresh();
}

// ---- Refunds ----
export async function refundOrderForm(form: FormData) {
  const a = await assertPermission("payments");
  const amount = int(form.get("amount"), 1, 10_000_000);
  if (amount === null) throw new Error("Enter the refund amount in whole rupees.");
  const dest = form.get("destination") === "SOURCE" ? "SOURCE" : "WALLET";
  const reason = text(form.get("reason"), 2, 200) ?? "Refund by Nadendla Farms";
  const r = await adminRefund(str(form, "id"), amount, reason, dest, teamActor(a));
  await logAdmin(db, a, "refund.create", str(form, "id"), `₹${amount} to ${dest.toLowerCase()} – ${r.status} – ${reason}`);
  refresh();
  if (r.status === "FAILED") throw new Error(`Razorpay did not accept the refund: ${r.error ?? "unknown reason"}. Nothing was refunded – retry from the Payments tab or refund to the wallet.`);
}
export async function retryRefundForm(form: FormData) {
  const me = await assertPermission("payments");
  const r = await retryRefund(str(form, "id"));
  await logAdmin(db, me, "refund.retry", str(form, "id"), r?.status ?? "");
  refresh();
  if (r?.status === "FAILED") throw new Error(r.failureReason ?? "Razorpay did not accept the refund.");
}
export async function refundToWalletForm(form: FormData) {
  const a = await assertPermission("payments");
  await failedRefundToWallet(str(form, "id"), teamActor(a));
  await logAdmin(db, a, "refund.to_wallet", str(form, "id"));
  refresh();
}

// ---- Notifications ----
export async function sendPendingMessages(_prev: FormState): Promise<FormState> {
  try {
    await assertPermission("payments");
    const r = await deliverPending(100);
    refresh();
    return { ok: r.checked === 0 ? "Nothing waiting to be sent." : `${r.sent} sent, ${r.failed} could not be sent (of ${r.checked}).` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not send." };
  }
}

// ---- Password reset link for a person (after checking who they are) ----
export async function makeResetLink(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("accounts");
    const target = await db.user.findUnique({ where: { id: str(form, "id") }, select: { role: true } });
    if (target?.role === "ADMIN") throw new Error("Admin passwords are changed from the admin's own account, not with a link.");
    if (target?.role === "STAFF") throw new Error("Team members get reset links from the Staff tab.");
    const r = await adminResetLink(str(form, "id"));
    await logAdmin(db, me, "account.reset_link", str(form, "id"), r.name);
    return { ok: `Reset link for ${r.name} (works once, for ${r.expiresInMinutes} minutes): ${r.url}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not make a link." };
  }
}

// ---- Delivery PIN codes ----
export async function saveServiceAreaForm(form: FormData) {
  const me = await assertPermission("delivery");
  const c = checkServiceAreaInput({
    pin: str(form, "pin"), area: str(form, "area"), city: str(form, "city"), state: str(form, "state"),
    deliveryFee: str(form, "deliveryFee"), freeDeliveryAbove: str(form, "freeDeliveryAbove"), minOrderValue: str(form, "minOrderValue"),
    estimate: str(form, "estimate"), active: on(form, "active"), codAvailable: on(form, "codAvailable"),
  });
  if (!c.ok) throw new Error(c.error);
  await db.serviceArea.upsert({ where: { pin: c.value.pin }, create: c.value, update: c.value });
  await logAdmin(db, me, "delivery_area.save", c.value.pin, c.value.active ? "on" : "off");
  refresh();
}
export async function deleteServiceAreaForm(form: FormData) {
  const me = await assertPermission("delivery");
  await db.serviceArea.deleteMany({ where: { pin: str(form, "pin") } });
  await logAdmin(db, me, "delivery_area.remove", str(form, "pin"));
  refresh();
}

// ---- Delivery slots ----
export async function saveSlotForm(form: FormData) {
  const me = await assertPermission("delivery");
  const days = form.getAll("days").map(String).join(",");
  const c = checkSlotSettings({
    label: str(form, "label"), startTime: str(form, "startTime"), endTime: str(form, "endTime"), daysOfWeek: days || undefined,
    cutoffMinutes: str(form, "cutoffMinutes"), capacity: str(form, "capacity"), fee: str(form, "fee"), sortOrder: str(form, "sortOrder"), active: on(form, "active"),
  });
  if (!c.ok) throw new Error(c.error);
  const id = str(form, "id");
  if (id) await db.deliverySlot.update({ where: { id }, data: c.value });
  else await db.deliverySlot.create({ data: c.value });
  await logAdmin(db, me, id ? "slot.update" : "slot.create", id, c.value.label);
  refresh();
}
export async function deleteSlotForm(form: FormData) {
  const me = await assertPermission("delivery");
  const id = str(form, "id");
  // Slots that orders already use are switched off instead of deleted, so old orders keep their slot.
  if (await db.order.count({ where: { slotId: id } })) await db.deliverySlot.update({ where: { id }, data: { active: false } });
  else await db.deliverySlot.deleteMany({ where: { id } });
  await logAdmin(db, me, "slot.remove", id);
  refresh();
}

// ---- Coupons ----
export async function saveCouponForm(form: FormData) {
  const me = await assertPermission("coupons");
  const date = (k: string) => { const v = str(form, k); return v ? `${v}T${k === "expiresAt" ? "23:59:59" : "00:00:00"}+05:30` : null; };
  const c = checkCouponSettings({
    code: str(form, "code"), description: str(form, "description"), discountType: str(form, "discountType"), value: str(form, "value"),
    maxDiscount: orNull(str(form, "maxDiscount")), minOrderValue: str(form, "minOrderValue") || 0, usageLimit: orNull(str(form, "usageLimit")),
    perCustomerLimit: orNull(str(form, "perCustomerLimit")), startsAt: date("startsAt"), expiresAt: date("expiresAt"), active: on(form, "active"),
    firstOrderOnly: on(form, "firstOrderOnly"), autoApply: on(form, "autoApply"), categoryId: str(form, "categoryId"),
  });
  if (!c.ok) throw new Error(c.error);
  if (c.value.categoryId && !(await db.category.findUnique({ where: { id: c.value.categoryId }, select: { id: true } }))) throw new Error("Choose a category from the list.");
  const id = str(form, "id");
  try {
    if (id) await db.coupon.update({ where: { id }, data: c.value });
    else await db.coupon.create({ data: c.value });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new Error("A coupon with this code already exists.");
    throw e;
  }
  await logAdmin(db, me, id ? "coupon.update" : "coupon.create", c.value.code, `${c.value.discountType} ${c.value.value} ${c.value.active ? "on" : "off"}`);
  refresh();
}
