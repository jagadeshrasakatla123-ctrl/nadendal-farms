"use client";
// HEART BUTTON – saves a product to the wishlist (or removes it). Pops when tapped.
import { useState } from "react";
import { useWishlist } from "@/context/WishlistContext";
import { useToast } from "@/context/ToastContext";

export default function WishlistButton({ productId, productName, className = "", size = "md" }: {
  productId: string; productName: string; className?: string; size?: "md" | "lg";
}) {
  const { has, toggle } = useWishlist();
  const toast = useToast();
  const [bump, setBump] = useState(0);
  const saved = has(productId);
  const box = size === "lg" ? "h-12 w-12" : "h-9 w-9";
  const icon = size === "lg" ? "h-6 w-6" : "h-[18px] w-[18px]";

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${productName} from wishlist` : `Save ${productName} to wishlist`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const added = toggle(productId);
        setBump((b) => b + 1);
        toast.show(added ? `${productName} saved to wishlist` : `${productName} removed from wishlist`, "ok", added ? { label: "View", href: "/wishlist" } : undefined);
      }}
      className={`flex ${box} items-center justify-center rounded-full bg-white/95 shadow-card transition hover:scale-105 active:scale-95 ${className}`}
    >
      <svg key={bump} viewBox="0 0 24 24" aria-hidden="true" className={`${icon} ${bump ? "animate-heart-pop" : ""}`}
        fill={saved ? "#C2410C" : "none"} stroke={saved ? "#C2410C" : "#56655B"} strokeWidth="2" strokeLinejoin="round">
        <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />
      </svg>
    </button>
  );
}
