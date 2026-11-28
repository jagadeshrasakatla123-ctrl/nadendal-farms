"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { DELIVERY_FEE, freeDeliveryGap, rupees } from "@/lib/rules";
import { useCatalog } from "@/context/CatalogContext";
import { Icon } from "@/components/kit";

// FLOATING CART BAR (phones only) – appears above the bottom bar whenever the cart has items.
export default function CartBar() {
  const pathname = usePathname();
  const { count, subtotal } = useCart();
  const { user } = useCatalog();
  const hidden = count === 0 || /^\/(cart|checkout|product|farmer|admin|delivery|login|register)/.test(pathname);
  if (hidden) return null;
  const away = freeDeliveryGap(subtotal, user ? user.firstOrder ?? null : null); // null = free delivery was the first order only
  const note = away === null ? `Delivery ${rupees(DELIVERY_FEE)}` : away > 0 ? `Add ${rupees(away)} more for free delivery${user ? "" : " (first order)"}` : user ? "You get free delivery (first order)" : "First order? Delivery is free";

  return (
    <div className="fixed inset-x-3 bottom-[78px] z-40 md:hidden">
      <Link href="/cart" className="flex h-14 items-center gap-3 rounded-2xl bg-brand pl-4 pr-2 text-white shadow-pop">
        <Icon name="cart" className="h-6 w-6 shrink-0" />
        <span className="tnum flex min-w-0 flex-1 flex-col leading-tight">
          <span className="text-sm font-extrabold">{count} {count === 1 ? "item" : "items"} · {rupees(subtotal)}</span>
          <span className="truncate text-[11.5px] text-[#E4EDD6]">{note}</span>
        </span>
        <span className="flex h-10 items-center gap-1 rounded-xl bg-white px-3 text-[13px] font-extrabold text-brand-dark">
          View cart <Icon name="next" className="h-4 w-4" />
        </span>
      </Link>
    </div>
  );
}
