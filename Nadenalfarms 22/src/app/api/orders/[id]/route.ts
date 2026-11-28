import { db } from "@/lib/db";
import { apiUser, isResponse, ok, fail } from "@/lib/api";
import { orderScope, orderSelect } from "@/lib/orderAccess";

// GET /api/orders/:id – one order with its full tracking history.
// 404 (not 403) when the order isn't yours, so nobody can probe which order ids exist.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (isResponse(user)) return user;
  const { id } = await params;
  if (!/^[a-z0-9]{10,40}$/i.test(id)) return fail(404, "not_found", "Order not found.");
  const order = await db.order.findFirst({ where: { AND: [{ id }, orderScope(user)] }, select: orderSelect(user) });
  if (!order) return fail(404, "not_found", "Order not found.");
  return ok({ order });
}
