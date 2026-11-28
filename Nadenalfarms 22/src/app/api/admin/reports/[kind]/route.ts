import { db } from "@/lib/db";
import { fail } from "@/lib/api";
import { adminOnly, isResponse } from "@/lib/adminApi";
import { logAdmin } from "@/lib/staff";
import { istDate, salesReport, toCsv } from "@/lib/reports";
import { PAYMENT_LABEL, PAYMENT_STATUS_LABEL, STATUS_LABEL, type OrderStatus, type PaymentStatus } from "@/lib/rules";
import { alertLevel } from "@/lib/stockRules";
import { LOW_STOCK_AT, stockStatus } from "@/lib/productRules";
import { orderNumber } from "@/lib/orderDisplay";

// CSV REPORTS (Phase 10) – for the "Reports & analytics" permission. From real records only.
//   GET /api/admin/reports/orders?date=2026-11-28   one India-time day of orders (daily order report)
//   GET /api/admin/reports/inventory                every product with its stock now (inventory report)
//   GET /api/admin/reports/sales?days=30            orders and sales per day (sales report)
// To protect customers, the order report has the customer's name and PIN code but no phone number or street address
// (those stay in the admin panel). Every download is written to the activity log.
export const dynamic = "force-dynamic";

const IST = "+05:30";
const when = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" });

function csv(name: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const me = await adminOnly(req, false);
  if (isResponse(me)) return me;
  const { kind } = await params;
  const url = new URL(req.url);

  if (kind === "orders") {
    const date = url.searchParams.get("date") ?? istDate(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00${IST}`))) return fail(400, "bad_date", "Use date=YYYY-MM-DD.");
    const from = new Date(`${date}T00:00:00${IST}`), to = new Date(from.getTime() + 86_400_000);
    const orders = await db.order.findMany({
      where: { createdAt: { gte: from, lt: to } },
      orderBy: { createdAt: "asc" },
      include: { items: { select: { name: true, unit: true, qty: true, price: true } }, farmer: { select: { farmName: true, name: true } }, deliveryBoy: { select: { name: true } } },
    });
    const rows = [
      ["Order", "Checkout ID", "Placed", "Status", "Payment", "Payment status", "Farm", "Customer", "PIN", "Items", "Subtotal", "Discount", "Delivery fee", "Other charges", "Tax", "Total", "Paid", "Refunded", "Cash to collect", "Delivery slot", "Delivery partner"],
      ...orders.map((o) => [
        `#${orderNumber(o.id)}`, o.groupId, when(o.createdAt), STATUS_LABEL[o.status as OrderStatus] ?? o.status, PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod,
        PAYMENT_STATUS_LABEL[o.paymentStatus as PaymentStatus] ?? o.paymentStatus, o.farmer.farmName ?? o.farmer.name, o.customerName, o.pin,
        o.items.map((i) => `${i.name} (${i.unit}) × ${i.qty}`).join("; "), o.subtotal, o.discount, o.deliveryFee, o.otherCharges, o.taxTotal, o.total,
        o.amountPaid, o.amountRefunded, o.status === "CANCELLED" ? 0 : o.balanceDue, o.slotLabel ? `${o.slotDate ?? ""} ${o.slotLabel}`.trim() : "", o.deliveryBoy?.name ?? "",
      ]),
    ];
    await logAdmin(db, me, "report.download", "orders", `${date}: ${orders.length} orders`);
    return csv(`nadendla-farms-orders-${date}.csv`, toCsv(rows));
  }

  if (kind === "inventory") {
    const products = await db.product.findMany({
      where: { deletedAt: null },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      include: { farmer: { select: { farmName: true, name: true } }, categoryRef: { select: { name: true } } },
    });
    const rows = [
      ["Product", "SKU", "Category", "Farm", "Unit", "Price", "MRP", "Stock", "Low-stock alert level", "Stock status", "On sale", "Availability"],
      ...products.map((p) => [
        p.name, p.sku ?? "", p.categoryRef?.name ?? p.category, p.farmer.farmName ?? p.farmer.name, p.unit, p.price, p.mrp, p.stock,
        alertLevel(p, LOW_STOCK_AT), stockStatus(p).label, p.isActive ? "Yes" : "No", p.availability,
      ]),
    ];
    await logAdmin(db, me, "report.download", "inventory", `${products.length} products`);
    return csv(`nadendla-farms-inventory-${istDate(new Date())}.csv`, toCsv(rows));
  }

  if (kind === "sales") {
    const days = [7, 30, 90, 365].includes(Number(url.searchParams.get("days"))) ? Number(url.searchParams.get("days")) : 30;
    const orders = await db.order.findMany({
      where: { createdAt: { gte: new Date(Date.now() - days * 86_400_000) } },
      select: { createdAt: true, status: true, paymentMethod: true, total: true, discount: true, deliveryFee: true, amountRefunded: true },
    });
    const r = salesReport(orders.map((o) => ({ ...o, farm: "", items: [] })), days);
    const rows = [["Date", "Orders", "Sales (₹, cancelled orders left out)"], ...r.byDay.map((d) => [d.date, d.orders, d.sales]),
      [], ["Total", r.totals.orders, r.totals.sales], ["Cancelled orders", r.totals.cancelled, ""], ["Refunded (₹)", "", r.totals.refunded]];
    await logAdmin(db, me, "report.download", "sales", `${days} days`);
    return csv(`nadendla-farms-sales-${days}-days-${istDate(new Date())}.csv`, toCsv(rows));
  }

  return fail(404, "not_found", "Unknown report. Use orders, inventory or sales.");
}
