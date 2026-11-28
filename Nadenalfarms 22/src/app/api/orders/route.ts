import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { apiUser, isResponse, ok, fail } from "@/lib/api";
import { orderScope, orderSelect } from "@/lib/orderAccess";
import { ORDER_STATUSES } from "@/lib/rules";
import { int } from "@/lib/validate";

// GET /api/orders – orders the logged-in person is allowed to see (see src/lib/orderAccess.ts).
// Query: ?status=PLACED|…|REFUNDED (ORDER_STATUSES in rules.ts) &page=1 &limit=20 (max 50)
// Placing orders goes through checkout (server action) so payment is always handled.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (isResponse(user)) return user;
  const sp = req.nextUrl.searchParams;
  const status = sp.get("status");
  if (status && !ORDER_STATUSES.includes(status as never)) return fail(400, "bad_status", "Unknown status.");
  const page = int(sp.get("page") ?? "1", 1, 1000) ?? 1;
  const limit = int(sp.get("limit") ?? "20", 1, 50) ?? 20;
  const where = { AND: [orderScope(user), status ? { status } : {}] };
  const [total, orders] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({ where, select: orderSelect(user), orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
  ]);
  return ok({ orders, page, limit, total });
}
