import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { checkServiceAreaInput, isIndianPin } from "@/lib/checkoutRules";

// ADMIN – one delivery area.
// PATCH  /api/admin/service-areas/:pin  { area?, city?, state?, active?, deliveryFee?, freeDeliveryAbove?, minOrderValue?, codAvailable?, estimate? }
// DELETE /api/admin/service-areas/:pin  (old orders keep their own copy of the address, so nothing breaks)
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ pin: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { pin } = await params;
  if (!isIndianPin(pin)) return fail(404, "not_found", "Delivery area not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  try {
    const current = await db.serviceArea.findUnique({ where: { pin } });
    if (!current) return fail(404, "not_found", "Delivery area not found.");
    const checked = checkServiceAreaInput({ ...current, ...body, pin });
    if (!checked.ok) return fail(400, "invalid", checked.error);
    return ok({ area: await db.serviceArea.update({ where: { pin }, data: checked.value }) });
  } catch (e) { return apiError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { pin } = await params;
  try {
    const r = await db.serviceArea.deleteMany({ where: { pin } });
    if (r.count === 0) return fail(404, "not_found", "Delivery area not found.");
    return ok({ deleted: pin });
  } catch (e) { return apiError(e); }
}
