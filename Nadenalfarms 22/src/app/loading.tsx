// Shown instantly while a page loads its data (instead of a blank screen).
export default function Loading() {
  return (
    <div className="container-x py-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="h-7 w-48 skeleton" />
      <div className="mt-2 h-4 w-72 max-w-full skeleton" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="card overflow-hidden">
            <div className="skeleton aspect-square rounded-none" />
            <div className="space-y-2 p-3">
              <div className="h-3.5 w-4/5 skeleton" />
              <div className="h-3 w-1/2 skeleton" />
              <div className="h-9 w-full skeleton rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
