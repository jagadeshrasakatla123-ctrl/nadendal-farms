// CHECKOUT RULES – the pure calculations behind the cart, checkout and order summary.
// No database and no imports, so the same code runs in the browser, on the server and in the unit
// tests (tests/unit/checkoutRules.test.ts). Settings are passed in by the caller (from src/lib/rules.ts).
//
// The SERVER always recalculates the bill with these functions from database prices before an order is
// saved. Anything the browser shows is only a preview of the server's numbers.

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

// ---------------------------------------------------------------------------
// ADDRESSES
// ---------------------------------------------------------------------------

/** Indian states and union territories (for the address form). */
export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
] as const;

export const ADDRESS_LABELS = ["Home", "Work", "Other"] as const;

export interface AddressFields {
  label: string;
  name: string;
  phone: string;
  house: string;
  street: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pin: string;
  instructions: string;
}
export type AddressErrors = Partial<Record<keyof AddressFields, string>>;

/** Indian PIN code: 6 digits, the first is 1–9. */
export const isIndianPin = (v: unknown) => /^[1-9]\d{5}$/.test(String(v ?? "").trim());

/** Indian mobile: 10 digits starting 6–9 (a leading +91 / 0 is allowed and removed). */
export function cleanMobile(v: unknown): string | null {
  const digits = String(v ?? "").replace(/\D/g, "");
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

const one = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim() : "");

/** Checks every address field. Returns the cleaned address, or the problem with each field. */
export function checkAddressInput(raw: Record<string, unknown> | null | undefined): { ok: true; value: AddressFields } | { ok: false; errors: AddressErrors } {
  const r = raw ?? {};
  const e: AddressErrors = {};
  const label = (ADDRESS_LABELS as readonly string[]).includes(one(r.label)) ? one(r.label) : "Home";
  const name = one(r.name);
  const phone = cleanMobile(r.phone);
  const house = one(r.house), street = one(r.street), area = one(r.area), landmark = one(r.landmark), city = one(r.city);
  const state = one(r.state), pin = one(r.pin);
  const instructions = typeof r.instructions === "string" ? r.instructions.replace(/\s+/g, " ").trim() : "";

  if (name.length < 2 || name.length > 60) e.name = "Enter the name of the person receiving the order.";
  else if (!/^[\p{L} .'-]+$/u.test(name)) e.name = "Use letters only in the name.";
  if (!phone) e.phone = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";
  if (house.length < 1 || house.length > 80) e.house = "Enter the house or flat number.";
  if (street.length < 2 || street.length > 120) e.street = "Enter the street or road.";
  if (area.length < 2 || area.length > 120) e.area = "Enter the area, locality or village.";
  if (landmark.length > 120) e.landmark = "Keep the landmark under 120 letters.";
  if (city.length < 2 || city.length > 60) e.city = "Enter the town or city.";
  if (!(INDIAN_STATES as readonly string[]).includes(state)) e.state = "Choose the state.";
  if (!isIndianPin(pin)) e.pin = "Enter a valid 6-digit PIN code.";
  if (instructions.length > 200) e.instructions = "Keep delivery instructions under 200 letters.";

  if (Object.keys(e).length) return { ok: false, errors: e };
  return { ok: true, value: { label, name, phone: phone!, house, street, area, landmark, city, state, pin, instructions } };
}

/** The address on one line (for lists, the delivery partner and Google Maps). */
export function formatAddress(a: Pick<AddressFields, "house" | "street" | "area" | "landmark" | "city" | "state" | "pin">) {
  return [a.house, a.street, a.area, a.landmark ? `near ${a.landmark}` : "", a.city, `${a.state} - ${a.pin}`].filter(Boolean).join(", ");
}

/** Checks the admin's delivery-area settings. */
export function checkServiceAreaInput(r: Record<string, unknown>): { ok: true; value: { pin: string; area: string; city: string; state: string; active: boolean; deliveryFee: number | null; freeDeliveryAbove: number | null; minOrderValue: number | null; codAvailable: boolean; estimate: string } } | { ok: false; error: string } {
  const pin = one(r.pin);
  if (!isIndianPin(pin)) return { ok: false, error: "pin: a valid 6-digit PIN code." };
  const area = one(r.area).slice(0, 80), city = one(r.city).slice(0, 60), state = one(r.state);
  if (state && !(INDIAN_STATES as readonly string[]).includes(state)) return { ok: false, error: "state: one of the Indian states / union territories (or leave empty)." };
  const n = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100000 ? Number(v) : NaN);
  const deliveryFee = n(r.deliveryFee), freeDeliveryAbove = n(r.freeDeliveryAbove), minOrderValue = n(r.minOrderValue);
  if ([deliveryFee, freeDeliveryAbove, minOrderValue].some((x) => Number.isNaN(x))) return { ok: false, error: "deliveryFee, freeDeliveryAbove, minOrderValue: whole rupees (or empty for the standard rule)." };
  const estimate = one(r.estimate).slice(0, 60);
  return { ok: true, value: { pin, area, city, state, active: r.active === undefined ? true : r.active === true, deliveryFee, freeDeliveryAbove, minOrderValue, codAvailable: r.codAvailable === undefined ? true : r.codAvailable === true, estimate } };
}

// ---------------------------------------------------------------------------
// COUPONS
// ---------------------------------------------------------------------------

export interface CouponRow {
  code: string;
  discountType: string; // PERCENT | FLAT
  value: number;
  maxDiscount: number | null;
  minOrderValue: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  active: boolean;
  firstOrderOnly?: boolean;
  categoryId?: string | null;
  autoApply?: boolean;
}

/** What evaluateCoupon needs to know about this cart and customer. */
export interface CouponContext {
  subtotal: number;
  now: Date;
  usedByCustomer: number;
  previousOrders?: number; // the customer's earlier orders that were not cancelled
  categorySubtotal?: number; // items of the coupon's category (category coupons)
  categoryName?: string;
  deliveryFee?: number; // the delivery charge before any coupon (free-delivery coupons)
}

export const normaliseCouponCode = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);
export const isCouponCode = (v: string) => /^[A-Z0-9][A-Z0-9_-]{2,29}$/.test(v);

