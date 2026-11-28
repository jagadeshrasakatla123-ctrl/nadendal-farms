import type { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { createProduct } from "@/lib/catalogAdmin";
import { checkProductInput } from "@/lib/productRules";
import { int, text } from "@/lib/validate";
import { textMatch } from "@/lib/dbText";

// ADMIN – products (including switched-off ones; deleted ones only with deleted=1).
// GET  /api/admin/products?q=&category=&farmer=&status=on|off&deleted=1&page=1&limit=50
// POST /api/admin/products  { farmerId, name, category, unit, price, mrp?, stock?, description?, subcategoryId?,
//      sku?, availability?, specs?: [{label,value}], tags?: [..], organic?, isActive?, imageUrl?, parentId?, weightGrams?, unitType? }
//      The link name (slug), unit type and weight are filled in automatically. Stock starts the stock history.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  const sp = req.nextUrl.searchParams;
  const page = int(sp.get("page") ?? "1", 1, 10_000) ?? 1;
  const limit = int(sp.get("limit") ?? "50", 1, 200) ?? 50;
  const q = sp.get("q") ? text(sp.get("q"), 1, 60) : null;
  const where: Prisma.ProductWhereInput = {
    AND: [
      sp.get("deleted") === "1" ? {} : { deletedAt: null },
      sp.get("category") ? { category: String(sp.get("category")) } : {},
      sp.get("farmer") ? { farmerId: String(sp.get("farmer")) } : {},
      sp.get("status") === "on" ? { isActive: true } : sp.get("status") === "off" ? { isActive: false } : {},
      q ? { OR: [{ name: textMatch(q) }, { sku: textMatch(q) }, { slug: textMatch(q.toLowerCase()) }] } : {},
    ],
  };
  try {
    const [total, products] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({
        where, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit,
        include: { tags: { select: { tag: true } }, farmer: { select: { id: true, name: true, farmName: true } }, _count: { select: { images: true, batches: true, packSizes: true } } },
      }),
    ]);
    return ok({ products: products.map((p) => ({ ...p, tags: p.tags.map((t) => t.tag) })), page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkProductInput(body);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  if (!checked.value.farmerId) return fail(400, "invalid", "Choose the farmer (farmerId) who sells this product.");
  try {
    const product = await createProduct(checked.value, { id: admin.id, role: admin.role });
    return ok({ product }, { status: 201 });
  } catch (e) { return apiError(e); }
}
