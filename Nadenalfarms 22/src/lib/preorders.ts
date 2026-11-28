import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { VISIBLE_PRODUCT } from "./catalog";
import { addressSnapshot, isFirstOrder, serviceabilityFor } from "./checkout";
import { creditWallet, debitWallet, newGroupId } from "./orders";
import { returnStock, takeStock } from "./inventory";
import { notify } from "./notify";
import { logAdmin } from "./staff";
import { createGatewayOrder, onlinePaymentStatus, providerName } from "./payments";
import { initialPaymentStatus } from "./checkoutRules";
import { deliveryFeeFor, PREORDER_ADVANCE_PERCENT, rupees, walletRuleProblem } from "./rules";
import { bookingProblem, HOLDING, PENDING_ADVANCE_MINUTES, preorderQuote, PREORDER_PAY_WITH, type PreorderPayWith } from "./preorderRules";
import type { SessionUser } from "./types";

// PRE-ORDERS – the database side of src/lib/preorderRules.ts (read that file first).
// Money safety:
//   • the advance is taken in the SAME database step that saves the booking (wallet), or the booking waits for a
//     verified online payment (fulfilPayment → markAdvancePaid). A paid advance that can't become a booking goes to the wallet.
//   • cancel / harvest failed: the booking is claimed with one atomic update, so the advance is refunded exactly once.
//   • harvest ready: the booking becomes ONE normal order with the advance already paid and the rest due on delivery.
//     The harvested quantity is added to stock and taken by the order in the same step, so the harvest never competes
//     with the shop's normal stock, and the stock history stays exact.

type Tx = Prisma.TransactionClient;
type Client = Tx | typeof db;
export class PreorderError extends Error {}
const pendingCutoff = () => new Date(Date.now() - PENDING_ADVANCE_MINUTES * 60_000);
const num = (id: string) => `#${id.slice(-6).toUpperCase()}`;

/** Units held by bookings (paid, or online advance started in the last hour), not counting `exceptId`. */
export async function heldUnits(client: Client, productId: string, exceptId?: string) {
  const rows = await client.preorderRecord.findMany({
    where: {
      productId,
      ...(exceptId ? { id: { not: exceptId } } : {}),
      OR: [{ status: "ADVANCE_PAID" }, { status: "ADVANCE_PENDING", createdAt: { gte: pendingCutoff() } }],
    },
    select: { qty: true },
  });
  return rows.reduce((s, r) => s + r.qty, 0);
}

async function productFor(client: Client, productId: string) {
  const p = await client.product.findFirst({ where: { AND: [{ id: productId }, VISIBLE_PRODUCT] } });
  const any = p ?? (await client.product.findUnique({ where: { id: productId } }));
  return { p, any };
}

export interface PreorderQuoteResult {
  product: { id: string; name: string; unit: string; price: number; farmerId: string; preorderAvailableFrom: Date | null };
  qty: number;
  quote: ReturnType<typeof preorderQuote>;
  address: NonNullable<Awaited<ReturnType<typeof db.address.findFirst>>>;
  firstOrder: boolean;
}