/**
 * Is this coupon valid for this cart? Gives the saving in rupees or the reason it can't be used.
 * FREE_DELIVERY coupons save the delivery charge (freeDelivery: true); category coupons count only that category's items.
 */
export function evaluateCoupon(c: CouponRow | null, ctx: CouponContext): { ok: true; discount: number; freeDelivery?: boolean } | { ok: false; error: string } {
  if (!c || !c.active) return { ok: false, error: "This coupon code is not valid." };
  if (c.startsAt && ctx.now < c.startsAt) return { ok: false, error: "This coupon is not active yet." };
  if (c.expiresAt && ctx.now > c.expiresAt) return { ok: false, error: "This coupon has expired." };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { ok: false, error: "This coupon has been fully used." };
  if (c.perCustomerLimit !== null && ctx.usedByCustomer >= c.perCustomerLimit) return { ok: false, error: "You have already used this coupon." };
  if (c.firstOrderOnly && (ctx.previousOrders ?? 0) > 0) return { ok: false, error: "This coupon is for your first order only." };
  // Category coupons: only that category's items count (for the minimum and the discount).
  const base = c.categoryId ? ctx.categorySubtotal ?? 0 : ctx.subtotal;
  if (c.categoryId && base === 0) return { ok: false, error: `This coupon is only for ${ctx.categoryName ?? "some"} items.` };
  if (base < c.minOrderValue) return { ok: false, error: `Add ${c.categoryId ? `${ctx.categoryName ?? ""} items` : "items"} worth ${inr(c.minOrderValue - base)} more to use this coupon (minimum ${inr(c.minOrderValue)}).`.replace("  ", " ") };
  if (c.discountType === "FREE_DELIVERY") {
    const fee = ctx.deliveryFee ?? 0;
    if (fee <= 0) return { ok: false, error: "Delivery is already free for this order." };
    return { ok: true, discount: fee, freeDelivery: true };
  }
  let discount = 0;
  if (c.discountType === "PERCENT") {
    if (!(c.value >= 1 && c.value <= 100)) return { ok: false, error: "This coupon code is not valid." };
    discount = Math.floor((base * c.value) / 100);
    if (c.maxDiscount !== null) discount = Math.min(discount, c.maxDiscount);
  } else if (c.discountType === "FLAT") {
    discount = c.value;
  } else return { ok: false, error: "This coupon code is not valid." };
  discount = Math.max(0, Math.min(discount, base));
  if (discount === 0) return { ok: false, error: "This coupon gives no discount on this cart." };
  return { ok: true, discount };
}

