import { db } from "@/lib/db";
import { ok } from "@/lib/api";
import { getCategories, VISIBLE_PRODUCT } from "@/lib/catalog";

// GET /api/categories – categories customers can see (from the Category table), in the admin's order:
// ACTIVE ones with how many products are on sale and their subcategories, and COMING_SOON ones (no products).
export const dynamic = "force-dynamic";

export async function GET() {
  const categories = await getCategories();
  const counts = await db.product.groupBy({ by: ["category"], where: { AND: [VISIBLE_PRODUCT, { parentId: null }] }, _count: true });
  const n = (id: string) => counts.find((c) => c.category === id)?._count ?? 0;
  return ok({
    categories: categories.filter((c) => c.status === "ACTIVE").map((c) => ({
      id: c.id, name: c.name, description: c.description, emoji: c.emoji, imageUrl: c.imageUrl, productCount: n(c.id), subcategories: c.subcategories,
    })),
    comingSoon: categories.filter((c) => c.status === "COMING_SOON").map((c) => ({ id: c.id, name: c.name, description: c.description, emoji: c.emoji })),
  });
}
