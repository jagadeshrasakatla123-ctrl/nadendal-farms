import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { notify } from "./notify";
import { addMonths, consumeOldestFirst, loyaltyRulesFrom, pointsEarned, pointsToTakeBack, type LoyaltyRules } from "./loyaltyRules";

// LOYALTY POINTS – DATABASE SIDE (Phase 8, module 3). Rules are in ./loyaltyRules.ts.
// Every change happens inside the caller's database transaction, together with the order / refund it belongs to,
// so points and orders can never get out of step. Two things always hold:
//   User.loyaltyPoints = sum of `points` of all the customer's LoyaltyTransaction lines
//                      = sum of `remaining` of their unexpired lots
// Each order earns once, returns once, and spends once (guarded by conditional updates).

type Tx = Prisma.TransactionClient;
type Client = Tx | typeof db;
const LOT_TYPES = ["EARN", "RETURN", "ADJUST"];

export async function getLoyaltyRules(client: Client = db): Promise<LoyaltyRules> {
  const rows = await client.setting.findMany({ where: { key: { startsWith: "loyalty." } } });
  return loyaltyRulesFrom(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

/** Points the customer can use right now (lots that have not expired). Read-only – safe for previews. */
export async function availablePoints(client: Client, userId: string, now = new Date()): Promise<number> {
  const r = await client.loyaltyTransaction.aggregate({ where: { userId, type: { in: LOT_TYPES }, remaining: { gt: 0 }, expiresAt: { gt: now } }, _sum: { remaining: true } });
  return r._sum.remaining ?? 0;
}

async function addLine(tx: Tx, userId: string, points: number, data: Omit<Prisma.LoyaltyTransactionUncheckedCreateInput, "userId" | "points" | "balanceAfter">) {
  const u = await tx.user.update({ where: { id: userId }, data: { loyaltyPoints: { increment: points } }, select: { loyaltyPoints: true } });
  if (u.loyaltyPoints < 0) throw new Error("Not enough points.");
  return tx.loyaltyTransaction.create({ data: { userId, points, balanceAfter: u.loyaltyPoints, ...data } });
}

/** Expires this customer's lots that are past their date (called before points are used or shown). */
export async function expireDue(tx: Tx, userId: string, now = new Date()) {
  const due = await tx.loyaltyTransaction.findMany({ where: { userId, type: { in: LOT_TYPES }, remaining: { gt: 0 }, expiresAt: { lte: now } } });
  for (const lot of due) {
    const claimed = await tx.loyaltyTransaction.updateMany({ where: { id: lot.id, remaining: lot.remaining }, data: { remaining: 0 } });
    if (claimed.count === 0) continue; // someone else handled it
    await addLine(tx, userId, -lot.remaining, { type: "EXPIRE", note: `${lot.remaining} points expired` });
  }
}

/** Takes points from the oldest-expiring lots. Throws when there aren't enough. Returns the earliest expiry used. */
async function takeFromLots(tx: Tx, userId: string, points: number, now: Date): Promise<Date | null> {
  const lots = await tx.loyaltyTransaction.findMany({ where: { userId, type: { in: LOT_TYPES }, remaining: { gt: 0 }, expiresAt: { gt: now } } });
  const plan = consumeOldestFirst(lots.map((l) => ({ id: l.id, remaining: l.remaining, expiresAt: l.expiresAt!.getTime() })), points);
  if (plan.length === 0 && points > 0) throw new LoyaltyProblem("Your reward points changed a moment ago. Please check your order again.");
  for (const p of plan) {
    const r = await tx.loyaltyTransaction.updateMany({ where: { id: p.id, remaining: { gte: p.take } }, data: { remaining: { decrement: p.take } } });
    if (r.count === 0) throw new LoyaltyProblem("Your reward points changed a moment ago. Please check your order again.");
  }
  const first = lots.find((l) => l.id === plan[0]?.id);
  return first?.expiresAt ?? null;
}

export class LoyaltyProblem extends Error {}

/** Checkout: spend points on a new order group (split across its orders already in the bill). */
export async function spendPoints(tx: Tx, userId: string, points: number, groupId: string, now = new Date()) {
  if (points <= 0) return;
  await expireDue(tx, userId, now);
  const earliest = await takeFromLots(tx, userId, points, now);
  await addLine(tx, userId, -points, { type: "REDEEM", groupId, expiresAt: earliest, note: `Used on order ${groupId}` });
}

/** Cancel: give back the points this order used (once). They keep their old expiry, but at least 30 more days. */
export async function returnPoints(tx: Tx, orderId: string, now = new Date()) {
  const o = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, customerId: true, groupId: true, pointsUsed: true, pointsReturned: true } });
  if (!o || o.pointsUsed <= 0 || o.pointsReturned) return 0;
  const claimed = await tx.order.updateMany({ where: { id: o.id, pointsReturned: false }, data: { pointsReturned: true } });
  if (claimed.count === 0) return 0;
  const used = await tx.loyaltyTransaction.findFirst({ where: { userId: o.customerId, groupId: o.groupId, type: "REDEEM" } });
  const floor = new Date(now.getTime() + 30 * 86_400_000);
  const expiresAt = used?.expiresAt && used.expiresAt > floor ? used.expiresAt : floor;
  await addLine(tx, o.customerId, o.pointsUsed, { type: "RETURN", remaining: o.pointsUsed, expiresAt, orderId: o.id, groupId: o.groupId, note: `Returned – order ${o.groupId} cancelled` });
  return o.pointsUsed;
}

