// LOYALTY POINTS – RULES (Phase 8, module 3). Plain functions, unit tested in tests/unit/loyalty.test.ts.
//
// STARTING RULES – TO CONFIRM WITH THE CLIENT. The owner can change them in Admin → Settings:
//   • earn 1 point for every ₹100 of items (after discounts), only when the order is DELIVERED
//   • 1 point = ₹1 off (pointsPerRupee = 1)
//   • points expire 12 months after they were earned (the oldest points are used first)
//   • points can pay for items only – never the delivery fee or charges
//   • a cancelled order gives its points back; a refund after delivery takes back the points that money earned

export interface LoyaltyRules {
  enabled: boolean;
  earnPer100: number;     // points earned for every ₹100 of items (0–100)
  pointsPerRupee: number; // how many points make ₹1 off (1–100)
  expiryMonths: number;   // 1–60
}

export const DEFAULT_LOYALTY: LoyaltyRules = { enabled: true, earnPer100: 1, pointsPerRupee: 1, expiryMonths: 12 };

/** Reads the owner's settings (strings from the Setting table); anything missing or broken uses the default. */
export function loyaltyRulesFrom(s: Record<string, string | undefined>): LoyaltyRules {
  const n = (v: string | undefined, min: number, max: number, d: number) => {
    const x = Number(v);
    return v !== undefined && v.trim() !== "" && Number.isInteger(x) && x >= min && x <= max ? x : d;
  };
  return {
    enabled: s["loyalty.enabled"] === undefined ? DEFAULT_LOYALTY.enabled : s["loyalty.enabled"] === "on",
    earnPer100: n(s["loyalty.earnPer100"], 0, 100, DEFAULT_LOYALTY.earnPer100),
    pointsPerRupee: n(s["loyalty.pointsPerRupee"], 1, 100, DEFAULT_LOYALTY.pointsPerRupee),
    expiryMonths: n(s["loyalty.expiryMonths"], 1, 60, DEFAULT_LOYALTY.expiryMonths),
  };
}

/** Checks the owner's form. */
export function checkLoyaltyForm(r: { enabled: unknown; earnPer100: unknown; pointsPerRupee: unknown; expiryMonths: unknown }): { ok: true; value: LoyaltyRules } | { ok: false; error: string } {
  const whole = (v: unknown, min: number, max: number) => { const x = Number(v); return typeof v === "string" && v.trim() !== "" && Number.isInteger(x) && x >= min && x <= max ? x : null; };
  const earn = whole(r.earnPer100, 0, 100), per = whole(r.pointsPerRupee, 1, 100), months = whole(r.expiryMonths, 1, 60);
  if (earn === null) return { ok: false, error: "Points per ₹100 must be a whole number from 0 to 100." };
  if (per === null) return { ok: false, error: "Points for ₹1 off must be a whole number from 1 to 100." };
  if (months === null) return { ok: false, error: "Expiry must be 1 to 60 months." };
  return { ok: true, value: { enabled: r.enabled === "on" || r.enabled === true, earnPer100: earn, pointsPerRupee: per, expiryMonths: months } };
}

/** Points earned by a delivered order: whole points only, from the items value after discounts. */
export const pointsEarned = (itemsValue: number, rules: LoyaltyRules) =>
  rules.enabled && itemsValue > 0 ? Math.floor((itemsValue * rules.earnPer100) / 100) : 0;

/**
 * How many points to use at checkout: as many as the customer has, but never more than the items value left
 * after the coupon. Always a whole number of rupees.
 */
export function redeemPlan(balance: number, itemsAfterCoupon: number, rules: LoyaltyRules): { points: number; rupees: number } {
  if (!rules.enabled || balance <= 0 || itemsAfterCoupon <= 0) return { points: 0, rupees: 0 };
  const rupees = Math.min(Math.floor(balance / rules.pointsPerRupee), itemsAfterCoupon);
  return { points: rupees * rules.pointsPerRupee, rupees };
}

/**
 * A refund after delivery takes back the points that money earned (never more than were earned,
 * never more than the customer still has – the balance can't go below zero).
 */
export function pointsToTakeBack(refundRupees: number, earned: number, alreadyTaken: number, balance: number, rules: LoyaltyRules): number {
  const due = Math.min(Math.floor((Math.max(0, refundRupees) * rules.earnPer100) / 100), earned - alreadyTaken);
  return Math.max(0, Math.min(due, balance));
}

/** Uses points from the lots that expire first. Returns how much to take from each lot. */
export function consumeOldestFirst(lots: { id: string; remaining: number; expiresAt: number }[], points: number): { id: string; take: number }[] {
  const out: { id: string; take: number }[] = [];
  let left = points;
  for (const l of [...lots].sort((a, b) => a.expiresAt - b.expiresAt || a.id.localeCompare(b.id))) {
    if (left <= 0) break;
    const take = Math.min(l.remaining, left);
    if (take > 0) { out.push({ id: l.id, take }); left -= take; }
  }
  return left > 0 ? [] : out; // not enough → nothing (the caller refuses)
}

/** Adds whole months (end-of-month safe: 31 Jan + 1 month = 28/29 Feb). */
export function addMonths(d: Date, months: number): Date {
  const x = new Date(d.getTime());
  const day = x.getUTCDate();
  x.setUTCDate(1);
  x.setUTCMonth(x.getUTCMonth() + months);
  const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(day, last));
  return x;
}
