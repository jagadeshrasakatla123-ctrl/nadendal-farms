"use client";
// TOAST MESSAGES – small notes that slide up for a few seconds ("Added to wishlist", errors…).
// Usage:  const toast = useToast();  toast.show("Saved");  toast.show("Out of stock", "error");
// Screen readers hear them too (role="status" / role="alert").
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/kit";

type Kind = "ok" | "error" | "info";
interface Toast { id: number; text: string; kind: Kind; action?: { label: string; href: string } }
interface ToastCtx { show: (text: string, kind?: Kind, action?: Toast["action"]) => void }

const Ctx = createContext<ToastCtx | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback<ToastCtx["show"]>((text, kind = "ok", action) => {
    const id = nextId.current++;
    // The same message is not stacked twice (e.g. pressing + again at the stock limit); at most 3 on screen.
    setToasts((t) => [...t.filter((x) => !(x.text === text && x.kind === kind)).slice(-2), { id, text, kind, action }]);
    setTimeout(() => dismiss(id), kind === "error" ? 4500 : 2800);
  }, [dismiss]);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {/* Above the phone bottom bar; bottom-centre on computers */}
      <div className="pointer-events-none fixed inset-x-3 bottom-[150px] z-[70] flex flex-col items-center gap-2 md:bottom-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex w-full max-w-sm animate-toast-in items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold shadow-pop ${
              t.kind === "error" ? "bg-danger text-white" : "bg-ink text-white"
            }`}
          >
            <Icon name={t.kind === "error" ? "close" : t.kind === "info" ? "clock" : "check"} className="h-4 w-4 shrink-0" strokeWidth={2.6} />
            <span className="min-w-0 flex-1">{t.text}</span>
            {t.action && (
              <a href={t.action.href} className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-extrabold hover:bg-white/25">{t.action.label}</a>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/15">
              <Icon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast must be used inside ToastProvider");
  return c;
}
