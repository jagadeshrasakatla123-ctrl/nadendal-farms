"use client";
import { useCart } from "@/context/CartContext";
import { recommendForCart } from "@/lib/actions/recommend";
import RecommendRow from "./RecommendRow";

// Cart page: "Customers also bought" (from real orders) or, while there are none, "Popular right now". Module 2.
export default function CartSuggestions() {
  const c = useCart();
  const ids = Object.keys(c.lines).sort();
  if (!c.ready || ids.length === 0) return null;
  return <RecommendRow load={() => recommendForCart(ids)} depKey={ids.join(",")} className="pt-2" />;
}
