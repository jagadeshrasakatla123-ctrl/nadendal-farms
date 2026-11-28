import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, validId } from "@/lib/adminApi";
import { productPerformance } from "@/lib/catalogAdmin";
import { int } from "@/lib/validate";

// ADMIN – GET /api/admin/products/:id/performance?days=30
// Units sold and revenue (all time and for the last N days) from real orders; cancelled orders are not counted.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  const days = int(new URL(req.url).searchParams.get("days") ?? "30", 1, 365) ?? 30;
  try { return ok({ performance: await productPerformance(id, days) }); }
  catch (e) { return apiError(e); }
}
