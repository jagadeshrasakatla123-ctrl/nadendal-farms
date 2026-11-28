// BUSINESS RULES – all the important numbers and rules live in ONE place.
// Change a number here and the whole app (website + server) follows it.
// This file is safe to use in the browser and on the server.
//
// Rules that the ADMIN changes without code (no code change needed) live in the database instead:
//   delivery PIN codes (ServiceArea), delivery slots (DeliverySlot), coupons (Coupon), categories (Category).

import { DEFAULT_CATEGORY_LIST } from "./defaultCategories.mjs";

// ---- Money ----
export const FREE_DELIVERY_ABOVE = 299; // ₹ – standard rule; a delivery area can override it
export const DELIVERY_FEE = 29; // ₹ – standard rule; a delivery area can override it
/**
 * FREE DELIVERY (changed Nov 2026, client's rule): only on the customer's FIRST order, and only if it is
 * ₹299 or more. Every later order pays the delivery fee. ("First order" = no earlier orders or pre-order
 * bookings; cancelled ones don't count.) Set to false to go back to "free above ₹299 on every order".
 */
export const FREE_DELIVERY_FIRST_ORDER_ONLY = true;

/** The free-delivery rule in words, for the website texts (follows the two settings above). */
export const FREE_DELIVERY_TEXT = FREE_DELIVERY_FIRST_ORDER_ONLY
  ? { short: `Free delivery on your first order above ₹${FREE_DELIVERY_ABOVE}`, rule: `Free on your first order of ₹${FREE_DELIVERY_ABOVE} or more; ₹${DELIVERY_FEE} on every other order.` }
  : { short: `Free delivery above ₹${FREE_DELIVERY_ABOVE}`, rule: `Free on orders of ₹${FREE_DELIVERY_ABOVE} or more; ₹${DELIVERY_FEE} below that.` };

/**
 * CASH ON DELIVERY ADVANCE – the % the customer pays when ordering (online or from the wallet); the rest is cash at the door.
 * The earlier plan was 20%. It is 0 for now because online payment (Phase 5) and wallet payments (Phase 6) are not
 * live yet, so an advance could not be collected and every cash order would be blocked.
 * Change it back to 20 once Razorpay is live.
 */
export const COD_ADVANCE_PERCENT = 0;

/** How cash on delivery works, in words (follows COD_ADVANCE_PERCENT). */
export const COD_TEXT = {
  short: COD_ADVANCE_PERCENT > 0 ? `COD · ${COD_ADVANCE_PERCENT}% advance` : "Cash on delivery",
  title: COD_ADVANCE_PERCENT > 0 ? `Cash on delivery, ${COD_ADVANCE_PERCENT}% advance` : "Cash on delivery",
  how: COD_ADVANCE_PERCENT > 0
    ? `You pay ${COD_ADVANCE_PERCENT}% when you order (online or from your wallet) and the rest in cash when it arrives.`
    : "You pay the full amount in cash when your order arrives. Nothing is paid in advance.",
  tagline: COD_ADVANCE_PERCENT > 0 ? `Pay ${COD_ADVANCE_PERCENT}% now, rest at the door` : "Pay in cash at the door",
};

/**
 * The delivery charge. `firstOrder`: true = the customer has no earlier orders, false = they have,
 * null = not known (signed out – the cart shows the normal fee; the checkout decides for real).
 */
export function deliveryFeeFor(subtotal: number, area?: { deliveryFee?: number | null; freeDeliveryAbove?: number | null } | null, firstOrder: boolean | null = null) {
  const fee = area?.deliveryFee ?? DELIVERY_FEE;
  const freeAbove = area?.freeDeliveryAbove ?? FREE_DELIVERY_ABOVE;
  if (subtotal === 0) return 0;
  const bigEnough = subtotal >= freeAbove;
  return bigEnough && (!FREE_DELIVERY_FIRST_ORDER_ONLY || firstOrder === true) ? 0 : fee;
}
/** How much more to add for free delivery – null when free delivery is not possible for this customer. */
export function freeDeliveryGap(subtotal: number, firstOrder: boolean | null) {
  if (FREE_DELIVERY_FIRST_ORDER_ONLY && firstOrder === false) return null;
  return Math.max(0, FREE_DELIVERY_ABOVE - subtotal);
}

