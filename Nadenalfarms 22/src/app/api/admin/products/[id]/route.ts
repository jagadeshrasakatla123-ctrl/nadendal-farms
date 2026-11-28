import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { deleteProduct, updateProduct } from "@/lib/catalogAdmin";
import { checkProductInput, parseSpecs } from "@/lib/productRules";

// ADMIN – one product.
// GET    /api/admin/products/:id   → everything about it (photos, tags, specs, pack sizes, latest batches)
// PATCH  /api/admin/products/:id   { any product field }  – only the fields sent change; a stock change is recorded
// DELETE /api/admin/products/:id   → hidden everywhere and removed from carts, but kept for old orders
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  try {
    const p = await db.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        tags: { select: { tag: true } },
        farmer: { select: { id: true, name: true, farmName: true, verified: true } },
        packSizes: { where: { deletedAt: null }, select: { id: true, slug: true, unit: true, price: true, stock: true, isActive: true } },
        parent: { select: { id: true, name: true, unit: true } },
        batches: { orderBy: { harvestDate: "desc" }, take: 20 },
      },
    });
    if (!p) return fail(404, "not_found", "Product not found.");
    return ok({ product: { ...p, tags: p.tags.map((t) => t.tag), specs: parseSpecs(p.specs) } });
  } catch (e) { return apiError(e); }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkProductInput(body, true);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  if (Object.keys(checked.value).length === 0) return fail(400, "invalid", "Nothing to change.");
  try { return ok({ product: await updateProduct(id, checked.value, { id: admin.id, role: admin.role }) }); }
  catch (e) { return apiError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  try { await deleteProduct(id); return ok({ deleted: id }); }
  catch (e) { return apiError(e); }
}
