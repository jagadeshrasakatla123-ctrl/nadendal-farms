import { ok } from "@/lib/api";
import { slotDays } from "@/lib/checkout";

// GET /api/delivery/slots – scheduled-delivery slots that can be booked in the next few days.
// Only slots the admin created (DeliverySlot table). Empty list = only Standard delivery is offered.
export const dynamic = "force-dynamic";

export async function GET() {
  const { days } = await slotDays();
  return ok({ days });
}
