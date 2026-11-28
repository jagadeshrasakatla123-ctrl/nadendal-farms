"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCatalog } from "@/context/CatalogContext";

// Row of category links (swipe on phones). Coming-soon categories are marked "Soon".
export default function CategoryChips({ current }: { current?: string }) {
  const { activeCategories, comingSoonCategories } = useCatalog();
  const pathname = usePathname();
  return (
    <nav aria-label="Categories" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0">
      <Link href="/products" aria-current={pathname === "/products" ? "page" : undefined}
        className={`flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-semibold transition ${pathname === "/products" ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>
        All
      </Link>
      {activeCategories.map((c) => (
        <Link key={c.id} href={`/category/${c.id}`} aria-current={c.id === current ? "page" : undefined}
          className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition ${c.id === current ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>
          <span aria-hidden="true">{c.emoji}</span> {c.name}
        </Link>
      ))}
      {comingSoonCategories.map((c) => (
        <Link key={c.id} href={`/category/${c.id}`} aria-current={c.id === current ? "page" : undefined}
          className={`flex h-9 shrink-0 items-center gap-1 rounded-full border border-dashed px-3.5 text-[13px] font-semibold ${c.id === current ? "border-turmeric bg-turmeric-50 text-turmeric-ink" : "border-line bg-white text-muted"}`}>
          {c.name} <span className="text-[10px] font-extrabold uppercase">Soon</span>
        </Link>
      ))}
    </nav>
  );
}
