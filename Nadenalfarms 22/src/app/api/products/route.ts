import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ok, fail } from "@/lib/api";
import { getCatalog, PRODUCT_INCLUDE, toProduct, VISIBLE_PRODUCT } from "@/lib/catalog";
import { salesRanks } from "@/lib/sales";
import { correctQuery, searchVocabulary } from "@/lib/productRules";
import { LOW_STOCK_AT, UNIT_TYPES } from "@/lib/productRules";
import { int, text } from "@/lib/validate";
import { textMatch } from "@/lib/dbText";

// GET /api/products – products customers can see right now (database filters + pagination).
// Query (all optional, combine freely):
//   category=vegetables  subcategory=<id>  q=tomato (name, description, tags, category, subcategory)
//   organic=1|0  inStock=1  availability=AVAILABLE|COMING_SOON|UNAVAILABLE  minPrice=10  maxPrice=200
//   unit=kg|litre|piece|dozen|bunch|pack  sort=price_asc|price_desc|name_asc|name_desc|newest|discount|popular
//   farmer=<farmer id>  onOffer=1 (below MRP)
// When nothing matches the words typed, `didYouMean` suggests a corrected spelling from real product words.
//   page=1  limit=24 (max 100)
// Each pack size is its own product; `parentId` links it to its main product.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const category = sp.get("category");
  if (category && !(await db.category.findFirst({ where: { id: category, status: "ACTIVE" }, select: { id: true } }))) {
    return fail(400, "bad_category", "Unknown or not-yet-open category.");
  }
  const q = sp.get("q") ? text(sp.get("q"), 1, 60) : null;
  const page = int(sp.get("page") ?? "1", 1, 1000) ?? 1;
  const limit = int(sp.get("limit") ?? "24", 1, 100) ?? 24;
  const minPrice = sp.get("minPrice") ? int(sp.get("minPrice"), 0, 1_000_000) : null;
  const maxPrice = sp.get("maxPrice") ? int(sp.get("maxPrice"), 0, 1_000_000) : null;
  const availability = sp.get("availability");
  const unit = sp.get("unit");
  if (availability && !["AVAILABLE", "COMING_SOON", "UNAVAILABLE"].includes(availability)) return fail(400, "bad_availability", "Unknown availability.");
  if (unit && !(UNIT_TYPES as readonly string[]).includes(unit)) return fail(400, "bad_unit", "Unknown unit.");

  const words = q ? q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5) : [];
  const where: Prisma.ProductWhereInput = {
    AND: [
      VISIBLE_PRODUCT,
      category ? { category } : {},
      sp.get("subcategory") ? { subcategoryId: String(sp.get("subcategory")) } : {},
      sp.get("farmer") ? { farmerId: String(sp.get("farmer")).slice(0, 40) } : {},
      // every word must match somewhere
      ...words.map((w) => ({
        OR: [
          { name: textMatch(w) }, { description: textMatch(w) }, { tags: { some: { tag: textMatch(w) } } },
          { categoryRef: { name: textMatch(w) } }, { subcategory: { name: textMatch(w) } },
        ],
      })),
      sp.get("organic") === "1" ? { organic: true } : sp.get("organic") === "0" ? { organic: false } : {},
      sp.get("inStock") === "1" ? { stock: { gt: 0 }, availability: "AVAILABLE" } : {},
      availability ? { availability } : {},
      unit ? { unitType: unit } : {},
      minPrice !== null ? { price: { gte: minPrice } } : {},
      maxPrice !== null ? { price: { lte: maxPrice } } : {},
    ],
  };
  const sort = sp.get("sort");
  const onOffer = sp.get("onOffer") === "1";
  const skip = (page - 1) * limit;
  const ranks = await salesRanks().catch(() => new Map<string, number>());
  let total: number;
  let products: ReturnType<typeof toProduct>[];
  if (sort === "discount" || sort === "popular" || onOffer) {
    // Orders the database can't sort by directly (biggest discount, best selling, below MRP): rank ALL matches
    // by a few small fields, then load only the requested page – so page 2 continues page 1 correctly.
    let all = await db.product.findMany({ where, select: { id: true, price: true, mrp: true, name: true, createdAt: true } });
    if (onOffer) all = all.filter((p) => p.mrp > p.price);
    const pct = (p: { price: number; mrp: number }) => (p.mrp > p.price ? (p.mrp - p.price) / p.mrp : 0);
    all.sort(
      sort === "discount" ? (a, b) => pct(b) - pct(a) || a.price - b.price || a.id.localeCompare(b.id)
      : sort === "popular" ? (a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
      : sort === "price_asc" ? (a, b) => a.price - b.price || a.id.localeCompare(b.id)
      : sort === "price_desc" ? (a, b) => b.price - a.price || a.id.localeCompare(b.id)
      : sort === "name_asc" ? (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
      : sort === "name_desc" ? (a, b) => b.name.localeCompare(a.name) || a.id.localeCompare(b.id)
      : sort === "newest" ? (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id)
      : (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
    );
    total = all.length;
    const ids = all.slice(skip, skip + limit).map((p) => p.id);
    const rows = await db.product.findMany({ where: { id: { in: ids } }, include: PRODUCT_INCLUDE });
    const byId = new Map(rows.map((r) => [r.id, r]));
    products = ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r).map(toProduct);
  } else {
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      sort === "price_asc" ? [{ price: "asc" }] : sort === "price_desc" ? [{ price: "desc" }]
      : sort === "name_asc" ? [{ name: "asc" }] : sort === "name_desc" ? [{ name: "desc" }]
      : sort === "newest" ? [{ createdAt: "desc" }] : [{ createdAt: "asc" }];
    orderBy.push({ id: "asc" }); // stable pages
    const [count, rows] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({ where, orderBy, skip, take: limit, include: PRODUCT_INCLUDE }),
    ]);
    total = count;
    products = rows.map(toProduct);
  }
  products = products.map((p) => ({ ...p, salesRank: ranks.get(p.id) ?? null }));

  // Nothing found for the words typed? Suggest a spelling that exists in the catalogue ("tomatos" → "tomatoes").
  let didYouMean: string | null = null;
  if (total === 0 && q) {
    const cat = await getCatalog();
    const names = new Map(cat.categories.flatMap((c) => [[c.id, c.name], ...c.subcategories.map((x) => [x.id, x.name])] as [string, string][]));
    didYouMean = correctQuery(q, searchVocabulary(cat.products, { categoryName: (id) => names.get(id) ?? "", subcategoryName: (id) => (id ? names.get(id) ?? "" : "") }));
  }

  return ok({ products, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), lowStockAt: LOW_STOCK_AT, didYouMean });
}
