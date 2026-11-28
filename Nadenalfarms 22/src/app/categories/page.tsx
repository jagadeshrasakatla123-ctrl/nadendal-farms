import type { Metadata } from "next";
import CategoryTiles from "@/components/CategoryTiles";

export const metadata: Metadata = { title: "All categories" };

// ALL CATEGORIES – the "Categories" tab in the phone bottom bar.
// The categories on sale (from the database), then the "Coming soon" ones (Non-Veg).
export default function CategoriesPage() {
  return (
    <div className="container-x py-5 md:py-8">
      <h1 className="h-page">All categories</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Fresh produce and pantry staples, straight from the farm.</p>
      <CategoryTiles variant="card" />
    </div>
  );
}