/** Delivered: earn points for the items value after discounts (once per order). */
export async function earnForOrder(tx: Tx, orderId: string, now = new Date()) {
  const rules = await getLoyaltyRules(tx);
  const o = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, customerId: true, groupId: true, subtotal: true, discount: true, pointsEarned: true, status: true } });
  if (!o || o.status !== "DELIVERED" || o.pointsEarned > 0) return 0;
  const pts = pointsEarned(o.subtotal - o.discount, rules);
  if (pts <= 0) return 0;
  const claimed = await tx.order.updateMany({ where: { id: o.id, pointsEarned: 0 }, data: { pointsEarned: pts } });
  if (claimed.count === 0) return 0;
  const expiresAt = addMonths(now, rules.expiryMonths);
  await addLine(tx, o.customerId, pts, { type: "EARN", remaining: pts, expiresAt, orderId: o.id, groupId: o.groupId, note: `Earned on order ${o.groupId}` });
  await notify(tx, o.customerId, { kind: "ORDER_PROGRESS", title: `You earned ${pts} reward points`, body: `Thank you! ${pts} points were added for order ${o.groupId}. They can be used at checkout until ${expiresAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`, link: "/rewards" });
  return pts;
}

/** A refund after delivery takes back the points that money earned (never below zero). */
export async function takeBackForRefund(tx: Tx, orderId: string, refundRupees: number, now = new Date()) {
  const rules = await getLoyaltyRules(tx);
  const o = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, customerId: true, groupId: true, pointsEarned: true, pointsTakenBack: true } });
  if (!o || o.pointsEarned <= 0) return 0;
  await expireDue(tx, o.customerId, now);
  const balance = await availablePoints(tx, o.customerId, now);
  const pts = pointsToTakeBack(refundRupees, o.pointsEarned, o.pointsTakenBack, balance, rules);
  if (pts <= 0) return 0;
  const claimed = await tx.order.updateMany({ where: { id: o.id, pointsTakenBack: o.pointsTakenBack }, data: { pointsTakenBack: o.pointsTakenBack + pts } });
  if (claimed.count === 0) throw new Error("This order changed a moment ago. Please try again.");
  await takeFromLots(tx, o.customerId, pts, now);
  await addLine(tx, o.customerId, -pts, { type: "TAKE_BACK", orderId: o.id, groupId: o.groupId, note: `Refund on order ${o.groupId}` });
  return pts;
}

/** The customer's points page: balance, what expires in the next 30 days, recent history. Expires due lots first. */
export async function pointsSummary(userId: string, now = new Date()) {
  await db.$transaction((tx) => expireDue(tx, userId, now));
  const [user, soon, history, rules] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { loyaltyPoints: true } }),
    db.loyaltyTransaction.findMany({ where: { userId, type: { in: LOT_TYPES }, remaining: { gt: 0 }, expiresAt: { gt: now, lte: new Date(now.getTime() + 30 * 86_400_000) } }, orderBy: { expiresAt: "asc" }, select: { remaining: true, expiresAt: true } }),
    db.loyaltyTransaction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, type: true, points: true, balanceAfter: true, note: true, createdAt: true, expiresAt: true } }),
    getLoyaltyRules(),
  ]);
  return { balance: user?.loyaltyPoints ?? 0, expiringSoon: soon.reduce((s, l) => s + l.remaining, 0), nextExpiry: soon[0]?.expiresAt ?? null, history, rules };
}