/** Checks a booking and works out the money (used for the preview and again when booking). */
export async function quotePreorder(client: Client, user: Pick<SessionUser, "id">, input: { productId: unknown; qty: unknown; addressId: unknown }): Promise<PreorderQuoteResult> {
  const productId = String(input.productId ?? "");
  const { p, any } = await productFor(client, productId);
  const held = any ? await heldUnits(client, productId) : 0;
  const problem = bookingProblem(
    any ? { preorderEnabled: any.preorderEnabled, isActive: any.isActive, deletedAt: any.deletedAt, preorderLimit: any.preorderLimit, farmerApproved: !!p, categoryOk: !!p } : null,
    input.qty, held,
  );
  if (problem || !p) throw new PreorderError(problem ?? "This product is not available for pre-order.");
  const qty = Number(input.qty);
  const address = await client.address.findFirst({ where: { id: String(input.addressId ?? ""), userId: user.id } });
  if (!address) throw new PreorderError("Choose one of your saved delivery addresses.");
  const area = await serviceabilityFor(address.pin, client);
  if (!area.serviceable) throw new PreorderError(area.message ?? "We don't deliver to this PIN code yet.");
  const firstOrder = await isFirstOrder(client, user.id);
  const deliveryFee = deliveryFeeFor(p.price * qty, area.area, firstOrder);
  return {
    product: { id: p.id, name: p.name, unit: p.unit, price: p.price, farmerId: p.farmerId, preorderAvailableFrom: p.preorderAvailableFrom },
    qty, quote: preorderQuote(p.price, qty, deliveryFee, PREORDER_ADVANCE_PERCENT), address, firstOrder,
  };
}

function bookingData(userId: string, q: PreorderQuoteResult, payWith: PreorderPayWith, status: string) {
  const snap = addressSnapshot(q.address);
  return {
    userId, productId: q.product.id, qty: q.qty, unitPrice: q.product.price, total: q.quote.total,
    advanceAmount: q.quote.advance, remainingAmount: q.quote.remaining, deliveryFee: q.quote.deliveryFee,
    expectedAvailableAt: q.product.preorderAvailableFrom, status, payWith,
    customerName: q.address.name, address: snap.line, addressJson: snap.json, pin: q.address.pin, phone: q.address.phone, instructions: q.address.instructions,
  };
}

async function notifyBooked(tx: Tx, rec: { id: string; userId: string; qty: number; advanceAmount: number; remainingAmount: number }, product: { name: string; unit: string; farmerId: string }) {
  await notify(tx, rec.userId, {
    kind: "ORDER_PLACED", title: "Pre-order booked",
    body: `You booked ${rec.qty} × ${product.name} (${product.unit}). Advance paid: ${rupees(rec.advanceAmount)}. You pay the remaining ${rupees(rec.remainingAmount)} on delivery, after the harvest.`,
    link: "/preorders",
  });
  await notify(tx, product.farmerId, { kind: "NEW_ORDER", title: "New pre-order booking", body: `${rec.qty} × ${product.name} (${product.unit}) booked for your coming harvest.`, link: "/farmer" });
}

export type BookResult = { kind: "BOOKED"; id: string } | { kind: "PAY"; id: string; gatewayOrderId: string; amount: number };