/** Checks the admin's coupon settings. */
export function checkCouponSettings(r: Record<string, unknown>): { ok: true; value: Omit<CouponRow, "usedCount"> & { description: string } } | { ok: false; error: string } {
  const code = normaliseCouponCode(r.code);
  if (!isCouponCode(code)) return { ok: false, error: "Code: 3–30 letters or numbers (A–Z, 0–9, - and _)." };
  const discountType = r.discountType === "PERCENT" || r.discountType === "FLAT" || r.discountType === "FREE_DELIVERY" ? r.discountType : null;
  if (!discountType) return { ok: false, error: "discountType must be PERCENT, FLAT or FREE_DELIVERY." };
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : NaN);
  const value = discountType === "FREE_DELIVERY" ? 0 : num(r.value);
  if (discountType !== "FREE_DELIVERY" && (value === null || Number.isNaN(value) || value < 1 || (discountType === "PERCENT" && value > 100) || value > 100000)) return { ok: false, error: discountType === "PERCENT" ? "value: a percentage from 1 to 100." : "value: rupees off, at least 1." };
  const categoryId = typeof r.categoryId === "string" && r.categoryId.trim() ? r.categoryId.trim() : null;
  if (categoryId && !/^[a-z0-9-]{2,40}$/.test(categoryId)) return { ok: false, error: "Choose a category from the list." };
  const flag = (v: unknown) => v === true || v === "on" || v === "true";
  const maxDiscount = num(r.maxDiscount), minOrderValue = num(r.minOrderValue) ?? 0, usageLimit = num(r.usageLimit);
  const perCustomerLimit = r.perCustomerLimit === undefined ? 1 : num(r.perCustomerLimit);
  for (const [k, v] of Object.entries({ maxDiscount, minOrderValue, usageLimit, perCustomerLimit })) if (Number.isNaN(v)) return { ok: false, error: `${k}: a whole number of 0 or more.` };
  const date = (v: unknown) => (v === null || v === undefined || v === "" ? null : new Date(String(v)));
  const startsAt = date(r.startsAt), expiresAt = date(r.expiresAt);
  if ((startsAt && Number.isNaN(startsAt.getTime())) || (expiresAt && Number.isNaN(expiresAt.getTime()))) return { ok: false, error: "startsAt / expiresAt: use a date like 2026-12-31T23:59:00+05:30." };
  if (startsAt && expiresAt && expiresAt <= startsAt) return { ok: false, error: "expiresAt must be after startsAt." };
  const description = typeof r.description === "string" ? r.description.trim().slice(0, 200) : "";
  if (flag(r.autoApply) && !description) return { ok: false, error: "Automatic offers need a short description – customers see it at checkout." };
  return { ok: true, value: { code, description, discountType, value: value ?? 0, maxDiscount, minOrderValue, startsAt, expiresAt, usageLimit, perCustomerLimit, active: r.active === undefined ? true : r.active === true, firstOrderOnly: flag(r.firstOrderOnly), categoryId, autoApply: flag(r.autoApply) } };
}

/** Automatic offers: the one that saves the customer the most (ties: the code that comes first, so it never flickers). */
export function bestOffer<T extends { code: string; discount: number }>(offers: T[]): T | null {
  return offers.reduce<T | null>((best, o) => (!best || o.discount > best.discount || (o.discount === best.discount && o.code < best.code) ? o : best), null);
}

// ---------------------------------------------------------------------------
// DELIVERY SLOTS
// ---------------------------------------------------------------------------

export interface SlotRow {
  id: string;
  label: string;
  startTime: string; // "07:00"
  endTime: string;
  daysOfWeek: string; // "0,1,2,3,4,5,6"
  cutoffMinutes: number;
  capacity: number | null;
  fee: number;
  active: boolean;
  sortOrder: number;
}
export interface SlotOption { slotId: string; date: string; label: string; fee: number; available: boolean; reason: string | null }
export interface SlotDay { date: string; dayLabel: string; slots: SlotOption[] }

