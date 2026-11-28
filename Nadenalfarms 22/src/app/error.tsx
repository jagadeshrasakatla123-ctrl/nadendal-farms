"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Icon } from "@/components/kit";
import { friendlyError } from "@/components/ui";

// Friendly message when something goes wrong while loading a page.
// Errors that happened in the browser are reported to the error log (Admin → System health).
// Server errors (they have a digest code) are already logged on the server, so they are not sent again.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (error.digest) return;
    try {
      fetch("/api/errors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: `${error.name}: ${error.message}`.slice(0, 500), path: window.location.pathname }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // reporting must never cause another error
    }
  }, [error]);

  return (
    <div className="container-x flex flex-col items-center py-14 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-50 text-danger">
        <Icon name="close" className="h-8 w-8" />
      </span>
      <h1 className="h-page mt-4">Something didn&apos;t work</h1>
      <p className="mt-2 max-w-md text-muted">{friendlyError(error)}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="btn-primary">Try again</button>
        <Link href="/" className="btn-outline">Go to the shop</Link>
      </div>
      {error.digest && <p className="mt-4 text-xs text-muted">Error code: {error.digest}</p>}
    </div>
  );
}