/** The customer books. Wallet: paid and booked at once. Online: booked after the payment is verified. */
export async function bookPreorder(user: SessionUser, input: { productId: unknown; qty: unknown; addressId: unknown; payWith: unknown }): Promise<BookResult> {
  const payWith = String(input.payWith ?? "") as PreorderPayWith;
  if (!PREORDER_PAY_WITH.includes(payWith)) throw new PreorderError("Choose how to pay the advance.");
  if (user.role !== "CUSTOMER") throw new PreorderError("Pre-orders are for customer accounts.");
  const fresh = await db.user.findUnique({ where: { id: user.id }, select: { walletBalance: true } });
  const ruleProblem = walletRuleProblem(fresh?.walletBalance ?? 0, "PREORDER"); // the owner's optional wallet rule (rules.ts)
  if (ruleProblem) throw new PreorderError(ruleProblem);

  if (payWith === "WALLET") {
    return db.$transaction(async (tx) => {
      const q = await quotePreorder(tx, user, input); // checked again inside the step that takes the money
      const rec = await tx.preorderRecord.create({ data: bookingData(user.id, q, "WALLET", "ADVANCE_PAID") });
      await debitWallet(tx, user.id, q.quote.advance, `Pre-order advance: ${q.qty} × ${q.product.name}`, rec.id).catch((e) => {
        throw new PreorderError(e instanceof Error && /wallet/i.test(e.message) ? `Your wallet doesn't have enough for the ${rupees(q.quote.advance)} advance. Add money or pay online.` : "Could not take the advance.");
      });
      await notifyBooked(tx, rec, q.product);
      return { kind: "BOOKED" as const, id: rec.id };
    });
  }

  const online = onlinePaymentStatus();
  if (!online.available) throw new PreorderError(online.reason ?? "Online payment is not available. Please pay the advance from your wallet.");
  const { rec, q } = await db.$transaction(async (tx) => {
    const quote = await quotePreorder(tx, user, input);
    return { rec: await tx.preorderRecord.create({ data: bookingData(user.id, quote, "ONLINE", "ADVANCE_PENDING") }), q: quote };
  });
  try {
    const gatewayOrderId = await createGatewayOrder(q.quote.advance, `preorder_${rec.id}`, { purpose: "PREORDER", userId: user.id });
    await db.$transaction(async (tx) => {
      await tx.payment.create({ data: { userId: user.id, purpose: "PREORDER", provider: providerName(), amount: q.quote.advance, gatewayOrderId, payload: JSON.stringify({ preorderId: rec.id }) } });
      await tx.preorderRecord.update({ where: { id: rec.id }, data: { advancePaymentId: gatewayOrderId } });
    });
    return { kind: "PAY", id: rec.id, gatewayOrderId, amount: q.quote.advance };
  } catch (e) {
    // No money was taken: the booking simply doesn't go ahead.
    await db.preorderRecord.updateMany({ where: { id: rec.id, status: "ADVANCE_PENDING" }, data: { status: "CANCELLED", cancelReason: "Online payment could not be started", cancelledAt: new Date() } });
    throw e;
  }
}

/**
 * Called by fulfilPayment once an online advance is verified (inside its own step). The booking goes ahead if it is
 * still waiting and the harvest still has room; otherwise the advance goes back to the wallet in full.
 */
export async function markAdvancePaid(tx: Tx, payment: { id: string; userId: string; amount: number; gatewayOrderId: string; payload: string }) {
  let preorderId = "";
  try { preorderId = String((JSON.parse(payment.payload) as { preorderId?: string }).preorderId ?? ""); } catch { /* broken payload → refund */ }
  const rec = preorderId ? await tx.preorderRecord.findFirst({ where: { id: preorderId, userId: payment.userId }, include: { product: true } }) : null;
  let why: string | null = null;
  if (!rec) why = "the booking was not found";
  else if (rec.status !== "ADVANCE_PENDING") why = rec.status === "CANCELLED" ? "the booking had been cancelled" : "the booking was already paid";
  else if (rec.advanceAmount !== payment.amount) why = "the amount did not match";
  else if (!rec.product.preorderEnabled || rec.product.deletedAt) why = "pre-orders for this product closed";
  else if (rec.product.preorderLimit !== null && (await heldUnits(tx, rec.productId, rec.id)) + rec.qty > rec.product.preorderLimit) why = "the harvest was fully booked while you were paying";
  if (rec && !why) {
    const claimed = await tx.preorderRecord.updateMany({ where: { id: rec.id, status: "ADVANCE_PENDING" }, data: { status: "ADVANCE_PAID" } });
    if (claimed.count === 1) {
      await notifyBooked(tx, rec, rec.product);
      return { booked: true as const, id: rec.id };
    }
    why = "the booking changed while you were paying";
  }
  await creditWallet(tx, payment.userId, payment.amount, "REFUND", `Pre-order advance refunded (${why})`, payment.gatewayOrderId);
  await tx.payment.update({ where: { id: payment.id }, data: { status: "REFUNDED_TO_WALLET", failureReason: `Pre-order: ${why}`.slice(0, 300) } });
  if (rec && rec.status === "ADVANCE_PENDING") await tx.preorderRecord.updateMany({ where: { id: rec.id, status: "ADVANCE_PENDING" }, data: { status: "CANCELLED", cancelReason: why, cancelledAt: new Date(), refundedAmount: payment.amount } });
  await notify(tx, payment.userId, { kind: "REFUND", title: "Pre-order advance refunded to your wallet", body: `Your payment of ${rupees(payment.amount)} went through, but the pre-order could not be booked (${why}). The full amount has been added to your Nadendla wallet.`, link: "/wallet" });
  return { booked: false as const, why: why ?? "" };
}

