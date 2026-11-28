"use client";
// Kept for older imports: the product grid is now ProductListing (filters, sorting, quick view, lazy loading).
import ProductListing from "./ProductListing";

export default function ProductGrid({ category, query }: { category?: string; query?: string }) {
  return <ProductListing category={category} query={query} />;
}
