import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { updateCategory } from "@/lib/catalogAdmin";
import { checkCategoryInput } from "@/lib/productRules";

// ADMIN – PATCH /api/admin/categories/:id  { name?, description?, emoji?, status?, perishable?, sortOrder?, imageUrl? }
// Example – open the Non-Veg section:  { "status": "ACTIVE" }.  Hide a category:  { "status": "HIDDEN" }.
// (Categories are never deleted, so old orders and products always keep their category.)
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkCategoryInput(body, true);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  if (Object.keys(checked.value).length === 0) return fail(400, "invalid", "Nothing to change.");
  try { return ok({ category: await updateCategory(id, checked.value) }); }
  catch (e) { return apiError(e); }
}
