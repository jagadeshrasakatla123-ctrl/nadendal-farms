"use client";
import { useRef } from "react";
import type { Product } from "@/lib/types";
import { Icon } from "@/components/kit";
import ProductCard from "./ProductCard";

// A sideways-scrolling row of product cards. Swipe on phones; arrow buttons on computers.
export default function ProductRow({ items, emptyText = "Nothing here right now – check back after the next harvest." }: { items: Product[]; emptyText?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: "smooth" });

  if (items.length === 0) return <p className="card p-6 text-center text-sm text-muted">{emptyText}</p>;

  return (
    <div className="relative">
      <button type="button" aria-label="Scroll left" onClick={() => scroll(-1)} className="absolute -left-4 top-1/3 z-20 hidden h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-ink shadow-card hover:text-brand md:flex">
        <Icon name="back" className="h-5 w-5" />
      </button>
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 md:mx-0 md:px-0">
        {items.map((p) => (
          <div key={p.id} className="flex snap-start">
            <ProductCard product={p} fixed />
          </div>
        ))}
      </div>
      <button type="button" aria-label="Scroll right" onClick={() => scroll(1)} className="absolute -right-4 top-1/3 z-20 hidden h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-ink shadow-card hover:text-brand md:flex">
        <Icon name="next" className="h-5 w-5" />
      </button>
    </div>
  );
}