export const isHHMM = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const pad = (n: number) => String(n).padStart(2, "0");
/** "07:00" → "7:00 AM" */
export function time12(hhmm: string) {
  const m = minutesOf(hhmm), h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${pad(mm)} ${h < 12 ? "AM" : "PM"}`;
}
export const slotText = (s: Pick<SlotRow, "label" | "startTime" | "endTime">) => `${s.label} (${time12(s.startTime)} – ${time12(s.endTime)})`;

/** The shop's calendar date ("2026-11-28") and minutes since midnight, for a moment in time. */
export function shopClock(nowMs: number, offsetMinutes: number) {
  const d = new Date(nowMs + offsetMinutes * 60_000);
  return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: d.getUTCDay() };
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), d };
}

/**
 * The bookable slots for the next `days` days (shop time).
 * booked(slotId, date) = how many checkouts already chose it. Slots past their cut-off or full are shown as unavailable.
 */
export function slotCalendar(slots: SlotRow[], nowMs: number, opts: { days: number; offsetMinutes: number; booked: (slotId: string, date: string) => number }): SlotDay[] {
  const clock = shopClock(nowMs, opts.offsetMinutes);
  const live = slots.filter((s) => s.active && isHHMM(s.startTime) && isHHMM(s.endTime)).sort((a, b) => a.sortOrder - b.sortOrder || minutesOf(a.startTime) - minutesOf(b.startTime));
  const out: SlotDay[] = [];
  for (let i = 0; i < opts.days; i++) {
    const day = addDays(clock.date, i);
    const options: SlotOption[] = [];
    for (const s of live) {
      if (!s.daysOfWeek.split(",").map((x) => x.trim()).includes(String(day.weekday))) continue;
      const minutesUntilStart = i * 1440 + minutesOf(s.startTime) - clock.minutes;
      const full = s.capacity !== null && opts.booked(s.id, day.date) >= s.capacity;
      const closed = minutesUntilStart < s.cutoffMinutes;
      options.push({ slotId: s.id, date: day.date, label: slotText(s), fee: s.fee, available: !full && !closed, reason: closed ? "Booking closed" : full ? "Full" : null });
    }
    if (options.length) {
      const dayLabel = i === 0 ? "Today" : i === 1 ? "Tomorrow" : day.d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
      out.push({ date: day.date, dayLabel, slots: options });
    }
  }
  return out;
}

/** Checks the admin's slot settings. */
export function checkSlotSettings(r: Record<string, unknown>): { ok: true; value: Omit<SlotRow, "id"> } | { ok: false; error: string } {
  const label = one(r.label);
  if (label.length < 2 || label.length > 40) return { ok: false, error: "label: 2–40 letters, e.g. Morning." };
  const startTime = one(r.startTime), endTime = one(r.endTime);
  if (!isHHMM(startTime) || !isHHMM(endTime)) return { ok: false, error: "startTime / endTime: 24-hour time like 07:00." };
  if (minutesOf(endTime) <= minutesOf(startTime)) return { ok: false, error: "endTime must be after startTime." };
  const days = r.daysOfWeek === undefined ? "0,1,2,3,4,5,6" : one(r.daysOfWeek);
  const list = days.split(",").map((x) => x.trim());
  if (!list.length || !list.every((x) => /^[0-6]$/.test(x)) || new Set(list).size !== list.length) return { ok: false, error: "daysOfWeek: numbers 0 (Sunday) to 6 (Saturday), e.g. 1,2,3,4,5,6." };
  const n = (v: unknown, dflt: number | null) => (v === undefined || v === null || v === "" ? dflt : Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : NaN);
  const cutoffMinutes = n(r.cutoffMinutes, 180), capacity = n(r.capacity, null), fee = n(r.fee, 0), sortOrder = n(r.sortOrder, 0);
  if ([cutoffMinutes, fee, sortOrder].some((x) => x === null || Number.isNaN(x)) || Number.isNaN(capacity)) return { ok: false, error: "cutoffMinutes, capacity, fee, sortOrder: whole numbers of 0 or more." };
  if (capacity === 0) return { ok: false, error: "capacity: at least 1 (or leave empty for no limit)." };
  if (fee! > 1000) return { ok: false, error: "fee: at most ₹1,000." };
  return { ok: true, value: { label, startTime, endTime, daysOfWeek: [...list].sort().join(","), cutoffMinutes: cutoffMinutes!, capacity: capacity as number | null, fee: fee!, active: r.active === undefined ? true : r.active === true, sortOrder: sortOrder! } };
}

// ---------------------------------------------------------------------------
// THE BILL
// ---------------------------------------------------------------------------

export type PayMethod = "ONLINE" | "WALLET" | "COD";

export interface BillItem { productId: string; name: string; unit: string; price: number; qty: number; farmerId: string; category: string }
export interface BillLine { id: string; label: string; amount: number; note?: string } // amount < 0 = discount
export interface BillOrder {
  farmerId: string;
  items: BillItem[];
  subtotal: number;
  discount: number; // coupon + reward points
  pointsDiscount: number; // ₹ of `discount` paid with reward points
  pointsUsed: number; // reward points spent on this order
  deliveryFee: number;
  otherCharges: number;
  taxTotal: number;
  total: number;
  payNow: number; // charged at checkout
  balanceDue: number; // cash at the door (COD only)
}
export interface Bill {
  orders: BillOrder[];
  lines: BillLine[]; // the order summary, in display order
  subtotal: number;
  mrpTotal: number;
  discount: number;
  pointsDiscount: number;
  pointsUsed: number;
  deliveryFee: number;
  otherCharges: number;
  taxTotal: number;
  taxIncluded: number; // tax already inside the prices (shown, not added)
  total: number;
  payNow: number;
  balanceDue: number;
}

export interface BillSettings {
  method: PayMethod;
  codAdvancePercent: number;
  discount: number; // coupon discount for the whole cart (already checked with evaluateCoupon)
  couponCode?: string | null;
  /** Category coupon: the discount is shared only across orders with items of this category. */
  couponCategory?: string | null;
  /** Free-delivery coupon code (the delivery fee passed in is already 0). */
  freeDeliveryBy?: string | null;
  /** Reward points to use (Phase 8): ₹ off and how many points that costs. Capped at the items value after the coupon. */
  points?: { rupees: number; perRupee: number };
  deliveryFee: number; // standard fee for this address (0 when free)
  slotFee: number; // extra for a scheduled slot
  extraCharges: { id: string; label: string; amount: number; whenBelow?: number }[];
  tax: { pricesIncludeTax: boolean; ratesByCategory: Record<string, number> };
  mrpOf?: (productId: string) => number | undefined;
}

/** Splits `amount` across `weights` in whole rupees (largest remainder), so the parts always add up exactly. */
export function allocate(amount: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (amount <= 0 || sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / sum);
  const out = raw.map(Math.floor);
  let left = amount - out.reduce((s, x) => s + x, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) { if (left <= 0) break; out[i]++; left--; }
  return out;
}

/** The charges from EXTRA_CHARGES that apply to this items total. */
export function extraChargesFor(subtotal: number, charges: BillSettings["extraCharges"]) {
  return charges.filter((c) => c.amount > 0 && (c.whenBelow === undefined || subtotal < c.whenBelow));
}

/**
 * Works out the whole bill. One order per farmer (each farmer harvests and packs separately).
 * The delivery fee, slot charge and other charges are kept on the FIRST order; the coupon discount is
 * shared across the orders in proportion to their value, so a cancelled part refunds the right amount.
 */
export function computeBill(items: BillItem[], s: BillSettings): Bill {
  const byFarmer = new Map<string, BillItem[]>();
  for (const it of items) byFarmer.set(it.farmerId, [...(byFarmer.get(it.farmerId) ?? []), it]);
  const groups = [...byFarmer.entries()];
  const subtotals = groups.map(([, its]) => its.reduce((t, i) => t + i.price * i.qty, 0));
  const subtotal = subtotals.reduce((t, x) => t + x, 0);
  const discount = Math.max(0, Math.min(Math.floor(s.discount), subtotal));
  const couponWeights = s.couponCategory ? groups.map(([, its]) => its.filter((i) => i.category === s.couponCategory).reduce((t, i) => t + i.price * i.qty, 0)) : subtotals;
  const coupons = allocate(discount, couponWeights.some((w) => w > 0) ? couponWeights : subtotals);
  // Reward points pay for items only (after the coupon), shared across the orders like the coupon.
  const pointsRupees = Math.max(0, Math.min(Math.floor(s.points?.rupees ?? 0), subtotal - discount));
  const pointsParts = allocate(pointsRupees, subtotals.map((x, i) => x - coupons[i]));
  const discounts = coupons.map((c, i) => c + pointsParts[i]);
  const charges = extraChargesFor(subtotal, s.extraCharges);
  const otherTotal = charges.reduce((t, c) => t + c.amount, 0);
  const deliveryFee = (subtotal > 0 ? s.deliveryFee : 0) + (subtotal > 0 ? s.slotFee : 0);

  let taxIncluded = 0;
  const orders: BillOrder[] = groups.map(([farmerId, its], i) => {
    const sub = subtotals[i];
    const keep = sub > 0 ? (sub - discounts[i]) / sub : 0; // share of the value left after the coupon
    let tax = 0;
    for (const it of its) {
      const rate = s.tax.ratesByCategory[it.category] ?? 0;
      if (rate <= 0) continue;
      const value = it.price * it.qty * keep;
      if (s.tax.pricesIncludeTax) taxIncluded += value - value / (1 + rate / 100);
      else tax += (value * rate) / 100;
    }
    const taxTotal = Math.round(tax);
    const fee = i === 0 ? deliveryFee : 0, other = i === 0 ? otherTotal : 0;
    const total = sub - discounts[i] + fee + other + taxTotal;
    const advance = s.method === "COD" ? Math.ceil((total * s.codAdvancePercent) / 100) : total;
    return { farmerId, items: its, subtotal: sub, discount: discounts[i], pointsDiscount: pointsParts[i], pointsUsed: pointsParts[i] * (s.points?.perRupee ?? 1), deliveryFee: fee, otherCharges: other, taxTotal, total, payNow: advance, balanceDue: total - advance };
  });

  const taxTotal = orders.reduce((t, o) => t + o.taxTotal, 0);
  const total = orders.reduce((t, o) => t + o.total, 0);
  const mrpTotal = items.reduce((t, i) => t + Math.max(i.price, s.mrpOf?.(i.productId) ?? i.price) * i.qty, 0);

  const lines: BillLine[] = [{ id: "items", label: "Items total", amount: subtotal }];
  if (discount > 0) lines.push({ id: "coupon", label: s.couponCode ? `Coupon ${s.couponCode}` : "Discount", amount: -discount });
  const pointsUsed = pointsRupees * (s.points?.perRupee ?? 1);
  if (pointsRupees > 0) lines.push({ id: "points", label: `Reward points (${pointsUsed})`, amount: -pointsRupees });
  if (subtotal > 0) lines.push({ id: "delivery", label: s.freeDeliveryBy ? `Delivery charge (coupon ${s.freeDeliveryBy})` : "Delivery charge", amount: s.deliveryFee, note: s.deliveryFee === 0 ? "FREE" : undefined });
  if (subtotal > 0 && s.slotFee > 0) lines.push({ id: "slot", label: "Scheduled slot charge", amount: s.slotFee });
  for (const c of charges) lines.push({ id: `charge:${c.id}`, label: c.label, amount: c.amount });
  if (taxTotal > 0) lines.push({ id: "tax", label: "Taxes", amount: taxTotal });

  return {
    orders, lines, subtotal, mrpTotal, discount: discount + pointsRupees, pointsDiscount: pointsRupees, pointsUsed, deliveryFee, otherCharges: otherTotal, taxTotal,
    taxIncluded: Math.round(taxIncluded), total,
    payNow: orders.reduce((t, o) => t + o.payNow, 0),
    balanceDue: orders.reduce((t, o) => t + o.balanceDue, 0),
  };
}

/** Payment status of a new order. Online orders are only created AFTER the server verified the payment. */
export function initialPaymentStatus(method: PayMethod, payNow: number, total: number): "PAID" | "PENDING" {
  if (method === "COD") return payNow >= total ? "PAID" : "PENDING";
  return "PAID";
}

/** Payment status after a refund of `refunded` out of `paid`. */
export function paymentStatusAfterRefund(paid: number, refunded: number, current: string): string {
  if (refunded <= 0) return current;
  return refunded >= paid ? "REFUNDED" : "PARTIALLY_REFUNDED";
}

// ---------------------------------------------------------------------------
// PRE-ORDERS (prepared – booking and payment arrive in Phase 6)
// ---------------------------------------------------------------------------

export function preorderQuote(p: { price: number; preorderEnabled: boolean; preorderLimit: number | null }, qty: number, alreadyBooked: number, advancePercent: number):
  { ok: true; total: number; advance: number; remaining: number } | { ok: false; error: string } {
  if (!p.preorderEnabled) return { ok: false, error: "This product is not open for pre-order." };
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) return { ok: false, error: "Choose a quantity from 1 to 99." };
  if (p.preorderLimit !== null && alreadyBooked + qty > p.preorderLimit) {
    const left = Math.max(0, p.preorderLimit - alreadyBooked);
    return { ok: false, error: left === 0 ? "Pre-orders for this harvest are full." : `Only ${left} more can be pre-ordered.` };
  }
  const total = p.price * qty;
  const advance = Math.ceil((total * advancePercent) / 100);
  return { ok: true, total, advance, remaining: total - advance };
}

// ---------------------------------------------------------------------------
// DUPLICATE-ORDER GUARD
// ---------------------------------------------------------------------------

/** The random key the browser sends with "Place order". */
export const isCheckoutKey = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);
