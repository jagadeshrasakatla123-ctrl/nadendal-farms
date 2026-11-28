import "server-only";
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { salesRanks } from "./sales";
import { DEFAULT_CATEGORIES } from "./rules";
import { parseSpecs, type Spec, EXCLUDED_CATEGORY_IDS } from "./productRules";
import type { CategoryInfo, Farmer, Product } from "./types";

// THE CATALOGUE – what customers are allowed to see:
//  - products switched ON, not deleted, in an ACTIVE category, from approved and not-blocked farmers;
//  - categories that are ACTIVE or COMING_SOON (HIDDEN ones are not shown).
// Used by the website pages and by the /api/products endpoints.

const DAY = 24 * 60 * 60 * 1000;

export const VISIBLE_PRODUCT: Prisma.ProductWhereInput = {
  isActive: true,
  deletedAt: null,
  category: { notIn: EXCLUDED_CATEGORY_IDS }, // product policy: no dairy
  categoryRef: { status: "ACTIVE" },
  farmer: { approved: true, blocked: false },
};
/** Visible AND allowed to be bought right now (stock is checked separately, per quantity). */
export const BUYABLE_PRODUCT: Prisma.ProductWhereInput = { AND: [VISIBLE_PRODUCT, { availability: "AVAILABLE" }] };
export const VISIBLE_FARMER: Prisma.UserWhereInput = { role: "FARMER", approved: true, blocked: false };

/** What every product query includes so it can be turned into a `Product`. */
export const PRODUCT_INCLUDE = {
  images: { select: { url: true }, orderBy: { sortOrder: "asc" } },
  tags: { select: { tag: true } },
  categoryRef: { select: { perishable: true } },
} satisfies Prisma.ProductInclude;

type ProductRow = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;
type FarmerRow = { id: string; name: string; farmName: string | null; location: string | null; speciality: string | null; verified: boolean; yearsFarming: number | null; photoUrl: string | null };

const summaryOf = (d: string) => (d.length > 160 ? `${d.slice(0, 157).trimEnd()}…` : d);

export function toProduct(p: ProductRow): Product {
  const extra = p.images.map((i) => i.url).filter((u) => u !== p.imageUrl);
  return {
    id: p.id,
    slug: p.slug,
    sku: p.sku,
    name: p.name,
    summary: summaryOf(p.description),
    category: p.category,
    subcategoryId: p.subcategoryId,
    price: p.price,
    mrp: p.mrp,
    unit: p.unit,
    unitType: p.unitType,
    weightGrams: p.weightGrams,
    stock: p.stock,
    availability: (["AVAILABLE", "COMING_SOON", "UNAVAILABLE"].includes(p.availability) ? p.availability : "UNAVAILABLE") as Product["availability"],
    farmerId: p.farmerId,
    imageUrl: p.imageUrl,
    images: [...(p.imageUrl ? [p.imageUrl] : []), ...extra],
    emoji: p.emoji,
    organic: p.organic,
    tags: p.tags.map((t) => t.tag),
    harvestedDaysAgo: Math.max(0, Math.floor((Date.now() - p.harvestedAt.getTime()) / DAY)),
    perishable: p.categoryRef.perishable,
    isSample: p.isSample,
    parentId: p.parentId,
    createdAt: p.createdAt.getTime(),
    preorder: p.preorderEnabled ? { availableFrom: p.preorderAvailableFrom?.getTime() ?? null, note: p.preorderNote, limit: p.preorderLimit } : null,
  };
}

export function toFarmer(f: FarmerRow): Farmer {
  return {
    id: f.id,
    name: f.name,
    farm: f.farmName ?? `${f.name}'s Farm`,
    location: f.location ?? "",
    speciality: f.speciality ?? "",
    verified: f.verified,
    yearsFarming: f.yearsFarming ?? 0,
    photoUrl: f.photoUrl,
  };
}

/**
 * Makes sure the client's categories exist. Runs only when the Category table is EMPTY
 * (first start, or a database created without `npm run db:setup`), so admin changes are never overwritten.
 */
export async function ensureDefaultCategories() {
  if ((await db.category.count()) > 0) return;
  for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
    await db.category.upsert({
      where: { id: c.id },
      update: {},
      create: { id: c.id, name: c.name, emoji: c.emoji, status: c.status, perishable: c.perishable, description: c.description, sortOrder: (i + 1) * 10 },
    });
  }
}

