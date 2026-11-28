import type { Metadata } from "next";
import ProductListing from "@/components/ProductListing";
import SearchHistoryRecorder from "@/components/SearchHistoryRecorder";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = String((await searchParams).q ?? "").trim();
  return { title: q ? `Search: ${q}` : "Search" };
}

// SEARCH RESULTS – /search?q=tomato
// Matches product names, categories, subcategories, tags and words in the description (best matches first).
export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = String(Array.isArray(sp.q) ? sp.q[0] : sp.q ?? "").trim().slice(0, 60);
  return (
    <div className="container-x py-5 md:py-8">
      <h1 className="h-page mb-1">{q ? <>Results for “{q}”</> : "Search"}</h1>
      <p className="mb-4 text-sm text-muted">{q ? "Matching product names, categories, subcategories, tags and descriptions." : "Type in the search box above to find products."}</p>
      {q && <SearchHistoryRecorder query={q} />}
      <ProductListing key={q} query={q || undefined} initialParams={sp} />
    </div>
  );
}
