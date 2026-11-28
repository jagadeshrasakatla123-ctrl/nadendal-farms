import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { checkSlotSettings } from "@/lib/checkoutRules";

// ADMIN – one delivery slot.
// PATCH  /api/admin/delivery-slots/:id  (any field from POST)
// DELETE /api/admin/delivery-slots/:id  – deleted if no order ever used it; otherwise switched off (active: false)
//        so past orders keep their slot.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Slot not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  try {
    const current = await db.deliverySlot.findUnique({ where: { id } });
    if (!current) return fail(404, "not_found", "Slot not found.");
    const checked = checkSlotSettings({ ...current, ...body });
    if (!checked.ok) return fail(400, "invalid", checked.error);
    return ok({ slot: await db.deliverySlot.update({ where: { id }, data: checked.value }) });
  } catch (e) { return apiError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Slot not found.");
  try {
    const slot = await db.deliverySlot.findUnique({ where: { id } });
    if (!slot) return fail(404, "not_found", "Slot not found.");
    const used = await db.order.count({ where: { slotId: id } });
    if (used > 0) return ok({ slot: await db.deliverySlot.update({ where: { id }, data: { active: false } }), switchedOff: true });
    await db.deliverySlot.delete({ where: { id } });
    return ok({ deleted: id });
  } catch (e) { return apiError(e); }
}
