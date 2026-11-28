"use server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { VISIBLE_PRODUCT } from "@/lib/catalog";
import { allow, MINUTES } from "@/lib/ratelimit";

// "NOTIFY ME WHEN IT'S BACK IN STOCK" (Phase 8, module 5). Customers only, for products that are sold out.
// The message is sent automatically when stock is added (lib/stockAlerts.ts).
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{10,40}$/i.test(v);
const MAX_OPEN = 50;

export async function stockAlertStatus(productId: unknown): Promise<{ signedIn: boolean; waiting: boolean }> {
  const user = await getUser();
  if (!user || !isId(productId)) return { signedIn: !!user, waiting: false };
  const a = await db.stockAlert.findUnique({ where: { userId_productId: { userId: user.id, productId } } });
  return { signedIn: true, waiting: !!a && a.notifiedAt === null };
}

export async function requestStockAlert(productId: unknown): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Please log in first." };
  if (user.role !== "CUSTOMER") return { ok: false, error: "Only customer accounts can ask for stock messages." };
  if (!isId(productId)) return { ok: false, error: "Product not found." };
  if (!(await allow(`stockalert:user:${user.id}`, 20, MINUTES(10)))) return { ok: false, error: "Too many requests. Please wait a few minutes." };
  const p = await db.product.findFirst({ where: { AND: [VISIBLE_PRODUCT, { id: productId }] }, select: { id: true, stock: true, availability: true } });
  if (!p) return { ok: false, error: "Product not found." };
  if (p.availability !== "AVAILABLE") return { ok: false, error: "This product is not sold right now." };
  if (p.stock > 0) return { ok: false, error: "Good news – it's in stock now." };
  const open = await db.stockAlert.count({ where: { userId: user.id, notifiedAt: null } });
  if (open >= MAX_OPEN) return { ok: false, error: `You are already waiting for ${MAX_OPEN} products.` };
  await db.stockAlert.upsert({
    where: { userId_productId: { userId: user.id, productId } },
    create: { userId: user.id, productId },
    update: { notifiedAt: null, createdAt: new Date() },
  });
  return { ok: true, message: "We'll send you a message when it's back in stock." };
}

export async function cancelStockAlert(productId: unknown): Promise<void> {
  const user = await getUser();
  if (!user || !isId(productId)) return;
  await db.stockAlert.deleteMany({ where: { userId: user.id, productId, notifiedAt: null } });
}
