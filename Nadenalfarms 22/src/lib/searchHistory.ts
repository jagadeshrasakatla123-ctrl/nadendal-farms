"use client";
// RECENT SEARCHES – kept on this device only (localStorage), never sent to the server.
// The last 8 searches are shown when the search box is opened; each can be removed, or all cleared.
import { useCallback, useEffect, useState } from "react";

const KEY = "nadendlafarms-recent-searches";
const MAX = 8;
const EVENT = "nf-search-history";

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}
function write(list: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function addSearch(q: string) {
  const t = q.trim().slice(0, 60);
  if (t.length < 2) return;
  write([t, ...read().filter((x) => x.toLowerCase() !== t.toLowerCase())]);
}

export function useSearchHistory() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setItems(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const remove = useCallback((q: string) => write(read().filter((x) => x !== q)), []);
  const clear = useCallback(() => write([]), []);
  return { items, remove, clear };
}
