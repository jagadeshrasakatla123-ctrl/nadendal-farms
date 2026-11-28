import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { checkServiceAreaInput } from "@/lib/checkoutRules";

// ADMIN – DELIVERY AREAS (the PIN codes we deliver to).
// GET  /api/admin/service-areas  → every area
// POST /api/admin/service-areas  { pin, area?, city?, state?, active?, deliveryFee?, freeDeliveryAbove?, minOrderValue?, codAvailable?, estimate? }
// IMPORTANT: as soon as ONE active area exists, every other PIN code is refused at checkout.
// estimate (e.g. "Next day") is shown to customers – only enter it when deliveries really work that way.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  try { return ok({ areas: await db.serviceArea.findMany({ orderBy: { pin: "asc" } }) }); }
  catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkServiceAreaInput(body);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  try { return ok({ area: await db.serviceArea.create({ data: checked.value }) }, { status: 201 }); }
  catch (e) { return apiError(e); }
}
