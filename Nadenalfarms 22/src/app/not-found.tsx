import Link from "next/link";
import { getCatalog } from "@/lib/catalog";
import { Icon } from "@/components/kit";

// Shown for any link that does not exist.
export default async function NotFound() {
  const CATEGORIES = (await getCatalog()).categories.filter((c) => c.status === "ACTIVE");
  return (
    <div className="container-x flex flex-col items-center py-14 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand">
        <Icon name="leaf" className="h-8 w-8" />
      </span>
      <h1 className="h-page mt-4">This page isn&apos;t growing here</h1>
      <p className="mt-2 max-w-md text-muted">The link may be old or mistyped. Try the shop or pick a category.</p>
      <Link href="/" className="btn-primary mt-5">Go to the shop</Link>
      <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
        {CATEGORIES.map((c) => (
          <Link key={c.id} href={`/category/${c.id}`} className="flex h-10 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold hover:border-brand">{c.name}</Link>
        ))}
      </div>
    </div>
  );
}
