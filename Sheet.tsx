"use client";
// SHEET – a pop-up panel. Slides up from the bottom on phones, appears in the centre on computers.
// Closes with the ✕ button, the Escape key, or a tap on the dark background.
// The page behind it does not scroll while it is open.
import { useEffect } from "react";
import { Icon } from "@/components/kit";

export default function Sheet({ open, onClose, title, children, labelId = "sheet-title", size = "md", footer }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; labelId?: string;
  size?: "md" | "lg"; footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby={labelId}>
      <div className="absolute inset-0 animate-fade-in bg-ink/45" onClick={onClose} aria-hidden="true" />
      <div className={`relative flex max-h-[88vh] w-full animate-sheet-up flex-col rounded-t-3xl bg-white shadow-pop ${size === "lg" ? "sm:max-w-3xl" : "sm:max-w-md"} sm:animate-toast-in sm:rounded-3xl`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 id={labelId} className="text-lg font-extrabold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-page">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className={`overflow-y-auto p-5 ${footer ? "" : "pb-[calc(1.25rem+env(safe-area-inset-bottom))]"}`}>{children}</div>
        {footer && <div className="border-t border-line bg-white px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:rounded-b-3xl">{footer}</div>}
      </div>
    </div>
  );
}
