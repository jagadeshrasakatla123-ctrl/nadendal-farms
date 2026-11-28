import { fail, ok } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { updateStockCount } from "@/lib/catalogAdmin";
import { stockHistory } from "@/lib/inventory";
import { int, text } from "@/lib/validate";

// ADMIN – stock.
// GET  /api/admin/products/:id/stock?take=100  → stock history (newest first): change, stock after, reason, who, when
// POST /api/admin/products/:id/stock  { stock: 25, note?: "Counted at the farm" }  → sets the exact stock and records it
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, false);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  const take = int(new URL(req.url).searchParams.get("take") ?? "100", 1, 500) ?? 100;
  try { return ok({ history: await stockHistory(id, take) }); }
  catch (e) { return apiError(e); }
}

export async function POST(req: Request, { params }: Ctx) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Product not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const stock = int(body.stock, 0, 100_000);
  if (stock === null) return fail(400, "invalid", "Send { stock } as a whole number from 0 to 1,00,000.");
  const note = body.note === undefined ? undefined : text(body.note, 1, 200) ?? undefined;
  try { await updateStockCount(id, stock, { id: admin.id, role: admin.role }, note ?? "Admin stock update"); return ok({ stock }); }
  catch (e) { return apiError(e); }
}
