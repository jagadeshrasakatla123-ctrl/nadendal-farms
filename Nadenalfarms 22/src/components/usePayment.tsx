"use client";
// OPENS THE PAYMENT WINDOW
// - Real mode: Razorpay checkout (UPI, cards, net-banking) when RAZORPAY keys are set in .env.
// - Test mode (no keys): a clearly-labelled test window. No real money moves, and the server
//   refuses test payments in production (src/lib/payments.ts).
import { useCallback, useRef, useState } from "react";
import type { GatewayInfo } from "@/lib/actions/shop";
import { rupees } from "@/lib/rules";
import { Icon } from "@/components/kit";

export type PaidResult = { gatewayOrderId: string; paymentId: string; signature: string };

declare global {
  interface Window { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function usePayment() {
  const [demo, setDemo] = useState<GatewayInfo | null>(null);
  const resolver = useRef<(r: PaidResult | null) => void>(() => {});

  const pay = useCallback(async (g: GatewayInfo): Promise<PaidResult | null> => {
    if (g.demo) {
      setDemo(g);
      return new Promise((resolve) => (resolver.current = resolve));
    }
    if (!(await loadRazorpay()) || !window.Razorpay) throw new Error("Could not open the payment window. Please check your internet and try again.");
    return new Promise((resolve) => {
      const rzp = new window.Razorpay!({
        key: g.keyId,
        order_id: g.gatewayOrderId,
        amount: g.amount * 100,
        currency: "INR",
        name: "Nadendla Farms",
        description: g.purpose,
        image: `${window.location.origin}/brand/nadendla-farms-logo.png`,
        prefill: { name: g.name, contact: g.phone },
        theme: { color: "#476E19" },
        handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
          resolve({ gatewayOrderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
        modal: { ondismiss: () => resolve(null) },
      });
      rzp.open();
    });
  }, []);

  const finishDemo = (ok: boolean) => {
    const g = demo;
    setDemo(null);
    resolver.current(ok && g ? { gatewayOrderId: g.gatewayOrderId, paymentId: `demo_pay_${Date.now()}`, signature: "demo" } : null);
  };

  const modal = demo && (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="pay-title">
      <div className="w-full max-w-sm rounded-t-3xl bg-white p-6 text-center shadow-pop sm:rounded-3xl">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-turmeric-50 px-3 py-1 text-xs font-extrabold text-turmeric-ink">
          <Icon name="shield" className="h-4 w-4" /> TEST MODE – no real money
        </span>
        <p id="pay-title" className="mt-4 text-sm text-muted">{demo.purpose}</p>
        <p className="tnum text-4xl font-extrabold">{rupees(demo.amount)}</p>
        <p className="mt-2 text-xs text-muted">Real UPI and card payments start when Razorpay keys are added to the .env file.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" className="btn-outline" onClick={() => finishDemo(false)}>Cancel</button>
          <button type="button" className="btn-primary" onClick={() => finishDemo(true)} autoFocus>Pay (test)</button>
        </div>
      </div>
    </div>
  );

  return { pay, modal };
}
