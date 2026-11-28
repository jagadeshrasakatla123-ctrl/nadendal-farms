import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { deleteSubcategory, updateSubcategory } from "@/lib/catalogAdmin";
import { int, text } from "@/lib/validate";

// ADMIN – PATCH /api/admin/subcategories/:id { name?, sortOrder? }   DELETE (its products keep their category)
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Subcategory not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const data: { name?: string; sortOrder?: number } = {};
  if (body.name !== undefined) { const n = text(body.name, 2, 40); if (!n) return fail(400, "invalid", "Name must be 2–40 characters."); data.name = n; }
  if (body.sortOrder !== undefined) { const s = int(body.sortOrder, 0, 100_000); if (s === null) return fail(400, "invalid", "Sort order must be a whole number."); data.sortOrder = s; }
  try { return ok({ subcategory: await updateSubcategory(id, data) }); }
  catch (e) { return apiError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Subcategory not found.");
  try { await deleteSubcategory(id); return ok({ deleted: id }); }
  catch (e) { return apiError(e); }
}
