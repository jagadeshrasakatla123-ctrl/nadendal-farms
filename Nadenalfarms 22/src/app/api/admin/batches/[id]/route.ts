import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { deleteBatch, updateBatch } from "@/lib/catalogAdmin";
import { checkBatchInput } from "@/lib/productRules";

// ADMIN – PATCH /api/admin/batches/:id { harvestDate?, harvestTime?, farmLocation?, originDetails?, quantity?, qrCode? }
//         DELETE /api/admin/batches/:id   (its QR code then shows "No record found")
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Batch not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkBatchInput(body, true);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  if (Object.keys(checked.value).length === 0) return fail(400, "invalid", "Nothing to change.");
  try { return ok({ batch: await updateBatch(id, checked.value) }); }
  catch (e) { return apiError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Batch not found.");
  try { await deleteBatch(id); return ok({ deleted: id }); }
  catch (e) { return apiError(e); }
}
