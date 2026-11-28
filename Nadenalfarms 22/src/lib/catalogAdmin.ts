import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { db } from "./db";
import { recordInitialStock, setStock, type StockActor } from "./inventory";
import { slugify, EXCLUDED_CATEGORY_IDS, type BatchInput, type CategoryInput, type ProductInput } from "./productRules";

// CATALOGUE MANAGEMENT – the one place that adds, edits and deletes products, categories, photos and
// harvest batches. Used by the admin APIs (src/app/api/admin/**) and the farmer panel, so both follow
// exactly the same rules. Inputs must already be checked with checkProductInput / checkCategoryInput /
// checkBatchInput (src/lib/productRules.ts); this file checks everything that needs the database.

export class CatalogError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const refresh = () => revalidatePath("/", "layout");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A link name nobody else uses: "fresh-tomatoes-500-g", then "-2", "-3"… */
export async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base);
  const taken = new Set(
    (await db.product.findMany({ where: { slug: { startsWith: root }, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { slug: true } })).map((p) => p.slug),
  );
  if (!taken.has(root)) return root;
  for (let i = 2; i < 1000; i++) if (!taken.has(`${root}-${i}`)) return `${root}-${i}`;
  return `${root}-${randomBytes(3).toString("hex")}`;
}

/** A new QR code for a batch, e.g. "NF-7K2M9Q4H" (letters that can't be confused: no 0/O, 1/I). */
export async function newQrCode(): Promise<string> {
  const abc = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  for (let tries = 0; tries < 10; tries++) {
    const code = `NF-${Array.from(randomBytes(8), (b) => abc[b % abc.length]).join("")}`;
    if (!(await db.productBatch.findUnique({ where: { qrCode: code }, select: { id: true } }))) return code;
  }
  throw new CatalogError("Could not create a QR code. Please try again.", 500);
}

async function checkCategory(id: string, mustBeActive: boolean) {
  const c = await db.category.findUnique({ where: { id }, select: { id: true, status: true, emoji: true } });
  if (!c) throw new CatalogError("Unknown category.");
  if (EXCLUDED_CATEGORY_IDS.includes(c.id)) throw new CatalogError("Nadendla Farms does not sell dairy products."); // product policy
  if (mustBeActive && c.status !== "ACTIVE") throw new CatalogError("That category is not open for products yet.");
  return c;
}

async function checkSubcategory(subcategoryId: string | null | undefined, categoryId: string) {
  if (!subcategoryId) return;
  const s = await db.subcategory.findUnique({ where: { id: subcategoryId }, select: { categoryId: true } });
  if (!s || s.categoryId !== categoryId) throw new CatalogError("That subcategory does not belong to the chosen category.");
}

/** A pack size must point to a main product of the same farmer that is not itself a pack size. */
async function checkParent(parentId: string | null | undefined, farmerId: string, selfId?: string) {
  if (!parentId) return;
  if (parentId === selfId) throw new CatalogError("A product cannot be a pack size of itself.");
  const p = await db.product.findUnique({ where: { id: parentId }, select: { farmerId: true, parentId: true, deletedAt: true } });
  if (!p || p.deletedAt) throw new CatalogError("Main product not found.");
  if (p.farmerId !== farmerId) throw new CatalogError("Pack sizes must belong to the same farmer as the main product.");
  if (p.parentId) throw new CatalogError("Choose the main product, not another pack size.");
  if (selfId && (await db.product.count({ where: { parentId: selfId, deletedAt: null } })) > 0) {
    throw new CatalogError("This product already has its own pack sizes, so it can't become a pack size.");
  }
}