export type PreorderActor = { id: string; name: string; role: string };
/** Who may touch which bookings: the customer their own, a farmer their products', the team all. */
export function scopeFor(actor: PreorderActor): Prisma.PreorderRecordWhereInput {
  if (actor.role === "CUSTOMER") return { userId: actor.id };
  if (actor.role === "FARMER") return { product: { farmerId: actor.id } };
  return {};
}

/** Cancel a booking (customer, or "harvest failed" by the farmer / team). The full advance goes to the wallet. */
export async function cancelPreorder(id: string, actor: PreorderActor, reason: string) {
  return db.$transaction(async (tx) => {
    const rec = await tx.preorderRecord.findFirst({ where: { AND: [{ id }, scopeFor(actor)] }, include: { product: { select: { name: true, unit: true, farmerId: true } } } });
    if (!rec) throw new PreorderError("Booking not found.");
    if (rec.status !== "ADVANCE_PAID") throw new PreorderError(rec.status === "CONVERTED" ? "This booking is already an order – cancel the order instead." : "This booking can't be cancelled now.");
    const why = reason.trim().slice(0, 200) || (actor.role === "CUSTOMER" ? "Cancelled by the customer" : "Harvest not available");
    const claimed = await tx.preorderRecord.updateMany({ where: { id: rec.id, status: "ADVANCE_PAID" }, data: { status: "CANCELLED", cancelReason: why, cancelledAt: new Date(), refundedAmount: rec.advanceAmount } });
    if (claimed.count === 0) throw new PreorderError("This booking just changed. Please refresh.");
    await creditWallet(tx, rec.userId, rec.advanceAmount, "REFUND", `Pre-order cancelled: ${rec.qty} × ${rec.product.name}`, rec.id);
    await notify(tx, rec.userId, {
      kind: "REFUND", title: "Pre-order cancelled – advance refunded",
      body: `Your pre-order of ${rec.qty} × ${rec.product.name} was cancelled (${why}). The full advance of ${rupees(rec.advanceAmount)} is back in your Nadendla wallet.`,
      link: "/wallet",
    });
    if (actor.role === "CUSTOMER") await notify(tx, rec.product.farmerId, { kind: "ORDER_PROGRESS", title: "Pre-order cancelled", body: `A customer cancelled their booking of ${rec.qty} × ${rec.product.name}.`, link: "/farmer" });
    if (actor.role === "ADMIN" || actor.role === "STAFF") await logAdmin(tx, actor, "preorder.cancel", rec.id, `${rec.qty} × ${rec.product.name}: ${why}`);
    return { refunded: rec.advanceAmount };
  });
}

