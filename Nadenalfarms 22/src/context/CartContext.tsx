"use client";
// CART
// - Always kept in the browser (localStorage) so it survives a refresh and page changes, even when logged out (guest cart).
// - When logged in it is ALSO saved to the account (CartItem table), so it follows you to another phone or
//   computer. On login the guest cart is merged in (the bigger quantity of each item wins).
// - After logging out, the browser copy of an account's cart is removed (it stays saved on the account),
//   so the next person using this device doesn't see it.
// - Each product / pack size appears once; quantities are whole numbers from 1 up to the stock left (max 99).
// Prices shown here are for display only: at checkout the SERVER re-reads real prices and stock.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useCatalog } from "./CatalogContext";
import { useToast } from "./ToastContext";
import { deliveryFeeFor } from "@/lib/rules";
import { stockStatus } from "@/lib/productRules";
import { loadCart, saveCart } from "@/lib/actions/cart";
import { MAX_CART_LINES, MAX_QTY_PER_LINE } from "@/lib/validate";

type CartLines = Record<string, number>; // productId -> quantity

interface CartCtx {
  lines: CartLines;
  /** false until the saved cart has been read from this browser (show a loading state until then) */
  ready: boolean;
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (id: string) => string | null; // returns an error message if it fails
  decrease: (id: string) => void;
  /** Set an exact quantity (0 removes). Returns a message when the number had to be changed. */
  setQty: (id: string, qty: number) => string | null;
  remove: (id: string) => void;
  clear: () => void;
  count: number;
  subtotal: number;
  savings: number;
  delivery: number;
  total: number;
  qty: (id: string) => number;
}

const Ctx = createContext<CartCtx | null>(null);
const KEY = "nadendlafarms-cart";
const OWNER_KEY = "nadendlafarms-cart-owner"; // the account this browser cart belongs to (empty = guest)

