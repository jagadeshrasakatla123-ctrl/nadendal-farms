import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody } from "@/lib/adminApi";
import { checkSlotSettings } from "@/lib/checkoutRules";

// ADMIN – DELIVERY SLOTS for scheduled delivery (India time).
// GET  /api/admin/delivery-slots
// POST /api/admin/delivery-slots  { label, startTime "07:00", endTime "10:00", daysOfWeek? "1,2,3,4,5,6",
//                                  cutoffMinutes? 180, capacity? (empty = no limit), fee? 0, active?, sortOrder? }
// Only create slots the team can really deliver in – customers see them at checkout straight away.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  try { return ok({ slots: await db.deliverySlot.findMany({ orderBy: [{ sortOrder: "asc" }, { startTime: "asc" }] }) }); }
  catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkSlotSettings(body);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  try { return ok({ slot: await db.deliverySlot.create({ data: checked.value }) }, { status: 201 }); }
  catch (e) { return apiError(e); }
}
