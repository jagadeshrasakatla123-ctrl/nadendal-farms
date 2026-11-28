import { db } from "@/lib/db";
import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { createBatch } from "@/lib/catalogAdmin";
import { checkBatchInput } from "@/lib/productRules";

// ADMIN – harvest batches (QR traceability).
// GET  /api/admin/batches?productId=<id>   → batches, newest harvest first
// POST /api/admin/batches  { productId, harvestDate: "2026-11-27", harvestTime?: "06:30", farmLocation, originDetails?, quantity?, qrCode? }
//      Without qrCode a new unique one is made (e.g. NF-7K2M9Q4H). The QR should open  https://<your-site>/trace/<qrCode>.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  const productId = new URL(req.url).searchParams.get("productId");
  if (productId && !validId(productId)) return fail(404, "not_found", "Product not found.");
  try {
    const batches = await db.productBatch.findMany({
      where: productId ? { productId } : {},
      orderBy: [{ harvestDate: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: { product: { select: { id: true, name: true, unit: true } } },
    });
    return ok({ batches: batches.map((b) => ({ ...b, tracePath: `/trace/${b.qrCode}` })) });
  } catch (e) { return apiError(e); }
}

export async function POST(req: Request) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const checked = checkBatchInput(body);
  if (!checked.ok) return fail(400, "invalid", checked.error);
  try {
    const batch = await createBatch(checked.value, admin.id);
    return ok({ batch: { ...batch, tracePath: `/trace/${batch.qrCode}` } }, { status: 201 });
  } catch (e) { return apiError(e); }
}
