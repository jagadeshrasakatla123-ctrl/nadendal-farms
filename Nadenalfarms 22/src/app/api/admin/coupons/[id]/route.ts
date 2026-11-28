import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { checkCouponSettings } from "@/lib/checkoutRules";

// ADMIN – one coupon.
// GET   /api/admin/coupons/:id  → the coupon and its last 100 uses
// PATCH /api/admin/coupons/:id  (any field from POST; switch off with { "active": false })
// Coupons are never deleted, so past orders always show which code they used.
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Coupon not found.");
  try {
    const coupon = await db.coupon.findUnique({ where: { id }, include: { redemptions: { orderBy: { createdAt: "desc" }, take: 100 } } });
    if (!coupon) return fail(404, "not_found", "Coupon not found.");
    return ok({ coupon });
  } catch (e) { return apiError(e); }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Coupon not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  try {
    const current = await db.coupon.findUnique({ where: { id } });
    if (!current) return fail(404, "not_found", "Coupon not found.");
    const merged = { ...current, ...body };
    const checked = checkCouponSettings({ ...merged, startsAt: merged.startsAt ?? null, expiresAt: merged.expiresAt ?? null });
    if (!checked.ok) return fail(400, "invalid", checked.error);
    return ok({ coupon: await db.coupon.update({ where: { id }, data: checked.value }) });
  } catch (e) { return apiError(e); }
}