async function checkSku(sku: string | null | undefined, selfId?: string) {
  if (!sku) return;
  const other = await db.product.findUnique({ where: { sku }, select: { id: true } });
  if (other && other.id !== selfId) throw new CatalogError("Another product already uses this SKU.");
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

/** Adds a product. `input` must contain farmerId (the farmer panel fills in the farmer's own id). */
export async function createProduct(input: Partial<ProductInput>, actor: StockActor, opts: { isSample?: boolean } = {}) {
  const { name, category, unit, price, farmerId } = input;
  if (!name || !category || !unit || price === undefined || !farmerId) throw new CatalogError("Name, category, unit, price and farmer are required.");
  const farmer = await db.user.findUnique({ where: { id: farmerId }, select: { role: true } });
  if (!farmer || farmer.role !== "FARMER") throw new CatalogError("Unknown farmer.");
  const cat = await checkCategory(category, true);
  await checkSubcategory(input.subcategoryId, category);
  await checkParent(input.parentId, farmerId);
  await checkSku(input.sku);
  if ((await db.product.count({ where: { farmerId, deletedAt: null } })) >= 300) throw new CatalogError("This farmer already has 300 products. Switch some off first.");

  const slug = await uniqueSlug(`${name} ${unit}`);
  const stock = input.stock ?? 0;
  const product = await db.$transaction(async (tx) => {
    const p = await tx.product.create({
      data: {
        slug, name, category, unit, price, farmerId, stock,
        mrp: input.mrp ?? price,
        description: input.description ?? "",
        subcategoryId: input.subcategoryId ?? null,
        sku: input.sku ?? null,
        unitType: input.unitType ?? "",
        weightGrams: input.weightGrams ?? null,
        availability: input.availability ?? "AVAILABLE",
        specs: JSON.stringify(input.specs ?? []),
        organic: input.organic ?? false,
        isActive: input.isActive ?? true,
        imageUrl: input.imageUrl ?? null,
        emoji: input.emoji ?? cat.emoji,
        parentId: input.parentId ?? null,
        harvestedAt: input.harvestedAt ?? new Date(),
        isSample: opts.isSample ?? false,
        preorderEnabled: input.preorderEnabled ?? false,
        preorderAvailableFrom: input.preorderAvailableFrom ?? null,
        preorderLimit: input.preorderLimit ?? null,
        preorderNote: input.preorderNote ?? "",
        tags: input.tags?.length ? { create: input.tags.map((tag) => ({ tag })) } : undefined,
      },
    });
    await recordInitialStock(tx, p.id, stock, actor);
    return p;
  });
  refresh();
  return product;
}

/**
 * Edits a product. Only the fields in `input` change. A stock change is recorded in the stock history.
 * `owner` limits the edit to one farmer's products (farmer panel).
 */
export async function updateProduct(id: string, input: Partial<ProductInput>, actor: StockActor, owner?: { farmerId: string }) {
  const before = await db.product.findFirst({ where: { id, deletedAt: null, ...(owner ?? {}) } });
  if (!before) throw new CatalogError("Product not found.", 404);
  const category = input.category ?? before.category;
  const farmerId = input.farmerId ?? before.farmerId;
  if (input.category && input.category !== before.category) await checkCategory(input.category, true);
  if (input.subcategoryId !== undefined || input.category) await checkSubcategory(input.subcategoryId === undefined ? before.subcategoryId : input.subcategoryId, category);
  if (input.parentId !== undefined || input.farmerId) await checkParent(input.parentId === undefined ? before.parentId : input.parentId, farmerId, id);
  if (input.sku !== undefined) await checkSku(input.sku, id);
  if (input.farmerId && input.farmerId !== before.farmerId) {
    const f = await db.user.findUnique({ where: { id: input.farmerId }, select: { role: true } });
    if (!f || f.role !== "FARMER") throw new CatalogError("Unknown farmer.");
  }
  const price = input.price ?? before.price;
  const mrp = input.mrp ?? (input.price !== undefined && before.mrp < input.price ? input.price : before.mrp);
  if (mrp < price) throw new CatalogError("Original price (MRP) cannot be lower than the selling price.");

  const { stock, tags, specs, harvestedAt, farmerId: inputFarmerId, ...rest } = input;
  await db.$transaction(async (tx) => {
    const data: Prisma.ProductUncheckedUpdateInput = {
      ...rest,
      mrp,
      ...(inputFarmerId !== undefined && inputFarmerId !== null ? { farmerId: inputFarmerId } : {}),
      ...(harvestedAt !== undefined && harvestedAt !== null ? { harvestedAt } : {}),
      ...(specs !== undefined ? { specs: JSON.stringify(specs) } : {}),
      ...(tags !== undefined ? { tags: { deleteMany: {}, create: tags.map((tag) => ({ tag })) } } : {}),
    };
    await tx.product.update({
      where: { id },
      data,
    });
    if (stock !== undefined && stock !== before.stock) await setStock(tx, id, stock, actor, "Edited product");
  });
  refresh();
  return db.product.findUnique({ where: { id } });
}

/** "Deletes" a product: hidden everywhere and removed from carts, but kept so old orders still show it. */
export async function deleteProduct(id: string) {
  const r = await db.product.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), isActive: false } });
  if (r.count === 0) throw new CatalogError("Product not found.", 404);
  await db.cartItem.deleteMany({ where: { productId: id } });
  refresh();
}

