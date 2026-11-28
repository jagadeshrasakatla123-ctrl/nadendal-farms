import { fail, ok, pick } from "@/lib/api";
import { adminOnly, apiError, isResponse, jsonBody, validId } from "@/lib/adminApi";
import { assignDelivery, cancelOrderInternal, moveOrder } from "@/lib/orders";
import { ADMIN_CANCELLABLE_STATUSES, ORDER_STATUSES, type OrderStatus } from "@/lib/rules";

// ADMIN – change an order's status. Only the steps allowed in TRANSITIONS (src/lib/rules.ts) are accepted,
// and every change is written to the order's status history with the admin's id.
// POST /api/admin/orders/:id/status
//   { "to": "CONFIRMED" | "HARVESTING" | … , "note"?: "…" }
//   { "to": "ASSIGNED", "deliveryPartnerId": "<user id>" }       – give it to a delivery partner
//   { "to": "CANCELLED", "note": "reason" }                       – stock back, paid amount refunded (wallet or original method, see ONLINE_REFUND_TO)
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminOnly(req, true);
  if (isResponse(admin)) return admin;
  const { id } = await params;
  if (!validId(id)) return fail(404, "not_found", "Order not found.");
  const body = await jsonBody(req);
  if (isResponse(body)) return body;
  const to = String(pick(body, "to") ?? "") as OrderStatus;
  if (!ORDER_STATUSES.includes(to)) return fail(400, "invalid", `to: one of ${ORDER_STATUSES.join(", ")}.`);
  const noteRaw = pick(body, "note");
  const note = typeof noteRaw === "string" ? noteRaw.trim().slice(0, 200) || undefined : undefined;
  const actor = { id: admin.id, role: "ADMIN" }; // order history shows the team as "Nadendla Farms"
  try {
    if (to === "CANCELLED") {
      const o = await cancelOrderInternal(id, {}, note ?? "Cancelled by Nadendla Farms", { actor, allowStatuses: ADMIN_CANCELLABLE_STATUSES });
      return ok({ order: { id: o.id, status: o.refundPending > 0 ? "REFUND_PROCESSING" : "CANCELLED" }, refunded: o.refunded, refundPending: o.refundPending });
    }
    const partner = pick(body, "deliveryPartnerId");
    if (to === "ASSIGNED" && typeof partner === "string" && partner) {
      await assignDelivery(id, partner, actor);
      return ok({ order: { id, status: "ASSIGNED" } });
    }
    const o = await moveOrder(id, to, actor, { note });
    return ok({ order: { id: o.id, status: o.status } });
  } catch (e) {
    if (e instanceof Error && /not found|can't be|can no longer|changed a moment|Choose|Only orders|already/i.test(e.message)) return fail(409, "not_allowed", e.message);
    return apiError(e);
  }
}
