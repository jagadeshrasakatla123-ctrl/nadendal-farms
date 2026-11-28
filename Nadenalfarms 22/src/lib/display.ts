// DISPLAY HELPERS – how product facts are worded on screen.
// Only wording lives here; prices, stock and order rules stay in rules.ts / productRules.ts / orders.ts.
import type { Product } from "./types";

// "Harvested N days ago" only means something for fresh produce. Each category says whether it is
// perishable (Category.perishable in the database) – honey, grains, pulses, spices… show no freshness label.
export function freshness(p: Product): { label: string; today: boolean } | null {
  if (!p.perishable) return null;
  if (p.harvestedDaysAgo === 0) return { label: "Harvested today", today: true };
  if (p.harvestedDaysAgo === 1) return { label: "Harvested yesterday", today: false };
  return { label: `Harvested ${p.harvestedDaysAgo} days ago`, today: false };
}

export const isHarvestedToday = (p: Product) => p.perishable && p.harvestedDaysAgo === 0;
