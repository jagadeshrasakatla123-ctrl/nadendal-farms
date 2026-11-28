// COUPON / OFFER PERFORMANCE (Phase 8, module 4) – plain function over real redemptions and orders, unit tested.
export interface RedemptionRow { couponId: string; userId: string; groupId: string; discount: number; releasedAt: Date | null }
export interface GroupOrderRow { groupId: string; total: number; status: string }
export interface CouponStats { uses: number; customers: number; saved: number; sales: number; cancelled: number }

const CANCELLED = ["CANCELLED", "REFUND_PROCESSING", "REFUNDED"];

/** Per coupon: uses that still count, different customers, money saved by customers, sales of those orders (not cancelled). */
export function couponStats(redemptions: RedemptionRow[], orders: GroupOrderRow[]): Map<string, CouponStats> {
  const byGroup = new Map<string, GroupOrderRow[]>();
  for (const o of orders) byGroup.set(o.groupId, [...(byGroup.get(o.groupId) ?? []), o]);
  const out = new Map<string, CouponStats & { who: Set<string> }>();
  for (const r of redemptions) {
    const s = out.get(r.couponId) ?? { uses: 0, customers: 0, saved: 0, sales: 0, cancelled: 0, who: new Set<string>() };
    if (r.releasedAt) { s.cancelled++; out.set(r.couponId, s); continue; }
    s.uses++;
    s.who.add(r.userId);
    s.saved += r.discount;
    s.sales += (byGroup.get(r.groupId) ?? []).filter((o) => !CANCELLED.includes(o.status)).reduce((t, o) => t + o.total, 0);
    out.set(r.couponId, s);
  }
  return new Map([...out.entries()].map(([id, { who, ...s }]) => [id, { ...s, customers: who.size }]));
}
