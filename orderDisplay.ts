// ORDER DISPLAY HELPERS – turn a saved order into the words and bill lines customers see.
// Pure functions (no database), used by the confirmation page, the order page and the receipt.
import { PAYMENT_STATUS_LABEL, rupees, type PaymentStatus } from "./rules";

export interface OrderMoney {
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  deliveryFee: number;
  otherCharges: number;
  taxTotal: number;
  total: number;
  amountPaid: number;
  amountRefunded: number;
  balanceDue: number;
  chargesJson: string;
}

export interface Line { label: string; amount: number }

/** The bill lines saved with the order (exactly as the customer saw them at checkout). */
export function orderBillLines(o: OrderMoney): Line[] {
  try {
    const saved = JSON.parse(o.chargesJson) as unknown;
    if (Array.isArray(saved) && saved.length && saved.every((l) => l && typeof l.label === "string" && Number.isInteger(l.amount))) {
      return saved as Line[];
    }
  } catch {}
  // Older orders: rebuild from the stored numbers.
  const lines: Line[] = [{ label: "Items total", amount: o.subtotal }];
  if (o.discount) lines.push({ label: o.couponCode ? `Coupon ${o.couponCode}` : "Discount", amount: -o.discount });
  lines.push({ label: "Delivery charge", amount: o.deliveryFee });
  if (o.otherCharges) lines.push({ label: "Other charges", amount: o.otherCharges });
  if (o.taxTotal) lines.push({ label: "Taxes", amount: o.taxTotal });
  return lines;
}

export const lineValue = (l: Line) => (l.amount < 0 ? `− ${rupees(-l.amount)}` : l.label.startsWith("Delivery") && l.amount === 0 ? "FREE" : rupees(l.amount));

/** One line describing where the payment stands, in plain words. */
export function paymentStatusText(o: OrderMoney): { label: string; detail: string | null; tone: "ok" | "wait" | "bad" } {
  const st = o.paymentStatus as PaymentStatus;
  const label = PAYMENT_STATUS_LABEL[st] ?? o.paymentStatus;
  const cancelled = o.status === "CANCELLED" || o.status === "REFUND_PROCESSING" || o.status === "REFUNDED";
  if (st === "REFUNDED" || st === "PARTIALLY_REFUNDED") return { label, detail: `${rupees(o.amountRefunded)} refunded to your Nadendla wallet.`, tone: "ok" };
  if (cancelled) return { label: "No payment due", detail: o.amountPaid > 0 ? null : "Nothing was charged for this order.", tone: "ok" };
  if (st === "PAID") return { label, detail: `${rupees(o.amountPaid)} paid.`, tone: "ok" };
  if (st === "FAILED") return { label, detail: "No money was taken.", tone: "bad" };
  if (o.paymentMethod === "COD") {
    return {
      label: "To pay at delivery",
      detail: o.amountPaid > 0 ? `${rupees(o.amountPaid)} advance paid · ${rupees(o.balanceDue)} in cash at the door.` : `${rupees(o.balanceDue)} in cash when your order arrives.`,
      tone: "wait",
    };
  }
  return { label, detail: null, tone: "wait" };
}

/** Delivery time information – ONLY what was actually chosen or configured. Never a guess. */
export function deliveryInfo(o: { deliveryType: string; slotLabel: string | null; deliveryEstimate: string | null }): string | null {
  if (o.deliveryType === "SCHEDULED" && o.slotLabel) return `Scheduled: ${o.slotLabel}`;
  if (o.deliveryEstimate) return `Estimated delivery: ${o.deliveryEstimate}`;
  return null;
}

/** The address copied onto the order, field by field (older orders only have the one-line address). */
export function orderAddress(o: { address: string; addressJson: string; customerName: string; phone: string; instructions: string }) {
  let f: Record<string, string> = {};
  try { f = JSON.parse(o.addressJson) ?? {}; } catch {}
  return {
    name: o.customerName || f.name || "",
    phone: o.phone,
    line: o.address,
    landmark: f.landmark ?? "",
    instructions: o.instructions || f.instructions || "",
  };
}

export const orderNumber = (id: string) => id.slice(-6).toUpperCase();
export const orderWhen = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