/** Harvest ready: the booking becomes a normal order (advance already paid, the rest due on delivery). */
export async function convertPreorder(id: string, actor: PreorderActor) {
  return db.$transaction(async (tx) => {
    const rec = await tx.preorderRecord.findFirst({ where: { AND: [{ id }, scopeFor(actor)] }, include: { product: true } });
    if (!rec || actor.role === "CUSTOMER") throw new PreorderError("Booking not found.");
    if (rec.status !== "ADVANCE_PAID") throw new PreorderError("Only paid bookings can become orders.");
    const claimed = await tx.preorderRecord.updateMany({ where: { id: rec.id, status: "ADVANCE_PAID" }, data: { status: "CONVERTED", convertedAt: new Date() } });
    if (claimed.count === 0) throw new PreorderError("This booking just changed. Please refresh.");
    const groupId = newGroupId();
    const items = rec.unitPrice * rec.qty;
    const lines = [{ label: "Items total", amount: items }, { label: "Delivery charge", amount: rec.deliveryFee }];
    const who = actor.role === "FARMER" ? "FARMER" : "ADMIN";
    const order = await tx.order.create({
      data: {
        groupId, customerId: rec.userId, farmerId: rec.product.farmerId,
        paymentMethod: "COD", paymentStatus: initialPaymentStatus("COD", rec.advanceAmount, rec.total),
        subtotal: items, discount: 0, deliveryFee: rec.deliveryFee, otherCharges: 0, taxTotal: 0, chargesJson: JSON.stringify(lines),
        total: rec.total, amountPaid: rec.advanceAmount, balanceDue: rec.remainingAmount,
        customerName: rec.customerName, address: rec.address, addressJson: rec.addressJson, pin: rec.pin, phone: rec.phone, instructions: rec.instructions,
        deliveryType: "STANDARD",
        items: { create: [{ productId: rec.productId, name: rec.product.name, unit: rec.product.unit, price: rec.unitPrice, qty: rec.qty }] },
        events: { create: { status: "PLACED", actorId: actor.id, actorRole: who, note: `From a pre-order booked on ${rec.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}. Advance ${rupees(rec.advanceAmount)} paid; ${rupees(rec.remainingAmount)} to pay on delivery.` } },
      },
    });
    // The harvest for this booking is added to stock and taken by the order in the same step.
    const stockActor = { id: actor.id, role: who };
    await returnStock(tx, rec.productId, rec.qty, "RESTOCK", stockActor, { note: `Harvest for pre-order ${num(rec.id)}` });
    if (!(await takeStock(tx, rec.productId, rec.qty, stockActor, order.id))) throw new PreorderError("Stock changed while creating the order. Please try again.");
    await tx.preorderRecord.update({ where: { id: rec.id }, data: { orderId: order.id } });
    await notify(tx, rec.userId, {
      kind: "ORDER_STATUS", title: "Your pre-order is ready",
      body: `The harvest is in! Your pre-order of ${rec.qty} × ${rec.product.name} is now order ${num(order.id)} (${groupId}). Pay the remaining ${rupees(rec.remainingAmount)} on delivery.`,
      link: `/orders/${order.id}`,
    });
    if (who === "ADMIN") {
      await notify(tx, rec.product.farmerId, { kind: "NEW_ORDER", title: `New order ${num(order.id)} (pre-order)`, body: `A pre-order became an order (${rupees(rec.total)}). Please accept it.`, link: "/farmer" });
      await logAdmin(tx, actor, "preorder.convert", rec.id, `→ order ${order.id}`);
    }
    return { orderId: order.id, groupId };
  });
}

/** Do one action for every paid booking of a product. Each booking is its own step; failures are listed. */
export async function forAllBookings(productId: string, actor: PreorderActor, action: "convert" | "cancel", reason = "") {
  const recs = await db.preorderRecord.findMany({ where: { AND: [{ productId, status: "ADVANCE_PAID" }, scopeFor(actor)] }, select: { id: true }, orderBy: { createdAt: "asc" } });
  let done = 0; const failed: string[] = [];
  for (const r of recs) {
    try { if (action === "convert") await convertPreorder(r.id, actor); else await cancelPreorder(r.id, actor, reason); done++; }
    catch (e) { failed.push(e instanceof Error ? e.message : "failed"); }
  }
  return { done, failed };
}

/** Bookings that still hold stock (paid, or waiting for the online advance) – for showing how much is left. */
export const holdingWhere = (): Prisma.PreorderRecordWhereInput => ({ OR: [{ status: "ADVANCE_PAID" }, { status: { in: HOLDING.filter((s) => s !== "ADVANCE_PAID") }, createdAt: { gte: pendingCutoff() } }] });
