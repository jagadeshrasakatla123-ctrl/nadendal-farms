import type { Metadata } from "next";
import ProductListing from "@/components/ProductListing";
import CategoryChips from "@/components/CategoryChips";

export const metadata: Metadata = { title: "All products" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// ALL PRODUCTS – everything farmers have switched ON, with filters, sorting and quick view.
export default async function ProductsPage({ searchParams }: Props) {
  const sp = await searchParams;
  return (
    <div className="container-x py-5 md:py-8">
      <h1 className="h-page">All products</h1>
      <p className="mb-4 mt-1 text-sm text-muted">Everything our farmers have on sale today.</p>
      <CategoryChips />
      <ProductListing initialParams={sp} />
    </div>
  );
}
