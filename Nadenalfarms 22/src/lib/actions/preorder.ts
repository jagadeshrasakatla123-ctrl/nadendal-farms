"use server";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { assertPermission } from "@/lib/staff";
import { allow, MINUTES } from "@/lib/ratelimit";
import { db } from "@/lib/db";
import { onlinePaymentStatus, paymentsDemoMode, publicKeyId } from "@/lib/payments";
import { formatAddress } from "@/lib/checkoutRules";
import { bookPreorder, cancelPreorder, convertPreorder, forAllBookings, PreorderError, quotePreorder, type PreorderActor } from "@/lib/preorders";
import type { GatewayInfo } from "@/lib/actions/shop";
import type { SessionUser } from "@/lib/types";

// PRE-ORDER BUTTONS. Customers: see the price, book (wallet or online), cancel their own booking.
// Farmers (their own products) and the team ("orders" permission): harvest ready → order, harvest failed → cancel + refund.
// All rules and money handling are in src/lib/preorders.ts.

const msg = (e: unknown, fallback: string) => (e instanceof PreorderError || (e instanceof Error && /wallet|payment|Razorpay|online/i.test(e.message)) ? e.message : fallback);
const refresh = () => revalidatePath("/", "layout");

export type PreorderQuoteView = {
  items: number; deliveryFee: number; total: number; advance: number; remaining: number; firstOrderFree: boolean; walletBalance: number;
  online: { available: boolean; test: boolean; reason: string | null };
};

/** The signed-in customer's saved addresses, for the booking form. */
export async function myPreorderAddresses(): Promise<{ id: string; label: string; line: string; isDefault: boolean }[]> {
  const user = await getUser();
  if (!user) return [];
  const rows = await db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
  return rows.map((a) => ({ id: a.id, label: a.label, line: formatAddress(a), isDefault: a.isDefault }));
}

/** The money for a booking, before paying. */
export async function previewPreorder(input: { productId: string; qty: number; addressId: string }): Promise<{ ok: true; quote: PreorderQuoteView } | { ok: false; error: string }> {
  try {
    const user = await getUser();
    if (!user) return { ok: false, error: "Please log in to pre-order." };
    const q = await quotePreorder(db, user, input);
    return { ok: true, quote: { ...q.quote, firstOrderFree: q.firstOrder && q.quote.deliveryFee === 0, walletBalance: user.walletBalance, online: onlinePaymentStatus() } };
  } catch (e) {
    return { ok: false, error: msg(e, "Could not check this pre-order.") };
  }
}

/** Book. Wallet → booked now. Online → returns the payment window; then confirmPayment (shop.ts) finishes it. */
export async function startPreorder(input: { productId: string; qty: number; addressId: string; payWith: string }): Promise<{ ok: true; message: string } | { ok: "pay"; gateway: GatewayInfo } | { ok: false; error: string }> {
  try {
    const user = await getUser();
    if (!user) return { ok: false, error: "Please log in to pre-order." };
    if (!(await allow(`preorder:user:${user.id}`, 10, MINUTES(10)))) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
    const r = await bookPreorder(user, input);
    refresh();
    if (r.kind === "BOOKED") return { ok: true, message: "Pre-order booked! The advance was paid from your wallet." };
    return { ok: "pay", gateway: { gatewayOrderId: r.gatewayOrderId, amount: r.amount, keyId: publicKeyId(), demo: paymentsDemoMode(), name: user.name, phone: user.phone, purpose: "Pre-order advance" } };
  } catch (e) {
    return { ok: false, error: msg(e, "Could not book the pre-order. No money was taken.") };
  }
}

/** Customer: cancel my booking (full advance back to the wallet). */
export async function cancelMyPreorder(form: FormData) {
  const user = await getUser();
  if (!user) throw new Error("Please log in first.");
  try { await cancelPreorder(String(form.get("id") ?? ""), { id: user.id, name: user.name, role: "CUSTOMER" }, "Cancelled by the customer"); }
  catch (e) { throw new Error(msg(e, "Could not cancel the booking.")); }
  refresh();
}

/** The farmer (own products) or a team member with the "orders" permission. */
async function teamActor(): Promise<PreorderActor> {
  const user = await getUser();
  if (user?.role === "FARMER") {
    if (!user.approved) throw new Error("Your farmer account is waiting for approval.");
    return { id: user.id, name: user.name, role: "FARMER" };
  }
  const me: SessionUser = await assertPermission("orders");
  return { id: me.id, name: me.name, role: me.role };
}

export async function convertBooking(form: FormData) {
  const actor = await teamActor();
  try { await convertPreorder(String(form.get("id") ?? ""), actor); }
  catch (e) { throw new Error(msg(e, "Could not create the order.")); }
  refresh();
}

export async function cancelBooking(form: FormData) {
  const actor = await teamActor();
  try { await cancelPreorder(String(form.get("id") ?? ""), actor, String(form.get("reason") ?? "")); }
  catch (e) { throw new Error(msg(e, "Could not cancel the booking.")); }
  refresh();
}

/** One button for every paid booking of a product: "Harvest ready" or "Harvest failed". */
export async function allBookings(form: FormData) {
  const actor = await teamActor();
  const action = form.get("action") === "cancel" ? "cancel" : "convert";
  const r = await forAllBookings(String(form.get("productId") ?? ""), actor, action, String(form.get("reason") ?? ""));
  refresh();
  if (r.failed.length) throw new Error(`${r.done} done; ${r.failed.length} could not be done: ${[...new Set(r.failed)].join(" ")}`);
}
