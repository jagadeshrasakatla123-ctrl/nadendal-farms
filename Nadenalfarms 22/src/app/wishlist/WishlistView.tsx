"use client";
import { useEffect, useState } from "react";
import { useCatalog } from "@/context/CatalogContext";
import { useWishlist } from "@/context/WishlistContext";
import { EmptyState, Icon } from "@/components/kit";
import ProductCard from "@/components/ProductCard";

export default function WishlistView() {
  const { getProduct } = useCatalog();
  const { ids, remove, clear } = useWishlist();
  // The list is read from this browser after the page opens, so wait one moment before saying "empty".
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const live = ids.map((id) => getProduct(id)).filter((p): p is NonNullable<typeof p> => !!p);
  const gone = ids.filter((id) => !getProduct(id));

  return (
    <div className="container-x py-5 md:py-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="h-page">Wishlist</h1>
          <p className="mt-1 text-sm text-muted">Saved on this device. Tap ADD to move an item to your cart.</p>
        </div>
        {ids.length > 0 && (
          <button type="button" onClick={() => { if (window.confirm("Remove everything from your wishlist?")) clear(); }} className="btn-ghost text-danger">
            Clear wishlist
          </button>
        )}
      </div>

      {!ready ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton aspect-[3/4] rounded-2xl" />)}
        </div>
      ) : ids.length === 0 ? (
        <EmptyState icon="heart" title="Your wishlist is empty" text="Tap the heart on any product to save it here for later." action={{ label: "Browse products", href: "/products" }} />
      ) : (
        <>
          {live.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-5">
              {live.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
          {gone.length > 0 && (
            <div className="card mt-5 flex flex-wrap items-center gap-3 p-4">
              <Icon name="info" className="h-5 w-5 shrink-0 text-muted" />
              <p className="min-w-0 flex-1 text-sm text-muted">
                {gone.length === 1 ? "1 saved product is" : `${gone.length} saved products are`} not on sale right now (switched off by the farmer or out of season).
              </p>
              <button type="button" onClick={() => gone.forEach(remove)} className="btn-ghost text-sm text-brand">Remove {gone.length === 1 ? "it" : "them"}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
