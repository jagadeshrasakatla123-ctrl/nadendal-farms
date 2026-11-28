"use client";
import { useEffect } from "react";
import { addSearch } from "@/lib/searchHistory";
import { logSearch } from "@/lib/actions/search";

// Saves a search to "Recent searches" when its results page opens (e.g. from a shared link),
// and adds it to the shop's anonymous search log (words + number of results only – see lib/actions/search.ts).
export default function SearchHistoryRecorder({ query }: { query: string }) {
  useEffect(() => { addSearch(query); logSearch(query).catch(() => {}); }, [query]);
  return null;
}
