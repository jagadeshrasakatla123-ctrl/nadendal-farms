import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { checkCouponSettings } from "@/lib/checkoutRules";

// ADMIN – COUPONS. Customers can only use codes that exist here and pass every check.
// GET  /api/admin/coupons
// POST /api/admin/coupons  { code, description?, discountType: "PERCENT" | "FLAT", value, maxDiscount?,
//                           minOrderValue?, startsAt?, expiresAt?, usageLimit?, perCustomerLimit? (default 1), active? }
// Example: { "code": "FRESH10", "discountType": "PERCENT", "value": 10, "maxDiscount": 50, "minOrderValue": 300,
//            "expiresAt": "2026-12-31T23:59:00+05:30", "usageLimit": 100 }
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  try { return ok({ coupons: await db.coupon.findMany({ orderBy: { createdAt: "desc" } }) }); }
  catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkCouponSettings(body);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  try { return ok({ coupon: await db.coupon.create({ data: checked.value }) }, { status: 201 }); }
  catch (e) { return apiError(e); }
}
