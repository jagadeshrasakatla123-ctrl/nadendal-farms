"use client";
// SHARED FORM PIECES
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/kit";

/** Submit button that shows "Please wait…" while the form is being sent, and can ask "Are you sure?" first. */
export function SubmitButton({ children, className = "btn-primary", pendingText = "Please wait…", confirm, disabled }: {
  children: React.ReactNode; className?: string; pendingText?: string; confirm?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
      onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}
    >
      {pending ? <><Spinner /> {pendingText}</> : children}
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`animate-spin ${className}`} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Label + input + hint/error, with the label correctly linked to the input. */
export function Field({ label, children, hint, error }: { label: string; children: React.ReactNode; hint?: string; error?: string | null }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-bold">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-xs font-semibold text-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

// The input style lives in the kit so server pages can use it too.
export { inputCls } from "@/components/kit";

/** Green "done" or red "problem" message under a form. */
export function Notice({ state }: { state?: { error?: string; ok?: string } }) {
  if (!state) return null;
  if (state.error) return <Message kind="error">{state.error}</Message>;
  if (state.ok) return <Message kind="ok">{state.ok}</Message>;
  return null;
}

export function Message({ kind, children }: { kind: "ok" | "error" | "info"; children: React.ReactNode }) {
  const cls = kind === "error" ? "bg-danger-50 text-danger" : kind === "ok" ? "bg-brand-50 text-brand-dark" : "bg-turmeric-50 text-turmeric-ink";
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${cls}`}>
      <Icon name={kind === "error" ? "close" : kind === "ok" ? "check" : "clock"} className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.4} />
      <span>{children}</span>
    </p>
  );
}

/**
 * Turns a server error into words a person can act on.
 * In a live (production) build Next.js hides the real error text for safety, so we show a
 * clear generic message there instead of a technical one.
 */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : "";
  if (!msg || /omitted in production|Server Components render|digest/i.test(msg)) {
    return "That didn't work. The order or product may have just changed – please refresh and try again.";
  }
  return msg;
}

/**
 * A form that runs a server action and shows any problem as a small message next to it,
 * instead of replacing the whole page with an error screen. Used for quick buttons in the
 * farmer, delivery and admin panels (stock update, ON/OFF, Accept order, Approve…).
 */
export function ActionForm({ action, children, className = "", okText }: {
  action: (form: FormData) => Promise<unknown>;
  children: React.ReactNode;
  className?: string;
  okText?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  return (
    <div>
      <form
        className={className}
        action={async (fd) => {
          setError(null); setOk(null);
          try {
            await action(fd);
            if (okText) { setOk(okText); setTimeout(() => setOk(null), 2500); }
            router.refresh();
          } catch (e) {
            setError(friendlyError(e));
          }
        }}
      >
        {children}
      </form>
      {error && <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">{error}</p>}
      {ok && <p role="status" className="mt-1.5 text-xs font-semibold text-brand-dark">{ok}</p>}
    </div>
  );
}
