import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProductDetail } from "@/lib/catalog";
import { EmptyState } from "@/components/kit";
import ProductDetail from "./ProductDetail";

type Props = { params: Promise<{ id: string }> };

// Page title and description for sharing links and search engines.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = await getProductDetail(decodeURIComponent((await params).id));
  if (!d) return { title: "Product not available" };
  return { title: `${d.product.name} (${d.product.unit})`, description: d.description.slice(0, 160) || `${d.product.name}, ${d.product.unit}. Fresh from the farm with Nadendla Farms.` };
}

// PRODUCT PAGE – /product/<slug>  (old /product/<id> links still work and move to the readable link)
export default async function ProductPage({ params }: Props) {
  const key = decodeURIComponent((await params).id);
  const detail = await getProductDetail(key);
  if (!detail) {
    return (
      <div className="container-x py-10">
        <EmptyState icon="box" title="This product is not available right now" text="The farmer may have switched it off or it may be out of season." action={{ label: "Browse all products", href: "/products" }} />
      </div>
    );
  }
  if (key !== detail.product.slug) redirect(`/product/${detail.product.slug}`);
  return <ProductDetail detail={detail} />;
}
