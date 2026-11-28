"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertRole, getUser } from "@/lib/auth";
import { can, logAdmin } from "@/lib/staff";
import { removeImage, saveImage } from "@/lib/uploads";
import { FARMER_NEXT, type OrderStatus } from "@/lib/rules";
import { checkProductInput } from "@/lib/productRules";
import { createProduct, updateProduct as updateCatalogProduct, updateStockCount } from "@/lib/catalogAdmin";
import { cancelOrderInternal, moveOrder } from "@/lib/orders";
import { int } from "@/lib/validate";
import type { FormState } from "./auth";

// FARMER PANEL ACTIONS (admins can use the product ones too).
// A farmer can only ever touch their OWN products and orders –
// that's why every query includes farmerId: user.id.

const refresh = () => revalidatePath("/", "layout");

/** Farmers: their own products. The admin team (owner, or staff with the Products permission): any product. */
async function ownerFilter(productId: string) {
  const me = await getUser();
  if (me && (me.role === "ADMIN" || me.role === "STAFF")) {
    if (!can(me, "products")) throw new Error("You are not allowed to do this.");
    return { user: { ...me, role: "ADMIN" as const }, team: me, where: { id: productId } };
  }
  const user = await assertRole(["FARMER"]);
  return { user, team: null, where: { id: productId, farmerId: user.id } };
}

/** The farmer form → the same checks the admin API uses (src/lib/productRules.ts). */
function readProductForm(form: FormData) {
  const field = (k: string) => { const v = form.get(k); return typeof v === "string" ? v : undefined; };
  const checked = checkProductInput({
    name: field("name"),
    category: field("category"),
    unit: field("unit"),
    price: field("price"),
    mrp: field("mrp") ?? "",
    stock: field("stock"),
    description: field("description") ?? "",
    availability: field("availability") ?? "AVAILABLE",
    organic: form.get("organic") === "on",
    // Pre-order settings – only when the edit form has the pre-order part (the "add product" form doesn't)
    ...(form.get("preorderForm") === "1" ? {
      preorderEnabled: form.get("preorderEnabled") === "on",
      preorderAvailableFrom: field("preorderAvailableFrom") ?? "",
      preorderLimit: field("preorderLimit") ?? "",
      preorderNote: field("preorderNote") ?? "",
    } : {}),
  }, true);
  if (!checked.ok) throw new Error(checked.error);
  return checked.value;
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Add a new product (farmer only). */
export async function addProduct(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertRole(["FARMER"]);
    const data = readProductForm(form);
    const imageUrl = await saveImage(form.get("photo"));
    await createProduct({ ...data, imageUrl, farmerId: user.id }, { id: user.id, role: user.role });
    return { ok: `${data.name} added.` };
  } catch (e) {
    return { error: message(e, "Could not add product.") };
  }
}

/** Edit a product: name, price, stock, photo… (stock changes go into the stock history). */
export async function updateProduct(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const { user, team, where } = await ownerFilter(String(form.get("id") ?? ""));
    const data = readProductForm(form);
    const before = await db.product.findFirst({ where: { ...where, deletedAt: null } });
    if (!before) return { error: "Product not found." };
    const imageUrl = await saveImage(form.get("photo"));
    await updateCatalogProduct(before.id, {
      ...data,
      ...(imageUrl ? { imageUrl } : {}),
      ...(form.get("harvestedToday") === "on" ? { harvestedAt: new Date() } : {}),
    }, { id: user.id, role: user.role }, user.role === "ADMIN" ? undefined : { farmerId: user.id });
    if (imageUrl && before.imageUrl !== imageUrl) await removeImage(before.imageUrl);
    if (team) await logAdmin(db, team, "product.update", before.id, before.name);
    return { ok: "Saved ✔" };
  } catch (e) {
    return { error: message(e, "Could not save.") };
  }
}

/** Quick stock update from the product list (recorded in the stock history). */
export async function updateStock(form: FormData) {
  const { user, team } = await ownerFilter(String(form.get("id") ?? ""));
  const stock = int(form.get("stock"), 0, 100000);
  if (stock === null) throw new Error("Enter a valid stock number (0 – 1,00,000).");
  await updateStockCount(String(form.get("id") ?? ""), stock, { id: user.id, role: user.role }, "Stock update", user.role === "ADMIN" ? undefined : { farmerId: user.id });
  if (team) await logAdmin(db, team, "stock.set", String(form.get("id") ?? ""), String(stock));
}

/** ON / OFF switch. OFF hides the product from customers without deleting it. */
export async function toggleProduct(form: FormData) {
  const { where, team } = await ownerFilter(String(form.get("id") ?? ""));
  const p = await db.product.findFirst({ where: { ...where, deletedAt: null } });
  if (!p) throw new Error("Product not found.");
  await db.product.update({ where: { id: p.id }, data: { isActive: !p.isActive } });
  if (team) await logAdmin(db, team, p.isActive ? "product.off" : "product.on", p.id, p.name);
  refresh();
}

/** Move an order to its next step: Accept → Start harvesting → Packed → Ready for dispatch. */
export async function advanceOrder(form: FormData) {
  const user = await assertRole(["FARMER"]);
  const id = String(form.get("id") ?? "");
  const from = String(form.get("from") ?? "") as OrderStatus;
  const step = FARMER_NEXT[from];
  if (!step) throw new Error("This order cannot be moved forward by the farmer.");
  // Only moves if the order is STILL in the step we expect (it may have been cancelled a second ago).
  await moveOrder(id, step.next, { id: user.id, role: "FARMER" }, { scope: { farmerId: user.id, status: from } });
  refresh();
}

/** Farmer can reject an order before harvesting starts. Customer gets a full refund. */
export async function rejectOrder(form: FormData) {
  const user = await assertRole(["FARMER"]);
  await cancelOrderInternal(String(form.get("id") ?? ""), { farmerId: user.id }, "Rejected by farmer (not available)", { actor: { id: user.id, role: "FARMER" } });
  refresh();
}
