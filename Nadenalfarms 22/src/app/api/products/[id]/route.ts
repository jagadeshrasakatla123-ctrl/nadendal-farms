import { ok, fail } from "@/lib/api";
import { getProductDetail } from "@/lib/catalog";

// GET /api/products/:slugOrId – one product with description, specifications, pack sizes,
// verified origin and its latest harvest batches. 404 if switched off or not for sale.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getProductDetail(decodeURIComponent(id));
  if (!d) return fail(404, "not_found", "Product not found.");
  return ok({ ...d });
}
