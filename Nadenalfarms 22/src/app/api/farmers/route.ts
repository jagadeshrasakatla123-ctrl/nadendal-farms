import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { toFarmer, VISIBLE_FARMER } from "@/lib/catalog";

// GET /api/farmers – approved farmers (public profile fields only: no phone numbers).
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.user.findMany({ where: VISIBLE_FARMER, orderBy: { createdAt: "asc" } });
  return ok({ farmers: rows.map(toFarmer) });
}
