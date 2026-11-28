"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { endAllSessions, hashPassword } from "@/lib/auth";
import { assertPermission, cleanPermissions, logAdmin, teamActor } from "@/lib/staff";
import { checkProductInput } from "@/lib/productRules";
import { CatalogError, createProduct, deleteProduct } from "@/lib/catalogAdmin";
import { adminResetLink } from "@/lib/passwordReset";
import { cleanPhone, isMobile, text } from "@/lib/validate";
import type { FormState } from "./auth";
import { checkLoyaltyForm } from "@/lib/loyaltyRules";

// ADMIN DASHBOARD – PHASE 6 ACTIONS: products (add / archive / restore), staff, store settings.
// Every function checks the permission on the server and writes the activity log.

const refresh = () => revalidatePath("/", "layout");
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const msg = (e: unknown, fallback: string) => (e instanceof CatalogError || e instanceof Error ? e.message : fallback);

// ---- Products ----
/** Add a product for a farmer (real products only – the admin enters what the farmer sells). */
export async function adminAddProduct(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("products");
    const raw = {
      name: str(form, "name"), category: str(form, "category"), unit: str(form, "unit"), price: str(form, "price"),
      mrp: str(form, "mrp") || undefined, stock: str(form, "stock") || 0, description: str(form, "description"),
      farmerId: str(form, "farmerId"), organic: form.get("organic") === "on", availability: str(form, "availability") || "AVAILABLE",
    };
    const c = checkProductInput(raw);
    if (!c.ok) return { error: c.error };
    const p = await createProduct({ ...c.value, farmerId: raw.farmerId }, teamActor(me));
    await logAdmin(db, me, "product.create", p.id, `${p.name} ${p.unit} ₹${p.price}`);
    refresh();
    return { ok: `${p.name} (${p.unit}) added. It is on sale now if the category is on sale and the farmer is approved.` };
  } catch (e) {
    return { error: msg(e, "Could not add the product.") };
  }
}

/** Archive: hidden everywhere and removed from carts; kept for old orders. */
export async function archiveProduct(form: FormData) {
  const me = await assertPermission("products");
  const id = str(form, "id");
  const p = await db.product.findUnique({ where: { id }, select: { name: true } });
  await deleteProduct(id).catch((e) => { throw new Error(msg(e, "Could not archive.")); });
  await logAdmin(db, me, "product.archive", id, p?.name ?? "");
  refresh();
}

/** Restore an archived product (it comes back switched OFF, so it can be checked before going on sale). */
export async function restoreProduct(form: FormData) {
  const me = await assertPermission("products");
  const id = str(form, "id");
  const r = await db.product.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, isActive: false } });
  if (r.count === 0) throw new Error("Product not found in the archive.");
  await logAdmin(db, me, "product.restore", id);
  refresh();
}

// ---- Staff (owner only) ----
export async function createStaff(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("staff");
    const name = text(form.get("name"), 2, 60);
    if (!name) return { error: "Enter the team member's name (2–60 letters)." };
    if (!isMobile(form.get("phone"))) return { error: "Enter a valid 10-digit mobile number." };
    const phone = cleanPhone(form.get("phone"));
    const perms = cleanPermissions(form.getAll("permissions"));
    if (perms.length === 0) return { error: "Choose at least one section this person may use." };
    if (await db.user.findUnique({ where: { phone } })) return { error: "This phone number already has an account. Use a different number for the staff login." };
    // The person sets their own password with a one-time link – nobody (not even the owner) knows it.
    const u = await db.user.create({ data: { name, phone, role: "STAFF", permissions: perms.join(","), approved: true, passwordHash: hashPassword(randomBytes(24).toString("base64url")) } });
    const link = await adminResetLink(u.id);
    await logAdmin(db, me, "staff.create", u.id, `${name} – ${perms.join(", ")}`);
    refresh();
    return { ok: `${name} added. Send them this one-time link to set their password (works for ${link.expiresInMinutes} minutes): ${link.url}` };
  } catch (e) {
    return { error: msg(e, "Could not add the team member.") };
  }
}

export async function updateStaffPermissions(form: FormData) {
  const me = await assertPermission("staff");
  const id = str(form, "id");
  const perms = cleanPermissions(form.getAll("permissions"));
  const r = await db.user.updateMany({ where: { id, role: "STAFF" }, data: { permissions: perms.join(",") } });
  if (r.count === 0) throw new Error("Team member not found.");
  await logAdmin(db, me, "staff.permissions", id, perms.join(", ") || "none");
  refresh();
}

/** Turn a staff login off (logged out everywhere at once) or back on. */
export async function toggleStaffActive(form: FormData) {
  const me = await assertPermission("staff");
  const u = await db.user.findFirst({ where: { id: str(form, "id"), role: "STAFF" } });
  if (!u) throw new Error("Team member not found.");
  await db.user.update({ where: { id: u.id }, data: { blocked: !u.blocked } });
  if (!u.blocked) await endAllSessions(u.id);
  await logAdmin(db, me, u.blocked ? "staff.enable" : "staff.disable", u.id, u.name);
  refresh();
}

export async function staffResetLink(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("staff");
    const u = await db.user.findFirst({ where: { id: str(form, "id"), role: "STAFF" } });
    if (!u) return { error: "Team member not found." };
    const link = await adminResetLink(u.id);
    await logAdmin(db, me, "staff.reset_link", u.id, u.name);
    return { ok: `One-time password link for ${u.name} (${link.expiresInMinutes} minutes): ${link.url}` };
  } catch (e) {
    return { error: msg(e, "Could not make a link.") };
  }
}

// ---- Store settings (owner only) ----
export async function saveStoreSettings(form: FormData) {
  const me = await assertPermission("settings");
  const paused = form.get("paused") === "on";
  const message = (text(form.get("pausedMessage"), 0, 200) ?? "").trim();
  for (const [key, value] of [["orders.paused", paused ? "1" : ""], ["orders.pausedMessage", message]] as const) {
    await db.setting.upsert({ where: { key }, create: { key, value, updatedBy: me.id }, update: { value, updatedBy: me.id } });
  }
  await logAdmin(db, me, paused ? "settings.pause_orders" : "settings.resume_orders", "", message);
  refresh();
}

/** Owner: loyalty point rules (Phase 8). Points customers already have are not changed. */
export async function saveLoyaltyRules(form: FormData) {
  const me = await assertPermission("settings");
  const c = checkLoyaltyForm({ enabled: form.get("enabled"), earnPer100: form.get("earnPer100"), pointsPerRupee: form.get("pointsPerRupee"), expiryMonths: form.get("expiryMonths") });
  if (!c.ok) throw new Error(c.error);
  const v = c.value;
  for (const [key, value] of [["loyalty.enabled", v.enabled ? "on" : "off"], ["loyalty.earnPer100", String(v.earnPer100)], ["loyalty.pointsPerRupee", String(v.pointsPerRupee)], ["loyalty.expiryMonths", String(v.expiryMonths)]] as const) {
    await db.setting.upsert({ where: { key }, create: { key, value, updatedBy: me.id }, update: { value, updatedBy: me.id } });
  }
  await logAdmin(db, me, "settings.loyalty", "", `${v.enabled ? "on" : "off"} · ${v.earnPer100} per ₹100 · ${v.pointsPerRupee} pts = ₹1 · ${v.expiryMonths} months`);
  refresh();
}