/** Categories customers can see (ACTIVE + COMING_SOON), in the admin's order, with their subcategories. */
export async function getCategories(): Promise<CategoryInfo[]> {
  await ensureDefaultCategories();
  const rows = await db.category.findMany({
    where: { status: { in: ["ACTIVE", "COMING_SOON"] }, id: { notIn: EXCLUDED_CATEGORY_IDS } }, // product policy: no dairy
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { subcategories: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, slug: true } } },
  });
  return rows.map((c) => ({
    id: c.id, name: c.name, description: c.description, emoji: c.emoji, imageUrl: c.imageUrl,
    status: c.status === "COMING_SOON" ? "COMING_SOON" : "ACTIVE",
    perishable: c.perishable,
    subcategories: c.status === "ACTIVE" ? c.subcategories : [],
  }));
}

/**
 * Everything the shop pages need, read once per page view (cache() shares it between the layout,
 * the footer and the page within the same request).
 */
export const getCatalog = cache(async (): Promise<{ products: Product[]; farmers: Farmer[]; categories: CategoryInfo[] }> => {
  const categories = await getCategories();
  const [rows, farmerRows] = await Promise.all([
    db.product.findMany({ where: VISIBLE_PRODUCT, include: PRODUCT_INCLUDE, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    db.user.findMany({ where: VISIBLE_FARMER, orderBy: { createdAt: "asc" } }),
  ]);
  const ranks = await salesRanks().catch(() => new Map<string, number>()); // best-seller order (module 1); never blocks the shop
  return { products: rows.map((r) => ({ ...toProduct(r), salesRank: ranks.get(r.id) ?? null })), farmers: farmerRows.map(toFarmer), categories };
});

// ---------------------------------------------------------------------------
// PRODUCT PAGE – the full record, loaded only when one product is opened.
// ---------------------------------------------------------------------------

export interface PackOption { id: string; slug: string; unit: string; price: number; mrp: number; stock: number; availability: Product["availability"]; current: boolean }
export interface BatchInfo { qrCode: string; harvestDate: string; harvestTime: string | null; farmLocation: string; originDetails: string; quantity: number | null }
export interface ProductDetailData {
  product: Product;
  description: string;
  specs: Spec[];
  categoryName: string;
  subcategoryName: string | null;
  packOptions: PackOption[];
  /** Shown ONLY when the admin has verified the farmer. */
  origin: { farmName: string; farmerName: string; location: string } | null;
  farmerVerified: boolean;
  batches: BatchInfo[];
}

/** Finds a product by its link name (slug) or id. Null when it is not on show. */
export async function getProductDetail(slugOrId: string): Promise<ProductDetailData | null> {
  const key = slugOrId.trim();
  if (!/^[a-z0-9-]{1,100}$/i.test(key)) return null;
  const p = await db.product.findFirst({
    where: { AND: [VISIBLE_PRODUCT, { OR: [{ slug: key.toLowerCase() }, { id: key }] }] },
    include: {
      ...PRODUCT_INCLUDE,
      categoryRef: { select: { perishable: true, name: true } },
      subcategory: { select: { name: true } },
      farmer: { select: { name: true, farmName: true, location: true, verified: true } },
      batches: { orderBy: [{ harvestDate: "desc" }, { createdAt: "desc" }], take: 5 },
    },
  });
  if (!p) return null;

  const family = p.parentId ?? p.id;
  const sizes = await db.product.findMany({
    where: { AND: [VISIBLE_PRODUCT, { OR: [{ id: family }, { parentId: family }] }] },
    select: { id: true, slug: true, unit: true, price: true, mrp: true, stock: true, availability: true, weightGrams: true },
    orderBy: [{ price: "asc" }],
  });

  return {
    product: toProduct(p),
    description: p.description,
    specs: parseSpecs(p.specs),
    categoryName: p.categoryRef.name,
    subcategoryName: p.subcategory?.name ?? null,
    packOptions: sizes.length > 1
      ? sizes.map((s) => ({ id: s.id, slug: s.slug, unit: s.unit, price: s.price, mrp: s.mrp, stock: s.stock, availability: s.availability as Product["availability"], current: s.id === p.id }))
      : [],
    origin: p.farmer.verified ? { farmName: p.farmer.farmName ?? p.farmer.name, farmerName: p.farmer.name, location: p.farmer.location ?? "" } : null,
    farmerVerified: p.farmer.verified,
    batches: p.batches.map(toBatchInfo),
  };
}

export function toBatchInfo(b: { qrCode: string; harvestDate: Date; harvestTime: string | null; farmLocation: string; originDetails: string; quantity: number | null }): BatchInfo {
  return { qrCode: b.qrCode, harvestDate: b.harvestDate.toISOString(), harvestTime: b.harvestTime, farmLocation: b.farmLocation, originDetails: b.originDetails, quantity: b.quantity };
}
