import type { Metadata } from "next";
import WishlistView from "./WishlistView";

export const metadata: Metadata = { title: "Wishlist" };

// WISHLIST – products saved with the heart button. Stored in this browser for now (see WishlistContext).
export default function WishlistPage() {
  return <WishlistView />;
}