/** COD split. Advance is rounded UP so it's never less than the advance %. */
export function codSplit(total: number, percent = COD_ADVANCE_PERCENT) {
  const advance = Math.ceil((total * percent) / 100);
  return { advance, balance: total - advance };
}

/**
 * TAXES – NOT SET UP. Nothing is added to the bill until the client's accountant confirms the rates
 * (many fresh farm products are GST-exempt; some packed items may not be).
 *   ratesByCategory: e.g. { honey: 5 } → 5% added on honey (after any coupon discount).
 *   pricesIncludeTax: true → prices already include tax; nothing is added (shown as "incl. tax").
 */
export const TAX_RULES: { pricesIncludeTax: boolean; ratesByCategory: Record<string, number> } = {
  pricesIncludeTax: false,
  ratesByCategory: {},
};

/**
 * OTHER CHARGES – NOT SET UP. Each charge is added to the bill when the items total is below `whenBelow`
 * (leave whenBelow empty to always add it). Example: { id: "packing", label: "Packing charge", amount: 10 }.
 */
export const EXTRA_CHARGES: { id: string; label: string; amount: number; whenBelow?: number }[] = [];

// ---- Refunds ----
/**
 * Where the money for a cancelled ONLINE payment goes:
 *   "WALLET" – straight into the customer's Nadendla wallet (instant). This is what the refund policy page says now.
 *   "SOURCE" – back to the UPI / card / bank account it came from, through Razorpay (usually 5–7 working days).
 * Wallet payments always go back to the wallet; cash-on-delivery orders have nothing to refund until cash is collected.
 * ONLINE_REFUND_TO in .env ("WALLET" or "SOURCE") overrides this without a code change.
 */
export const ONLINE_REFUND_TO: "WALLET" | "SOURCE" = "WALLET";

// ---- Wallet ----
export const MIN_WALLET_TOPUP = 300; // ₹ – smallest amount you can add to the wallet
export const MAX_WALLET_TOPUP = 10000; // ₹

/**
 * WALLET ELIGIBILITY RULE (configurable – the client has to confirm what "minimum ₹300" means).
 * minBalance:  the amount the rule is about.
 * appliesTo:   where the rule is checked. Empty = nowhere (only the ₹300 minimum top-up applies).
 *   "WALLET_PAYMENT" – a customer can pay with the wallet only when the balance is at least minBalance
 *   "COD"            – cash on delivery only for customers whose wallet has at least minBalance
 *   "PREORDER"       – pre-orders only for customers whose wallet has at least minBalance (Phase 6)
 */
export type WalletRuleUse = "WALLET_PAYMENT" | "COD" | "PREORDER";
export const WALLET_RULES: { minBalance: number; appliesTo: WalletRuleUse[] } = {
  minBalance: 300,
  appliesTo: [],
};

/** null = allowed; otherwise the reason the wallet rule blocks it. */
export function walletRuleProblem(balance: number, use: WalletRuleUse, rules = WALLET_RULES): string | null {
  if (!rules.appliesTo.includes(use) || balance >= rules.minBalance) return null;
  const what = use === "WALLET_PAYMENT" ? "pay with the wallet" : use === "COD" ? "use cash on delivery" : "pre-order";
  return `You need at least ${rupees(rules.minBalance)} in your wallet to ${what}.`;
}

// ---- Pre-orders (book before harvest – live since Nov 2026; rules in src/lib/preorderRules.ts) ----
export const PREORDER_ADVANCE_PERCENT = 20; // advance paid when a pre-order is placed; the rest later

/** Pre-order split. Same rounding as COD: the advance is rounded UP. */
export function preorderSplit(total: number) {
  const advance = Math.ceil((total * PREORDER_ADVANCE_PERCENT) / 100);
  return { advance, remaining: total - advance };
}

