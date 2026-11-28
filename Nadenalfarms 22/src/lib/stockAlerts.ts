import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { notify } from "./notify";
import { alertLevel, stockEvents } from "./stockRules";
import { LOW_STOCK_AT } from "./productRules";

// INVENTORY AUTOMATION (Phase 8, module 5) – runs after EVERY stock change (see lib/inventory.ts), inside the same
// database step as the change itself:
//   • low stock  → one message to the farmer and the owner (not again until stock goes back above the level)
//   • back in stock → a message to every customer who pressed "Notify me", then their request is closed
type Client = Prisma.TransactionClient | typeof db;

export async function afterStockChange(client: Client, productId: string, before: number, after: number) {
  if (before === after) return;
  const p = await client.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, unit: true, slug: true, farmerId: true, lowStockAt: true, lowStockAlertedAt: true, isActive: true, deletedAt: true },
  });
  if (!p) return;
  const level = alertLevel(p, LOW_STOCK_AT);
  const e = stockEvents(before, after, level, p.lowStockAlertedAt !== null);

  if (e.clearAlert) await client.product.updateMany({ where: { id: p.id, lowStockAlertedAt: { not: null } }, data: { lowStockAlertedAt: null } });
  if (e.lowStock && p.isActive && !p.deletedAt) {
    // claim first, so two orders finishing at the same moment send one alert, not two
    const claimed = await client.product.updateMany({ where: { id: p.id, lowStockAlertedAt: null }, data: { lowStockAlertedAt: new Date() } });
    if (claimed.count > 0) {
      const title = after === 0 ? `${p.name} (${p.unit}) is sold out` : `${p.name} (${p.unit}) is running low`;
      const body = after === 0 ? "Customers can't buy it until you add stock." : `Only ${after} left (alert level ${level}). Add stock to keep it on sale.`;
      await notify(client, p.farmerId, { kind: "LOW_STOCK", title, body, link: "/farmer" });
      const owners = await client.user.findMany({ where: { role: "ADMIN", blocked: false }, select: { id: true } });
      for (const o of owners) await notify(client, o.id, { kind: "LOW_STOCK", title, body: `${body} (inventory)`, link: "/admin?tab=inventory&show=low" });
    }
  }
  if (e.backInStock && p.isActive && !p.deletedAt) {
    const waiting = await client.stockAlert.findMany({ where: { productId: p.id, notifiedAt: null }, select: { id: true, userId: true }, take: 5000 });
    for (const w of waiting) {
      const claimed = await client.stockAlert.updateMany({ where: { id: w.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
      if (claimed.count === 0) continue;
      await notify(client, w.userId, { kind: "BACK_IN_STOCK", title: `${p.name} is back in stock`, body: `${p.name} (${p.unit}) can be ordered again – while stock lasts.`, link: `/product/${p.slug}` });
    }
  }
}

/** Products on sale at or below their own alert level (for the admin badges). `outToo` = include sold-out ones. */
export async function lowStockCount(outToo = true): Promise<number> {
  const rows = await db.product.findMany({ where: { isActive: true, deletedAt: null }, select: { stock: true, lowStockAt: true } });
  return rows.filter((p) => p.stock <= alertLevel(p, LOW_STOCK_AT) && (outToo || p.stock > 0)).length;
}

