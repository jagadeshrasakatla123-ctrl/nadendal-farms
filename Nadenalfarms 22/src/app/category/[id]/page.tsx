import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { categoryBg } from "@/lib/rules";
import { EmptyState, PendingTag } from "@/components/kit";
import ProductListing from "@/components/ProductListing";
import CategoryChips from "@/components/CategoryChips";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const find = async (id: string) => (await getCatalog()).categories.find((c) => c.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await find((await params).id);
  return { title: c ? c.name : "Category not found", description: c?.description || undefined };
}

// CATEGORY PAGE – /category/vegetables, /category/pulses, …
// Title and description come from the Category table. Coming-soon categories show a notice and never any products.
export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const cat = await find(id);
  if (!cat) notFound();

  return (
    <div className="container-x py-5 md:py-8">
      <CategoryChips current={cat.id} />

      {cat.status === "ACTIVE" ? (
        <>
          <div className={`mb-5 flex items-center gap-4 rounded-3xl p-4 sm:p-5 ${categoryBg(cat.id)}`}>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/80 text-3xl shadow-card sm:h-16 sm:w-16" aria-hidden="true">{cat.emoji}</span>
            <div className="min-w-0">
              <h1 className="h-page">{cat.name}</h1>
              <p className="mt-0.5 text-sm text-ink/75">{cat.description || "Straight from our farmers. Every item shows who grew it."}</p>
            </div>
          </div>
          <ProductListing category={cat.id} initialParams={sp} />
        </>
      ) : (
        <div className="mx-auto max-w-xl space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="h-page">{cat.name}</h1>
            <PendingTag className="px-3 py-1 text-xs">Coming soon</PendingTag>
          </div>
          <div className={`flex aspect-[16/7] items-center justify-center rounded-3xl ${categoryBg(cat.id)}`}>
            <span className="text-7xl grayscale-[30%]" aria-hidden="true">{cat.emoji}</span>
          </div>
          <EmptyState icon="clock" title={`${cat.name} is coming soon`} text={`${cat.description || "Nothing can be ordered here yet."} Meanwhile, browse what our farmers have today.`} action={{ label: "Browse all products", href: "/products" }} />
        </div>
      )}
    </div>
  );
}