// ---- Delivery ----
/**
 * While the admin has not added ANY delivery PIN codes (ServiceArea table is empty):
 *   true  – orders are accepted as "Pending confirmation" with a clear notice; no delivery time is promised.
 *   false – checkout is closed until delivery areas are added.
 * Once at least one area exists, only those PIN codes can order, whatever this says.
 */
export const ACCEPT_ORDERS_WITHOUT_SERVICE_AREAS = true;
/** Shop time zone offset (India time, UTC+5:30 – India has no daylight saving). Used for delivery slots. */
export const STORE_UTC_OFFSET_MINUTES = 330;
/** How many days ahead customers can book a delivery slot (today counts as day 1). */
export const SLOT_BOOKING_DAYS = 3;

// ---- Categories ----
// Categories live in the DATABASE (Category table) so the admin can add, rename, reorder and switch
// them between ACTIVE / COMING_SOON / HIDDEN without code changes.
// DEFAULT_CATEGORIES is the client's list. It fills an empty Category table (on first start and in
// `npm run db:setup`). `examples` are the client's own product names, used for the description.
export type CategoryStatus = "ACTIVE" | "COMING_SOON" | "HIDDEN";
export const CATEGORY_STATUSES: CategoryStatus[] = ["ACTIVE", "COMING_SOON", "HIDDEN"];

export interface DefaultCategory { id: string; name: string; emoji: string; status: CategoryStatus; perishable: boolean; examples: string; description: string }

// The list itself is in defaultCategories.mjs (shared with the database setup script).
export const DEFAULT_CATEGORIES: DefaultCategory[] = DEFAULT_CATEGORY_LIST;

/** Tile colours per category id (design only). Unknown ids get the brand tint. */
const CATEGORY_BG: Record<string, string> = {
  vegetables: "bg-orange-100", leafy: "bg-green-100", fruits: "bg-red-100", grains: "bg-amber-100", pulses: "bg-yellow-100",
  flowers: "bg-pink-100", eggs: "bg-stone-200", dryfruits: "bg-orange-200", seeds: "bg-lime-100", spices: "bg-red-200",
  honey: "bg-amber-200", "non-veg": "bg-rose-100",
};
export const categoryBg = (id: string) => CATEGORY_BG[id] ?? "bg-brand-50";

/** Search words that point to a Coming Soon category (e.g. "chicken" → Non-Veg). */
const COMING_SOON_WORDS: Record<string, string[]> = {
  "non-veg": ["non-veg", "non veg", "nonveg", "chicken", "mutton", "fish", "meat", "prawn"],
};

/** The Coming Soon category the search words point to, if any. */
export function comingSoonFor<T extends { id: string; name: string; status: string }>(query: string, categories: T[]): T | null {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return null;
  return categories.find((c) => c.status === "COMING_SOON" &&
    (c.name.toLowerCase().includes(q) || (COMING_SOON_WORDS[c.id] ?? []).some((k) => k.includes(q) || q.includes(k)))) ?? null;
}

// ---- Order statuses ----
// The stored codes stay short; the labels are what people see.
// PLACED = "Pending confirmation" and HARVESTING = "Processing" (the farmer is harvesting your produce).
export const ORDER_STEPS = ["PLACED", "CONFIRMED", "HARVESTING", "PACKED", "READY_FOR_DISPATCH", "ASSIGNED", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];
export type OrderStatus = OrderStep | "CANCELLED" | "REFUND_PROCESSING" | "REFUNDED";
export const ORDER_STATUSES: OrderStatus[] = [...ORDER_STEPS, "CANCELLED", "REFUND_PROCESSING", "REFUNDED"];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PLACED: "Pending confirmation",
  CONFIRMED: "Confirmed by farmer",
  HARVESTING: "Processing – harvesting started",
  PACKED: "Packed",
  READY_FOR_DISPATCH: "Ready for dispatch",
  ASSIGNED: "Assigned for delivery",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUND_PROCESSING: "Refund processing",
  REFUNDED: "Refunded",
};

/** Orders that are finished (nothing more will happen, apart from refunds). */
export const CLOSED_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELLED", "REFUND_PROCESSING", "REFUNDED"];

