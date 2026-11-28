import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { afterStockChange } from "./stockAlerts";

// INVENTORY – every change to a product's stock goes through these helpers so the stock history
// (InventoryMovement table) always matches the stock number. Each change is ONE database step
// (no "read, then write" gap), so two people can never buy the same last item.
//
// reason: INITIAL (product created) | ORDER (customer bought) | CANCEL (order cancelled, stock back)
//         | RESTOCK (seller added stock) | ADJUST (seller/admin corrected the number)

type Client = Prisma.TransactionClient | typeof db;
export type StockReason = "INITIAL" | "ORDER" | "CANCEL" | "RESTOCK" | "ADJUST";
export interface StockActor { id: string | null; role: string }
const MAX_STOCK = 100_000;

async function log(client: Client, productId: string, change: number, stockAfter: number, reason: StockReason, actor: StockActor, opts: { note?: string; orderId?: string } = {}) {
  if (change === 0 && reason !== "INITIAL") return;
  await client.inventoryMovement.create({
    data: { productId, change, stockAfter, reason, note: opts.note?.slice(0, 200) ?? null, orderId: opts.orderId ?? null, actorId: actor.id, actorRole: actor.role },
  });
  // Phase 8: low-stock alerts and "back in stock" messages, in the same database step as the change.
  if (reason !== "INITIAL") await afterStockChange(client, productId, stockAfter - change, stockAfter);
}

/** Takes `qty` out of stock only if that many are left. Returns false when there is not enough. */
export async function takeStock(client: Client, productId: string, qty: number, actor: StockActor, orderId?: string): Promise<boolean> {
  const r = await client.product.updateMany({ where: { id: productId, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
  if (r.count === 0) return false;
  const p = await client.product.findUnique({ where: { id: productId }, select: { stock: true } });
  await log(client, productId, -qty, p?.stock ?? 0, "ORDER", actor, { orderId });
  return true;
}

/** Puts stock back (cancelled order) or adds new stock (restock). */
export async function returnStock(client: Client, productId: string, qty: number, reason: "CANCEL" | "RESTOCK", actor: StockActor, opts: { note?: string; orderId?: string } = {}) {
  if (qty <= 0) return;
  const p = await client.product.update({ where: { id: productId }, data: { stock: { increment: qty } }, select: { stock: true } });
  await log(client, productId, qty, p.stock, reason, actor, opts);
}

/** Sets the stock to an exact number counted by the seller (records the difference). */
export async function setStock(client: Client, productId: string, newStock: number, actor: StockActor, note?: string, where: Prisma.ProductWhereInput = {}): Promise<boolean> {
  if (!Number.isInteger(newStock) || newStock < 0 || newStock > MAX_STOCK) throw new Error(`Stock must be a whole number from 0 to ${MAX_STOCK.toLocaleString("en-IN")}.`);
  const before = await client.product.findFirst({ where: { AND: [{ id: productId }, where] }, select: { stock: true } });
  if (!before) return false;
  // Only writes if nobody changed the stock in between; otherwise asks to try again.
  const r = await client.product.updateMany({ where: { id: productId, stock: before.stock }, data: { stock: newStock } });
  if (r.count === 0) throw new Error("The stock just changed (maybe an order came in). Please check the number and try again.");
  const change = newStock - before.stock;
  await log(client, productId, change, newStock, change > 0 ? "RESTOCK" : "ADJUST", actor, { note });
  return true;
}

/** First stock record of a new product. */
export async function recordInitialStock(client: Client, productId: string, stock: number, actor: StockActor) {
  await log(client, productId, stock, stock, "INITIAL", actor);
}

/** Stock history for one product, newest first. */
export function stockHistory(productId: string, take = 100) {
  return db.inventoryMovement.findMany({ where: { productId }, orderBy: { createdAt: "desc" }, take: Math.min(Math.max(take, 1), 500) });
}