function cleanStored(v: unknown): CartLines {
  const out: CartLines = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [id, q] of Object.entries(v as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_CART_LINES) break;
    if (typeof q === "number" && Number.isInteger(q) && q >= 1) out[id] = Math.min(q, MAX_QTY_PER_LINE);
  }
  return out;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { getProduct, user } = useCatalog();
  const toast = useToast();
  const [lines, setLines] = useState<CartLines>({});
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const syncedFor = useRef<string | null>(null); // the user whose saved cart has been merged in
  const lastSaved = useRef<CartLines>({}); // what the account copy holds (to spot removals)
  const userId = user?.id ?? null;
  const lastUser = useRef<string | null>(userId);

  // 1. Load the browser copy (unless it belongs to an account that is not logged in here).
  useEffect(() => {
    try {
      const owner = localStorage.getItem(OWNER_KEY);
      if (owner && owner !== userId) {
        localStorage.removeItem(KEY);
        localStorage.removeItem(OWNER_KEY);
      } else {
        const saved = localStorage.getItem(KEY);
        if (saved) setLines(cleanStored(JSON.parse(saved)));
      }
    } catch {}
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. After login, merge in the cart saved on the account. After logout, forget the account's cart here.
  useEffect(() => {
    if (!ready) return;
    if (!userId) {
      if (lastUser.current) {
        setLines({});
        try { localStorage.removeItem(KEY); localStorage.removeItem(OWNER_KEY); } catch {}
      }
      lastUser.current = null;
      syncedFor.current = null;
      return;
    }
    lastUser.current = userId;
    if (syncedFor.current === userId) return;
    let cancelled = false;
    loadCart()
      .then((server) => {
        if (cancelled || !server) return;
        lastSaved.current = server;
        setLines((local) => {
          const merged: CartLines = { ...server };
          for (const [id, q] of Object.entries(local)) merged[id] = Math.max(q, merged[id] ?? 0);
          return merged;
        });
        syncedFor.current = userId;
        try { localStorage.setItem(OWNER_KEY, userId); } catch {}
      })
      .catch(() => { syncedFor.current = userId; }); // offline: keep the browser cart
    return () => { cancelled = true; };
  }, [ready, userId]);

  // 3. Save changes: browser straight away, account after a short pause. Removals (and "Clear cart") are saved
  //    to the account AT ONCE: the account copy is merged back in on the next full page load, so a removed item
  //    must never still be there (Phase 8 fix – it could come back after a quick refresh).
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch {}
    if (!userId || syncedFor.current !== userId) return;
    const shrank = Object.entries(lastSaved.current).some(([id, q]) => (lines[id] ?? 0) < q);
    const save = () => { lastSaved.current = lines; saveCart(lines).catch(() => {}); };
    if (shrank) { save(); return; }
    const t = setTimeout(save, 800);
    return () => clearTimeout(t);
  }, [lines, ready, userId]);

  // If a farmer switches a product OFF, it can no longer be bought, or stock drops, fix the cart automatically
  // and tell the customer what changed (never silently).
  const linesRef = useRef(lines);
  linesRef.current = lines;
  useEffect(() => {
    if (!ready) return;
    const prev = linesRef.current;
    const next: CartLines = {};
    const notes: string[] = [];
    for (const [id, q] of Object.entries(prev)) {
      const p = getProduct(id);
      if (!p) { notes.push("An item in your cart is no longer sold and was removed."); continue; }
      const st = stockStatus(p);
      if (!st.buyable) { notes.push(`${p.name} is ${st.label.toLowerCase()} and was removed from your cart.`); continue; }
      const capped = Math.min(q, p.stock);
      if (capped !== q) notes.push(`Only ${p.stock} of ${p.name} left – your cart was updated.`);
      next[id] = capped;
    }
    if (notes.length === 0) return;
    setLines(next);
    toast.show(notes.length === 1 ? notes[0] : `${notes[0]} (+${notes.length - 1} more change${notes.length > 2 ? "s" : ""})`, "error");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getProduct, ready]);

  const add = useCallback((id: string) => {
    const p = getProduct(id);
    if (!p) return "Product not available";
    const st = stockStatus(p);
    if (!st.buyable) return `${p.name}: ${st.label.toLowerCase()}`; // out of stock, coming soon or temporarily unavailable
    if ((lines[id] ?? 0) + 1 > p.stock) return `Only ${p.stock} available`;
    if ((lines[id] ?? 0) >= MAX_QTY_PER_LINE) return `At most ${MAX_QTY_PER_LINE} of one item`;
    if (!lines[id] && Object.keys(lines).length >= MAX_CART_LINES) return `Your cart is full (${MAX_CART_LINES} different items)`;
    setLines((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    return null;
  }, [lines, getProduct]);

  const setQty = useCallback((id: string, wanted: number) => {
    const p = getProduct(id);
    if (!Number.isFinite(wanted) || wanted <= 0) {
      setLines((prev) => { const n = { ...prev }; delete n[id]; return n; });
      return null;
    }
    if (!p || !stockStatus(p).buyable) return "This item can't be bought right now.";
    const limit = Math.min(p.stock, MAX_QTY_PER_LINE);
    const q = Math.min(Math.floor(wanted), limit);
    if (!lines[id] && Object.keys(lines).length >= MAX_CART_LINES) return `Your cart is full (${MAX_CART_LINES} different items)`;
    setLines((prev) => ({ ...prev, [id]: q }));
    return q < Math.floor(wanted) ? (limit === p.stock ? `Only ${p.stock} available` : `At most ${MAX_QTY_PER_LINE} of one item`) : null;
  }, [getProduct, lines]);

  const decrease = useCallback((id: string) => {
    setLines((prev) => {
      const next = { ...prev };
      if ((next[id] ?? 0) <= 1) delete next[id];
      else next[id] -= 1;
      return next;
    });
  }, []);

  const remove = useCallback((id: string) => {
    setLines((prev) => { const n = { ...prev }; delete n[id]; return n; });
  }, []);

  const clear = useCallback(() => setLines({}), []);

  const value = useMemo<CartCtx>(() => {
    let count = 0, subtotal = 0, mrpTotal = 0;
    for (const [id, q] of Object.entries(lines)) {
      const p = getProduct(id);
      if (!p) continue;
      count += q; subtotal += p.price * q; mrpTotal += p.mrp * q;
    }
    const delivery = deliveryFeeFor(subtotal, null, user ? user.firstOrder ?? null : null); // estimate; the checkout decides
    return {
      lines, ready, open, setOpen, add, decrease, setQty, remove, clear, count, subtotal,
      savings: mrpTotal - subtotal, delivery, total: subtotal + delivery,
      qty: (id) => lines[id] ?? 0,
    };
  }, [lines, ready, open, add, decrease, setQty, remove, clear, getProduct, user]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
