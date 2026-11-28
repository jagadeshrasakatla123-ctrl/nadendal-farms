import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import {
  ACCEPT_ORDERS_WITHOUT_SERVICE_AREAS, COD_ADVANCE_PERCENT, deliveryFeeFor, EXTRA_CHARGES, rupees, SLOT_BOOKING_DAYS,
  STORE_UTC_OFFSET_MINUTES, TAX_RULES, walletRuleProblem,
} from "./rules";
import {
  bestOffer, computeBill, evaluateCoupon, formatAddress, isCouponCode, normaliseCouponCode, slotCalendar, slotText,
  type AddressFields, type Bill, type BillItem, type PayMethod, type SlotDay,
} from "./checkoutRules";
import { MAX_CART_LINES, MAX_QTY_PER_LINE } from "./validate";
import { EXCLUDED_CATEGORY_IDS } from "./productRules";
import { onlinePaymentStatus } from "./payments";
import { ordersPaused } from "./settings";
import { availablePoints, getLoyaltyRules } from "./loyalty";
import { redeemPlan } from "./loyaltyRules";

// CHECKOUT ENGINE (server only)
// evaluateCheckout() looks at everything the customer chose and returns the bill plus a list of problems.
//   - The checkout page calls it (through previewCheckout) to show the order summary.
//   - Placing an order calls it AGAIN inside the database transaction (strict mode), so prices, stock,
//     coupon limits, slot space and wallet balance are checked at the very moment the order is saved.
// Nothing from the browser is trusted except the product ids, quantities and the ids of the choices.

type Tx = Prisma.TransactionClient;
type Client = Tx | typeof db;
export type CartLines = Record<string, number>;

export interface CheckoutChoice {
  lines: CartLines;
  addressId: string | null;
  delivery: { type: "STANDARD" } | { type: "SCHEDULED"; slotId: string; date: string };
  couponCode: string | null;
  method: PayMethod;
  /** COD only: how the advance is paid */
  advanceFrom: "WALLET" | "ONLINE";
  /** Use reward points (Phase 8). As many as the items value allows. */
  usePoints?: boolean;
}

export interface CheckoutProblems { cart?: string; address?: string; delivery?: string; coupon?: string; payment?: string }

export interface Serviceability {
  /** NOT_CONFIGURED = the admin has not added any delivery PIN codes yet */
  mode: "NOT_CONFIGURED" | "LISTED";
  serviceable: boolean;
  message: string;
  estimate: string | null;
  codAvailable: boolean;
  area: { pin: string; area: string; deliveryFee: number | null; freeDeliveryAbove: number | null; minOrderValue: number | null } | null;
}

export interface PayOptionState { available: boolean; reason: string | null }

export interface CheckoutEvaluation {
  items: BillItem[];
  itemIssues: { productId: string; message: string }[];
  bill: Bill;
  address: (AddressFields & { id: string }) | null;
  serviceability: Serviceability | null;
  slots: SlotDay[];
  slot: { id: string; date: string; label: string; fee: number } | null;
  /** discount = what the coupon saves (for FREE_DELIVERY: the delivery charge). auto = an automatic offer (no code typed). */
  coupon: { id: string; code: string; discount: number; usageLimit: number | null; auto: boolean; freeDelivery: boolean; categoryId: string | null; description: string } | null;
  walletBalance: number;
  /** Reward points: what the customer has, and what this order would use / uses. */
  loyalty: { enabled: boolean; available: number; perRupee: number; canSave: number; using: number };
  payment: { ONLINE: PayOptionState & { test: boolean }; WALLET: PayOptionState; COD: PayOptionState & { advancePercent: number; advanceFrom: { ONLINE: boolean; WALLET: boolean } } };
  /** true when the online gateway takes money at checkout (ONLINE, or the COD advance paid online) */
  needsGateway: boolean;
  problems: CheckoutProblems;
}

