// Shown while an admin dashboard section loads.
export default function AdminLoading() {
  return (
    <div className="container-x space-y-4 py-5 md:py-8" aria-busy="true" aria-label="Loading the dashboard">
      <div className="skeleton h-8 w-56" />
      <div className="skeleton h-11 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20 rounded-2xl" />)}</div>
      <div className="skeleton h-64 rounded-2xl" />
    </div>
  );
}
