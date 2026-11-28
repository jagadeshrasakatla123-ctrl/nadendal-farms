import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { createSubcategory } from "@/lib/catalogAdmin";
import { int, text } from "@/lib/validate";

// ADMIN – POST /api/admin/subcategories  { categoryId, name, sortOrder? }
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const categoryId = text(body.categoryId, 2, 40), name = text(body.name, 2, 40);
  const sortOrder = body.sortOrder === undefined ? 0 : int(body.sortOrder, 0, 100_000);
  if (!categoryId || !name || sortOrder === null) return fail(400, "invalid", "Send categoryId, name (2–40 characters) and optional whole-number sortOrder.");
  try { return ok({ subcategory: await createSubcategory(categoryId, name, sortOrder) }, { status: 201 }); }
  catch (e) { return apiError(e); }
}
