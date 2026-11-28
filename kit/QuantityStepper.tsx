"use client";
// ADD button that turns into  −  qty  +  once the product is in the cart (with a small "pop").
// Products that can't be bought (out of stock, coming soon, temporarily unavailable) show their status
// instead of a button. Stock limits and the 99 maximum come from the cart; problems show as a toast.
import { useState, type ReactNode } from "react";
import { useCart } from "@/context/CartContext";
import { useToast } from "@/context/ToastContext";
import { Icon } from "./Icon";
import { stockStatus } from "@/lib/productRules";
import type { Product } from "@/lib/types";

export default function QuantityStepper({ product, size = "md" }: { product: Product; size?: "md" | "lg" }) {
  const productId = product.id, productName = product.name;
  const status = stockStatus(product);
  const { qty, add, decrease } = useCart();
  const toast = useToast();
  const [bump, setBump] = useState(0);
  const q = qty(productId);
  const h = size === "lg" ? "h-12" : "h-10";
  const w = size === "lg" ? "w-12" : "w-9";

  const handleAdd = () => {
    const err = add(productId);
    if (err) { toast.show(err, "error"); return; }
    setBump((b) => b + 1);
  };

  let control: ReactNode;
  if (!status.buyable) {
    control = (
      <span className={`inline-flex ${h} items-center rounded-xl px-3 text-center text-xs font-bold leading-tight ${status.code === "COMING_SOON" ? "bg-turmeric-50 text-turmeric-ink" : "bg-[#F1EEE8] text-muted"}`}>
        {status.code === "UNAVAILABLE" ? "Unavailable" : status.label}
      </span>
    );
  } else if (q === 0) {
    control = (
      <button
        type="button"
        onClick={handleAdd}
        aria-label={`Add ${productName} to cart`}
        className={`${h} min-w-[68px] rounded-xl border-[1.5px] border-brand bg-white px-4 text-[13px] font-extrabold tracking-wide text-brand shadow-[0_1px_0_rgba(71,110,25,0.15)] transition hover:bg-brand-50 active:scale-95`}
      >
        ADD
      </button>
    );
  } else {
    control = (
      <div className={`tnum flex ${h} animate-pop items-center rounded-xl bg-brand font-extrabold text-white`}>
        <button type="button" onClick={() => decrease(productId)} aria-label={`Remove one ${productName}`} className={`flex ${h} ${w} items-center justify-center rounded-l-xl transition hover:bg-brand-dark active:scale-90`}>
          <Icon name="minus" className="h-4 w-4" strokeWidth={2.6} />
        </button>
        <span key={bump} className="min-w-[18px] animate-fade-in text-center text-sm" aria-live="polite">{q}</span>
        <button type="button" onClick={handleAdd} aria-label={`Add one more ${productName}`} className={`flex ${h} ${w} items-center justify-center rounded-r-xl transition hover:bg-brand-dark active:scale-90`}>
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.6} />
        </button>
      </div>
    );
  }

  return <div className="flex flex-col items-end">{control}</div>;
}