/** Sets an exact stock number (admin API / farmer panel). */
export async function updateStockCount(id: string, stock: number, actor: StockActor, note?: string, owner?: { farmerId: string }) {
  const ok = await setStock(db, id, stock, actor, note, { deletedAt: null, ...(owner ?? {}) });
  if (!ok) throw new CatalogError("Product not found.", 404);
  refresh();
}

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export async function addProductImage(productId: string, url: string, alt = "") {
  const p = await db.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true, imageUrl: true, _count: { select: { images: true } } } });
  if (!p) throw new CatalogError("Product not found.", 404);
  if (p._count.images >= 12) throw new CatalogError("At most 12 extra photos per product.");
  const img = await db.productImage.create({ data: { productId, url, alt: alt.slice(0, 120), sortOrder: p._count.images } });
  if (!p.imageUrl) await db.product.update({ where: { id: productId }, data: { imageUrl: url } }); // first photo becomes the main one
  refresh();
  return img;
}

/** Removes an extra photo. Returns its URL so an uploaded file can be deleted too. */
export async function removeProductImage(productId: string, imageId: string): Promise<string> {
  const img = await db.productImage.findFirst({ where: { id: imageId, productId } });
  if (!img) throw new CatalogError("Photo not found.", 404);
  await db.productImage.delete({ where: { id: img.id } });
  refresh();
  return img.url;
}

// ---------------------------------------------------------------------------
// Categories & subcategories
// ---------------------------------------------------------------------------

export async function createCategory(input: Partial<CategoryInput>) {
  if (!input.id || !input.name) throw new CatalogError("Category id and name are required.");
  if (await db.category.findUnique({ where: { id: input.id } })) throw new CatalogError("A category with this id already exists.");
  const last = await db.category.aggregate({ _max: { sortOrder: true } });
  const c = await db.category.create({
    data: {
      id: input.id, name: input.name, description: input.description ?? "", emoji: input.emoji ?? "🌱",
      status: input.status ?? "HIDDEN", perishable: input.perishable ?? false,
      sortOrder: input.sortOrder ?? (last._max.sortOrder ?? 0) + 10, imageUrl: input.imageUrl ?? null,
    },
  });
  refresh();
  return c;
}

/** Edits a category – e.g. { "status": "ACTIVE" } switches a Coming Soon category on. */
export async function updateCategory(id: string, input: Partial<CategoryInput>) {
  const { id: _ignored, ...data } = input;
  const r = await db.category.updateMany({ where: { id }, data });
  if (r.count === 0) throw new CatalogError("Category not found.", 404);
  refresh();
  return db.category.findUnique({ where: { id } });
}

export async function createSubcategory(categoryId: string, name: string, sortOrder = 0) {
  await checkCategory(categoryId, false);
  const slug = slugify(name);
  if (await db.subcategory.findUnique({ where: { categoryId_slug: { categoryId, slug } } })) throw new CatalogError("This subcategory already exists in the category.");
  const s = await db.subcategory.create({ data: { categoryId, name, slug, sortOrder } });
  refresh();
  return s;
}

export async function updateSubcategory(id: string, data: { name?: string; sortOrder?: number }) {
  const s = await db.subcategory.findUnique({ where: { id } });
  if (!s) throw new CatalogError("Subcategory not found.", 404);
  const slug = data.name ? slugify(data.name) : s.slug;
  if (slug !== s.slug && (await db.subcategory.findUnique({ where: { categoryId_slug: { categoryId: s.categoryId, slug } } }))) {
    throw new CatalogError("Another subcategory in this category has the same name.");
  }
  const out = await db.subcategory.update({ where: { id }, data: { ...data, slug } });
  refresh();
  return out;
}

