import type { ReactNode } from "react";
import { Icon } from "@/components/kit";

// LAYOUT FOR TEXT PAGES (About, FAQ, policies).
// `draft` shows a clear notice that the text still needs the client's / a lawyer's review.

export function InfoPage({ title, intro, draft, children }: { title: string; intro?: ReactNode; draft?: boolean; children: ReactNode }) {
  return (
    <div className="container-x max-w-3xl space-y-5 py-5 md:py-8">
      <div>
        <h1 className="h-page">{title}</h1>
        {intro && <p className="mt-1 text-muted">{intro}</p>}
      </div>
      {draft && (
        <p role="note" className="flex items-start gap-2 rounded-2xl border border-turmeric bg-turmeric-50 p-4 text-sm font-semibold text-turmeric-ink">
          <Icon name="info" className="mt-0.5 h-5 w-5 shrink-0" />
          <span>Draft for review. This page describes how the website works today. Nadendla Farms must review it, have it checked by a legal adviser, and fill in the missing details before launch.</span>
        </p>
      )}
      {children}
    </div>
  );
}

/** Marks a fact only the client can give (company name, grievance officer…). Never filled with made-up text. */
export function ToBeProvided({ what }: { what: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-turmeric-50 px-1.5 py-0.5 text-[13px] font-bold text-turmeric-ink">
      [{what} – to be provided by Nadendla Farms]
    </span>
  );
}

/** One question with its answer, opened by a tap. */
export function Faq({ q, children, id }: { q: string; children: ReactNode; id?: string }) {
  return (
    <details id={id} className="group card scroll-mt-[calc(var(--hdr)+16px)] p-4 open:shadow-card">
      <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-3 font-bold">
        {q}
        <Icon name="down" className="h-5 w-5 shrink-0 text-brand transition group-open:rotate-180" />
      </summary>
      <div className="mt-2 animate-fade-in text-sm leading-relaxed text-muted">{children}</div>
    </details>
  );
}
