// SEARCH INSIGHTS (module 1) – plain functions over the anonymous search log, so they can be unit tested.
export interface SearchRow { query: string; results: number; correctedTo: string | null }
export interface QueryCount { query: string; count: number }

const top = (m: Map<string, number>, n: number): QueryCount[] =>
  [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([query, count]) => ({ query, count }));

/** Most searched words, searches that found nothing (products customers want but can't find), and typos fixed. */
export function searchInsights(rows: SearchRow[], n = 10) {
  const all = new Map<string, number>(), none = new Map<string, number>(), fixed = new Map<string, number>();
  for (const r of rows) {
    all.set(r.query, (all.get(r.query) ?? 0) + 1);
    if (r.results === 0) none.set(r.query, (none.get(r.query) ?? 0) + 1);
    if (r.correctedTo) fixed.set(`${r.query} → ${r.correctedTo}`, (fixed.get(`${r.query} → ${r.correctedTo}`) ?? 0) + 1);
  }
  return { total: rows.length, topSearches: top(all, n), notFound: top(none, n), typosFixed: top(fixed, n) };
}