const UNAVAILABLE = "Some items in your cart are no longer available. Please check your cart.";

/** Reads the cart products from the database and checks each one can be bought in that quantity. */
export async function loadCartItems(lines: CartLines, client: Client = db) {
  const issues: { productId: string; message: string }[] = [];
  const ids = Object.keys(lines ?? {}).filter((id) => Number.isInteger(lines[id]) && lines[id] > 0);
  const items: BillItem[] = [];
  const mrp = new Map<string, number>();
  if (ids.length === 0) return { items, issues, mrp, empty: true };
  if (ids.length > MAX_CART_LINES) issues.push({ productId: "", message: `Please order at most ${MAX_CART_LINES} different items at a time.` });

  const products = await client.product.findMany({
    where: { id: { in: ids.slice(0, MAX_CART_LINES) } },
    include: { farmer: { select: { approved: true, blocked: true } }, categoryRef: { select: { status: true } } },
  });
  for (const id of ids.slice(0, MAX_CART_LINES)) {
    const p = products.find((x) => x.id === id);
    const qty = lines[id];
    // Must be ON, not deleted, in an ACTIVE category (not "Coming soon"), from an approved farmer…
    if (!p || !p.isActive || p.deletedAt || p.categoryRef.status !== "ACTIVE" || EXCLUDED_CATEGORY_IDS.includes(p.category) || !p.farmer.approved || p.farmer.blocked) { issues.push({ productId: id, message: p ? `${p.name} is no longer available.` : UNAVAILABLE }); continue; }
    // …marked available by the seller (not "Coming soon" or "Temporarily unavailable")…
    if (p.availability !== "AVAILABLE") { issues.push({ productId: id, message: `${p.name} is ${p.availability === "COMING_SOON" ? "coming soon" : "temporarily unavailable"} and can't be ordered yet.` }); continue; }
    // …and in stock.
    if (qty > MAX_QTY_PER_LINE) { issues.push({ productId: id, message: `At most ${MAX_QTY_PER_LINE} of ${p.name} per order.` }); continue; }
    if (qty > p.stock) { issues.push({ productId: id, message: p.stock === 0 ? `${p.name} just sold out.` : `Only ${p.stock} of ${p.name} left.` }); continue; }
    items.push({ productId: p.id, name: p.name, unit: p.unit, price: p.price, qty, farmerId: p.farmerId, category: p.category });
    mrp.set(p.id, p.mrp);
  }
  return { items, issues, mrp, empty: false };
}

/** Can we deliver to this PIN code? Uses the admin's delivery areas (ServiceArea table). */
export async function serviceabilityFor(pin: string, client: Client = db): Promise<Serviceability> {
  const configured = await client.serviceArea.count({ where: { active: true } });
  if (configured === 0) {
    return ACCEPT_ORDERS_WITHOUT_SERVICE_AREAS
      ? { mode: "NOT_CONFIGURED", serviceable: true, estimate: null, codAvailable: true, area: null,
          message: "Our delivery areas are still being set up, so we can't confirm delivery to this PIN code yet. Our team will confirm your order before it is prepared; if we can't deliver, the order is cancelled and refunded." }
      : { mode: "NOT_CONFIGURED", serviceable: false, estimate: null, codAvailable: false, area: null, message: "Delivery areas are not set up yet, so orders can't be placed." };
  }
  const a = await client.serviceArea.findUnique({ where: { pin } });
  if (!a || !a.active) return { mode: "LISTED", serviceable: false, estimate: null, codAvailable: false, area: null, message: `Sorry, we don't deliver to PIN code ${pin} yet.` };
  return {
    mode: "LISTED", serviceable: true, estimate: a.estimate.trim() || null, codAvailable: a.codAvailable,
    area: { pin: a.pin, area: a.area, deliveryFee: a.deliveryFee, freeDeliveryAbove: a.freeDeliveryAbove, minOrderValue: a.minOrderValue },
    message: `We deliver to ${a.area ? `${a.area} (${a.pin})` : a.pin}.`,
  };
}

