import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { createCategory } from "@/lib/catalogAdmin";
import { ensureDefaultCategories } from "@/lib/catalog";
import { checkCategoryInput } from "@/lib/productRules";
import { fail } from "@/lib/api";

// ADMIN – categories (including HIDDEN ones).
// GET  /api/admin/categories            → all categories with subcategories and product counts
// POST /api/admin/categories  { id?, name, description?, emoji?, status?, perishable?, sortOrder?, imageUrl? }
//      New categories start HIDDEN unless a status is given (ACTIVE | COMING_SOON | HIDDEN).
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  try {
    await ensureDefaultCategories();
    const rows = await db.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { subcategories: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }, _count: { select: { products: { where: { deletedAt: null } } } } },
    });
    return ok({ categories: rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })) });
  } catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkCategoryInput(body);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  try { return ok({ category: await createCategory(checked.value) }, { status: 201 }); }
  catch (e) { return apiError(e); }
}
