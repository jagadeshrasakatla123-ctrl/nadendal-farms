// PRE-ORDER RULES – book produce before it is harvested (client's rules, Nov 2026). Plain functions with no
// database, so they are unit tested (npm test). The database work is in src/lib/preorders.ts.
//
//   1. The farmer / admin opens a product for pre-order (expected date, optional booking limit, note).
//   2. The customer books a quantity for one of their delivery addresses and pays a 20% ADVANCE
//      (wallet or online). The price and the delivery charge are fixed at booking.
//   3. Harvest ready → each booking becomes a normal order. The remaining 80% is paid ON DELIVERY (cash to the delivery partner).
//   4. The customer may cancel until then, and a failed harvest cancels the bookings: the FULL advance goes back to the wallet.

export const PREORDER_STATUSES = ["ADVANCE_PENDING", "ADVANCE_PAID", "CONVERTED", "CANCELLED"] as const;
export type PreorderStatus = (typeof PREORDER_STATUSES)[number];
export const PREORDER_STATUS_LABEL: Record<string, string> = {
  ADVANCE_PENDING: "Waiting for the advance payment",
  ADVANCE_PAID: "Booked – waiting for the harvest",
  CONVERTED: "Harvest ready – now an order",
  CANCELLED: "Cancelled – advance refunded to wallet",
  DRAFT: "Not booked",
};
/** Bookings that hold a share of the harvest (they count against the booking limit). */
export const HOLDING: PreorderStatus[] = ["ADVANCE_PENDING", "ADVANCE_PAID"];
export const MAX_PREORDER_QTY = 20; // per booking
export const PENDING_ADVANCE_MINUTES = 60; // an unpaid online booking stops holding stock after this

export const PREORDER_PAY_WITH = ["WALLET", "ONLINE"] as const;
export type PreorderPayWith = (typeof PREORDER_PAY_WITH)[number];

/** The money for one booking. `advancePercent` comes from rules.ts (PREORDER_ADVANCE_PERCENT); rounded UP. */
export function preorderQuote(unitPrice: number, qty: number, deliveryFee: number, advancePercent: number) {
  const items = unitPrice * qty;
  const total = items + deliveryFee;
  const advance = Math.ceil((total * advancePercent) / 100);
  return { items, deliveryFee, total, advance, remaining: total - advance };
}

export interface PreorderProduct {
  preorderEnabled: boolean;
  isActive: boolean;
  deletedAt: Date | null;
  preorderLimit: number | null;
  farmerApproved: boolean;
  categoryOk: boolean; // the category is on sale (not hidden, not coming soon, never dairy)
}

/** Why this booking can't be made (null = it can). `alreadyBooked` = units held by other bookings. */
export function bookingProblem(p: PreorderProduct | null, qty: unknown, alreadyBooked: number): string | null {
  if (!p || p.deletedAt || !p.isActive || !p.farmerApproved || !p.categoryOk) return "This product is not available for pre-order.";
  if (!p.preorderEnabled) return "Pre-orders for this product are closed.";
  const n = Number(qty);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PREORDER_QTY) return `Choose a quantity from 1 to ${MAX_PREORDER_QTY}.`;
  if (p.preorderLimit !== null) {
    const left = Math.max(0, p.preorderLimit - alreadyBooked);
    if (left === 0) return "This harvest is fully booked.";
    if (n > left) return `Only ${left} left to book for this harvest.`;
  }
  return null;
}

/** How many units are still free to book (null = no limit set). */
export const unitsLeft = (limit: number | null, alreadyBooked: number) => (limit === null ? null : Math.max(0, limit - alreadyBooked));

export const customerCanCancel = (status: string) => status === "ADVANCE_PAID";
export const teamCanAct = (status: string) => status === "ADVANCE_PAID"; // harvest ready / harvest failed