/** Bookable delivery slots for the next few days, with the number of checkouts already in each. */
export async function slotDays(client: Client = db, now = new Date()): Promise<{ days: SlotDay[]; rows: Awaited<ReturnType<typeof db.deliverySlot.findMany>> }> {
  const rows = await client.deliverySlot.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { startTime: "asc" }] });
  if (rows.length === 0) return { days: [], rows };
  const booked = await client.order.findMany({
    where: { slotId: { in: rows.map((r) => r.id) }, status: { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } },
    select: { slotId: true, slotDate: true, groupId: true },
  });
  const counts = new Map<string, Set<string>>();
  for (const b of booked) {
    const k = `${b.slotId}|${b.slotDate}`;
    counts.set(k, (counts.get(k) ?? new Set()).add(b.groupId));
  }
  const days = slotCalendar(rows, now.getTime(), { days: SLOT_BOOKING_DAYS, offsetMinutes: STORE_UTC_OFFSET_MINUTES, booked: (id, date) => counts.get(`${id}|${date}`)?.size ?? 0 });
  return { days, rows };
}

/** Looks at the whole checkout. Never throws for customer mistakes – they come back in `problems`. */
export async function evaluateCheckout(client: Client, userId: string, choice: CheckoutChoice, now = new Date()): Promise<CheckoutEvaluation> {
  const problems: CheckoutProblems = {};
  const user = await client.user.findUnique({ where: { id: userId }, select: { walletBalance: true, blocked: true } });
  if (!user || user.blocked) throw new Error("Please log in again.");

  // 1. Cart (and the owner's "pause new orders" switch)
  const { items, issues, mrp, empty } = await loadCartItems(choice.lines, client);
  const paused = await ordersPaused(client);
  if (paused) problems.cart = paused;
  else if (empty) problems.cart = "Your cart is empty.";
  else if (issues.length) problems.cart = issues[0].message;
  else if (items.length === 0) problems.cart = UNAVAILABLE;
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);

  // 2. Address (must be one of this customer's saved addresses)
  let address: CheckoutEvaluation["address"] = null;
  let serviceability: Serviceability | null = null;
  if (!choice.addressId) problems.address = "Choose a delivery address.";
  else {
    const a = await client.address.findFirst({ where: { id: choice.addressId, userId } });
    if (!a) problems.address = "That address was not found. Please choose another one.";
    else {
      address = { id: a.id, label: a.label, name: a.name, phone: a.phone, house: a.house, street: a.street, area: a.area, landmark: a.landmark, city: a.city, state: a.state, pin: a.pin, instructions: a.instructions };
      serviceability = await serviceabilityFor(a.pin, client);
      if (!serviceability.serviceable) problems.address = serviceability.message;
      else if (serviceability.area?.minOrderValue && subtotal > 0 && subtotal < serviceability.area.minOrderValue) {
        problems.cart = problems.cart ?? `The minimum order for your area is ${rupees(serviceability.area.minOrderValue)}. Add ${rupees(serviceability.area.minOrderValue - subtotal)} more.`;
      }
    }
  }

  // 3. Delivery option
  const { days, rows: slotRows } = await slotDays(client, now);
  let slot: CheckoutEvaluation["slot"] = null;
  if (choice.delivery.type === "SCHEDULED") {
    const { slotId, date } = choice.delivery;
    const opt = days.find((d) => d.date === date)?.slots.find((s) => s.slotId === slotId);
    const row = slotRows.find((r) => r.id === slotId);
    if (!opt || !row) problems.delivery = "That delivery slot is no longer offered. Please choose another.";
    else if (!opt.available) problems.delivery = opt.reason === "Full" ? "That delivery slot just filled up. Please choose another." : "Booking for that slot has closed. Please choose another.";
    else slot = { id: row.id, date, label: `${new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · ${slotText(row)}`, fee: row.fee };
  }

  // 4. Coupon – a code the customer typed, or else the best automatic offer (one per order)
  let coupon: CheckoutEvaluation["coupon"] = null;
  let discount = 0;
  const needsHistory = async () => client.order.count({ where: { customerId: userId, status: { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } } });
  let previousOrders: number | null = await needsHistory();
  const firstOrder = previousOrders === 0 && (await activeBookings(client, userId)) === 0;
  const baseFee = deliveryFeeFor(subtotal, serviceability?.area, firstOrder);
  const tryCoupon = async (c: Awaited<ReturnType<typeof client.coupon.findUnique>>) => {
    if (!c) return evaluateCoupon(null, { subtotal, now, usedByCustomer: 0 });
    const usedByCustomer = await client.couponRedemption.count({ where: { couponId: c.id, userId, releasedAt: null } });
    if (c.firstOrderOnly && previousOrders === null) previousOrders = await needsHistory();
    const categorySubtotal = c.categoryId ? items.filter((i) => i.category === c.categoryId).reduce((t, i) => t + i.price * i.qty, 0) : undefined;
    const categoryName = c.categoryId ? (await client.category.findUnique({ where: { id: c.categoryId }, select: { name: true } }))?.name : undefined;
    return evaluateCoupon(c, { subtotal, now, usedByCustomer, previousOrders: previousOrders ?? 0, categorySubtotal, categoryName, deliveryFee: baseFee });
  };
  const asCoupon = (c: NonNullable<Awaited<ReturnType<typeof client.coupon.findUnique>>>, r: { discount: number; freeDelivery?: boolean }, auto: boolean) =>
    ({ id: c.id, code: c.code, discount: r.discount, usageLimit: c.usageLimit, auto, freeDelivery: !!r.freeDelivery, categoryId: c.categoryId, description: c.description });
  if (choice.couponCode) {
    const code = normaliseCouponCode(choice.couponCode);
    const c = isCouponCode(code) ? await client.coupon.findUnique({ where: { code } }) : null;
    const r = await tryCoupon(c);
    if (r.ok && c) coupon = asCoupon(c, r, false);
    else if (!r.ok) problems.coupon = r.error;
  } else if (items.length) {
    // Automatic offers (no code): the one that saves the most. Offers that don't fit this cart are simply skipped.
    const offers = await client.coupon.findMany({ where: { autoApply: true, active: true }, take: 20, orderBy: { createdAt: "asc" } });
    const fits: NonNullable<CheckoutEvaluation["coupon"]>[] = [];
    for (const c of offers) { const r = await tryCoupon(c); if (r.ok) fits.push(asCoupon(c, r, true)); }
    coupon = bestOffer(fits);
  }
  if (coupon && !coupon.freeDelivery) discount = coupon.discount;

  // 4b. Reward points (Phase 8): only what the customer really has (unexpired), only on items after the coupon
  const rules = await getLoyaltyRules(client);
  const available = rules.enabled ? await availablePoints(client, userId, now) : 0;
  const plan = redeemPlan(available, Math.max(0, subtotal - discount), rules);
  const points = choice.usePoints && plan.rupees > 0 ? { rupees: plan.rupees, perRupee: rules.pointsPerRupee } : undefined;

  // 5. The bill (always from database prices)
  const bill = computeBill(items, {
    points,
    method: choice.method,
    codAdvancePercent: COD_ADVANCE_PERCENT,
    discount,
    couponCode: coupon?.code ?? null,
    couponCategory: coupon?.categoryId ?? null,
    freeDeliveryBy: coupon?.freeDelivery ? coupon.code : null,
    deliveryFee: coupon?.freeDelivery ? 0 : baseFee,
    slotFee: slot?.fee ?? 0,
    extraCharges: EXTRA_CHARGES,
    tax: TAX_RULES,
    mrpOf: (id) => mrp.get(id),
  });

  // 6. Payment options
  const balance = user.walletBalance;
  const online = onlinePaymentStatus();
  const codAdvance = computeBill(items, { method: "COD", codAdvancePercent: COD_ADVANCE_PERCENT, discount, points, couponCategory: coupon?.categoryId ?? null, deliveryFee: coupon?.freeDelivery ? 0 : baseFee, slotFee: slot?.fee ?? 0, extraCharges: EXTRA_CHARGES, tax: TAX_RULES }).payNow;
  const walletRule = walletRuleProblem(balance, "WALLET_PAYMENT");
  const wallet: PayOptionState = walletRule
    ? { available: false, reason: walletRule }
    : balance < bill.total ? { available: false, reason: `Your wallet has ${rupees(balance)}; this order needs ${rupees(bill.total)}.` } : { available: true, reason: null };
  const advFrom = { ONLINE: online.available, WALLET: !walletRuleProblem(balance, "WALLET_PAYMENT") && balance >= codAdvance };
  const codRule = walletRuleProblem(balance, "COD");
  const cod: PayOptionState = serviceability && !serviceability.codAvailable && serviceability.serviceable
    ? { available: false, reason: "Cash on delivery is not available for your PIN code." }
    : codRule ? { available: false, reason: codRule }
    : COD_ADVANCE_PERCENT > 0 && codAdvance > 0 && !advFrom.ONLINE && !advFrom.WALLET
      ? { available: false, reason: `Cash on delivery needs a ${COD_ADVANCE_PERCENT}% advance (${rupees(codAdvance)}) paid online or from your wallet. ${online.available ? "" : "Online payment is not set up yet, and "}your wallet has ${rupees(balance)}.` }
      : { available: true, reason: null };
  const payment = {
    ONLINE: { available: online.available, test: online.test, reason: online.reason },
    WALLET: wallet,
    COD: { ...cod, advancePercent: COD_ADVANCE_PERCENT, advanceFrom: advFrom },
  };
  const chosen = payment[choice.method];
  if (!chosen) problems.payment = "Choose a payment method.";
  else if (!chosen.available) problems.payment = chosen.reason ?? "This payment method is not available.";
  else if (choice.method === "COD" && bill.payNow > 0 && !advFrom[choice.advanceFrom]) {
    problems.payment = choice.advanceFrom === "WALLET" ? `Your wallet has ${rupees(balance)}; the advance is ${rupees(bill.payNow)}.` : online.reason ?? "Online payment is not available.";
  }
  const needsGateway = bill.payNow > 0 && (choice.method === "ONLINE" || (choice.method === "COD" && choice.advanceFrom === "ONLINE"));

  const loyalty = { enabled: rules.enabled, available, perRupee: rules.pointsPerRupee, canSave: plan.rupees, using: bill.pointsUsed };
  return { items, itemIssues: issues, bill, address, serviceability, slots: days, slot, coupon, walletBalance: balance, loyalty, payment, needsGateway, problems };
}

/** Pre-order bookings that are booked (advance paid) or already became an order – they count as an order for "first order". */
export function activeBookings(client: Client, userId: string) {
  return client.preorderRecord.count({ where: { userId, status: { in: ["ADVANCE_PAID", "CONVERTED"] } } });
}

/** Free delivery is only for a customer's first order (rules.ts). Cancelled orders and bookings don't count. */
export async function isFirstOrder(client: Client, userId: string) {
  const orders = await client.order.count({ where: { customerId: userId, status: { notIn: ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } } });
  return orders === 0 && (await activeBookings(client, userId)) === 0;
}

/** The first problem, in the order the customer fixes them. */
export function firstProblem(p: CheckoutProblems): string | null {
  return p.cart ?? p.address ?? p.delivery ?? p.coupon ?? p.payment ?? null;
}

/** The address as it is copied onto the order. */
export function addressSnapshot(a: AddressFields) {
  return { line: formatAddress(a), json: JSON.stringify(a) };
}