/** Deleting a subcategory keeps its products (they simply have no subcategory any more). */
export async function deleteSubcategory(id: string) {
  const r = await db.subcategory.deleteMany({ where: { id } });
  if (r.count === 0) throw new CatalogError("Subcategory not found.", 404);
  refresh();
}

// ---------------------------------------------------------------------------
// Harvest batches (QR traceability)
// ---------------------------------------------------------------------------

export async function createBatch(input: Partial<BatchInput>, createdById: string) {
  if (!input.productId || !input.harvestDate || !input.farmLocation) throw new CatalogError("Product, harvest date and farm location are required.");
  const p = await db.product.findFirst({ where: { id: input.productId, deletedAt: null }, select: { id: true } });
  if (!p) throw new CatalogError("Product not found.", 404);
  const qrCode = input.qrCode ?? (await newQrCode());
  if (await db.productBatch.findUnique({ where: { qrCode } })) throw new CatalogError("This QR code is already used by another batch.");
  const b = await db.productBatch.create({
    data: {
      qrCode, productId: p.id, harvestDate: input.harvestDate, harvestTime: input.harvestTime ?? null,
      farmLocation: input.farmLocation, originDetails: input.originDetails ?? "", quantity: input.quantity ?? null, createdById,
    },
  });
  refresh();
  return b;
}

export async function updateBatch(id: string, input: Partial<BatchInput>) {
  const { productId: _ignored, qrCode, ...rest } = input;
  if (qrCode) {
    const other = await db.productBatch.findUnique({ where: { qrCode }, select: { id: true } });
    if (other && other.id !== id) throw new CatalogError("This QR code is already used by another batch.");
  }
  const data: Prisma.ProductBatchUncheckedUpdateManyInput = {
    ...rest,
    ...(qrCode !== undefined && qrCode !== null ? { qrCode } : {}),
  };
  const r = await db.productBatch.updateMany({ where: { id }, data });
  if (r.count === 0) throw new CatalogError("Batch not found.", 404);
  refresh();
  return db.productBatch.findUnique({ where: { id } });
}

export async function deleteBatch(id: string) {
  const r = await db.productBatch.deleteMany({ where: { id } });
  if (r.count === 0) throw new CatalogError("Batch not found.", 404);
  refresh();
}

// ---------------------------------------------------------------------------
// Performance (real order data only; cancelled orders are not counted)
// ---------------------------------------------------------------------------

export async function productPerformance(productId: string, days = 30) {
  const since = new Date(Date.now() - Math.min(Math.max(days, 1), 365) * 86_400_000);
  const counted = { productId, order: { status: { not: "CANCELLED" } } };
  const [all, recent, cancelled, inCarts, wishlistNote] = await Promise.all([
    db.orderItem.findMany({ where: counted, select: { qty: true, price: true, order: { select: { createdAt: true } } } }),
    db.orderItem.findMany({ where: { ...counted, order: { status: { not: "CANCELLED" }, createdAt: { gte: since } } }, select: { qty: true, price: true } }),
    db.orderItem.count({ where: { productId, order: { status: "CANCELLED" } } }),
    db.cartItem.count({ where: { productId } }),
    Promise.resolve("Wishlists are saved in each customer's browser, so they are not counted here yet."),
  ]);
  const sum = (rows: { qty: number; price: number }[]) => ({ units: rows.reduce((s, r) => s + r.qty, 0), revenue: rows.reduce((s, r) => s + r.qty * r.price, 0), orderLines: rows.length });
  let last: Date | null = null;
  for (const r of all) if (!last || r.order.createdAt > last) last = r.order.createdAt;
  return { allTime: sum(all), lastDays: { days, ...sum(recent) }, cancelledOrderLines: cancelled, inSavedCarts: inCarts, lastSoldAt: last?.toISOString() ?? null, note: wishlistNote };
}
