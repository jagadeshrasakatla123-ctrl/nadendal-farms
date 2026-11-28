import "server-only";
import type { Prisma } from "@prisma/client";
import type { SessionUser } from "./types";

// WHO MAY SEE WHICH ORDERS
//   customer → their own orders
//   farmer   → orders for their farm
//   delivery → orders assigned to them (plus orders ready for dispatch that nobody has taken yet)
//   admin    → everything
export function orderScope(user: SessionUser): Prisma.OrderWhereInput {
  switch (user.role) {
    case "ADMIN": return {};
    case "STAFF": return (user.permissions ?? []).includes("orders") ? {} : { customerId: user.id };
    case "FARMER": return { OR: [{ farmerId: user.id }, { customerId: user.id }] };
    case "DELIVERY": return { OR: [{ deliveryBoyId: user.id }, { status: "READY_FOR_DISPATCH", deliveryBoyId: null }, { customerId: user.id }] };
    default: return { customerId: user.id };
  }
}

/** Fields safe to return in the API. Phone numbers of other people are only shown where the role needs them. */
export function orderSelect(user: SessionUser) {
  const seesCustomer = user.role !== "CUSTOMER";
  return {
    id: true, groupId: true, status: true, paymentMethod: true, paymentStatus: true,
    subtotal: true, discount: true, couponCode: true, deliveryFee: true, otherCharges: true, taxTotal: true, total: true,
    amountPaid: true, amountRefunded: true, balanceDue: true,
    customerName: true, address: true, pin: true, phone: seesCustomer, instructions: true, cancelReason: true,
    deliveryType: true, slotDate: true, slotLabel: true, deliveryEstimate: true,
    createdAt: true, updatedAt: true, deliveredAt: true, cancelledAt: true,
    items: { select: { productId: true, name: true, unit: true, price: true, qty: true } },
    farmer: { select: { id: true, farmName: true, name: true } },
    deliveryBoy: { select: { name: true, phone: true } },
    customer: seesCustomer ? { select: { name: true } } : false,
    events: { select: { status: true, note: true, actorRole: true, createdAt: true }, orderBy: { createdAt: "asc" as const } },
  } satisfies Prisma.OrderSelect;
}
