"use client";
import Link from "next/link";

// Shown if a dashboard section fails to load. No technical details are shown (they are in the server log).
export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container-x max-w-xl py-10">
      <div className="card space-y-3 p-6 text-center">
        <h1 className="text-xl font-extrabold">This section could not be loaded</h1>
        <p className="text-sm text-muted">Please try again. If it keeps happening, check the server log or your internet connection.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={reset} className="btn-primary">Try again</button>
          <Link href="/admin" className="btn-outline">Dashboard overview</Link>
        </div>
      </div>
    </div>
  );
}
