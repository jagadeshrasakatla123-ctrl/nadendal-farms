import type { Metadata } from "next";
import CartView from "@/components/CartView";
import DeliveryCheck from "@/components/DeliveryCheck";
import CartSuggestions from "@/components/CartSuggestions";

export const metadata: Metadata = { title: "Your cart" };

// CART PAGE – the "Cart" tab on phones. Computers can also use the side drawer.
export default function CartPage() {
  return (
    <div className="container-x max-w-2xl py-5 md:py-8">
      <h1 className="h-page mb-4">Your cart</h1>
      <div className="space-y-4">
        <CartView stickyButton />
        <DeliveryCheck />
        <CartSuggestions />
      </div>
    </div>
  );
}
