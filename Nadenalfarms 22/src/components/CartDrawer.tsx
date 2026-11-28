"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { Icon } from "@/components/kit";
import CartView from "./CartView";

// CART SIDE DRAWER – opened from the header cart button on tablets and computers.
// (Phones use the full /cart page from the bottom bar.)
export default function CartDrawer() {
  const c = useCart();
  const pathname = usePathname();
  const { setOpen } = c;

  // Close when the page changes or Escape is pressed; stop the page behind from scrolling.
  useEffect(() => setOpen(false), [pathname, setOpen]);
  useEffect(() => {
    if (!c.open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [c.open, setOpen]);

  if (!c.open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Your cart">
      <div className="absolute inset-0 animate-fade-in bg-ink/40" onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className="relative flex h-full w-full max-w-md animate-slide-in-right flex-col bg-page shadow-pop">
        <div className="flex h-16 items-center justify-between border-b border-line bg-white px-4">
          <h2 className="text-lg font-extrabold">Your cart <span className="tnum text-muted">({c.count})</span></h2>
          <button type="button" aria-label="Close cart" autoFocus onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-page">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <CartView onLeave={() => setOpen(false)} />
        </div>
      </aside>
    </div>
  );
}
