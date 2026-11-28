"use client";
import { useEffect, useState } from "react";
import { useCatalog } from "@/context/CatalogContext";
import ProductRow from "./ProductRow";
import type { Recommendation } from "@/lib/recommendRules";

// A row of suggestions (module 2). The server sends product ids learned from real orders; the cards use the
// live catalogue (current price and stock). Shows nothing at all when there is nothing honest to suggest.
export default function RecommendRow({ load, depKey, className = "" }: { load: () => Promise<Recommendation | null>; depKey: string; className?: string }) {
  const { getProduct } = useCatalog();
  const [rec, setRec] = useState<Recommendation | null>(null);
  useEffect(() => {
    let live = true;
    load().then((r) => { if (live) setRec(r); }).catch(() => { if (live) setRec(null); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depKey]);
  const items = (rec?.ids ?? []).map((id) => getProduct(id)).filter((p): p is NonNullable<typeof p> => !!p);
  if (!rec || items.length === 0) return null;
  return (
    <section className={className} aria-label={rec.title} data-recommendation={rec.reason}>
      <h2 className="h-section mb-3">{rec.title}</h2>
      <ProductRow items={items} />
    </section>
  );
}