/**
 * WHO MAY MOVE AN ORDER (checked on the server for every change – the browser never decides).
 * Anything not listed here is refused. Cancelling has its own rules below.
 */
export type ActorRole = "CUSTOMER" | "FARMER" | "DELIVERY" | "ADMIN" | "SYSTEM";
export const TRANSITIONS: { from: OrderStatus; to: OrderStatus; roles: ActorRole[]; label: string }[] = [
  { from: "PLACED", to: "CONFIRMED", roles: ["FARMER", "ADMIN"], label: "Accept order" },
  { from: "CONFIRMED", to: "HARVESTING", roles: ["FARMER", "ADMIN"], label: "Start harvesting" },
  { from: "HARVESTING", to: "PACKED", roles: ["FARMER", "ADMIN"], label: "Mark as packed" },
  { from: "PACKED", to: "READY_FOR_DISPATCH", roles: ["FARMER", "ADMIN"], label: "Ready for dispatch" },
  { from: "READY_FOR_DISPATCH", to: "ASSIGNED", roles: ["DELIVERY", "ADMIN"], label: "Assign for delivery" },
  { from: "ASSIGNED", to: "READY_FOR_DISPATCH", roles: ["DELIVERY", "ADMIN"], label: "Release delivery" },
  { from: "ASSIGNED", to: "OUT_FOR_DELIVERY", roles: ["DELIVERY", "ADMIN"], label: "Picked up – out for delivery" },
  { from: "OUT_FOR_DELIVERY", to: "DELIVERED", roles: ["DELIVERY", "ADMIN"], label: "Mark delivered" },
  { from: "CANCELLED", to: "REFUND_PROCESSING", roles: ["ADMIN"], label: "Refund started" },
  { from: "REFUND_PROCESSING", to: "REFUNDED", roles: ["ADMIN"], label: "Refund completed" },
];

export function canMove(from: string, to: string, role: string) {
  return TRANSITIONS.some((t) => t.from === from && t.to === to && t.roles.includes(role as ActorRole));
}

/**
 * CANCELLATION RULE
 * The customer can cancel ONLY before the farmer starts harvesting.
 * Once harvesting starts, or the order is handed to the delivery partner, cancellation is blocked.
 * The farmer may reject while PLACED or CONFIRMED. The admin may cancel until the delivery partner picks it up.
 */
export const CANCELLABLE_STATUSES: OrderStatus[] = ["PLACED", "CONFIRMED"];
export const ADMIN_CANCELLABLE_STATUSES: OrderStatus[] = ["PLACED", "CONFIRMED", "HARVESTING", "PACKED", "READY_FOR_DISPATCH", "ASSIGNED"];
export const canCancel = (status: string) => CANCELLABLE_STATUSES.includes(status as OrderStatus);

export function cancelBlockedReason(status: string): string | null {
  if (canCancel(status)) return null;
  if (status === "HARVESTING" || status === "PACKED" || status === "READY_FOR_DISPATCH") return "Harvesting has started, so this order can no longer be cancelled.";
  if (status === "ASSIGNED" || status === "OUT_FOR_DELIVERY") return "The order is with the delivery partner, so it can no longer be cancelled.";
  if (status === "DELIVERED") return "This order is already delivered.";
  if (status === "CANCELLED" || status === "REFUND_PROCESSING" || status === "REFUNDED") return "This order is already cancelled.";
  return "This order cannot be cancelled.";
}

// The farmer moves an order forward one step at a time.
export const FARMER_NEXT: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = Object.fromEntries(
  TRANSITIONS.filter((t) => t.roles.includes("FARMER")).map((t) => [t.from, { next: t.to, label: t.label }]),
);

// ---- Payment ----
export const PAYMENT_STATUSES = ["PENDING", "PROCESSING", "PAID", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "Payment pending",
  PROCESSING: "Payment processing",
  PAID: "Paid",
  FAILED: "Payment failed",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partly refunded",
};

/** How the customer chose to pay (the payment STATUS is shown separately). */
export const PAYMENT_LABEL: Record<string, string> = {
  ONLINE: "Online (UPI / card)",
  WALLET: "Nadendla wallet",
  COD: "Cash on delivery",
};

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
