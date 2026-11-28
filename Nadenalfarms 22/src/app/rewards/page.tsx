import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { pointsSummary } from "@/lib/loyalty";
import { rupees } from "@/lib/rules";
import { EmptyState, Icon } from "@/components/kit";

export const metadata: Metadata = { title: "Reward points" };

const TYPE: Record<string, string> = {
  EARN: "Earned", REDEEM: "Used at checkout", RETURN: "Returned (order cancelled)", EXPIRE: "Expired", TAKE_BACK: "Taken back (refund)", ADJUST: "Adjusted by Nadendla Farms",
};
const date = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// REWARD POINTS (Phase 8, module 3) – balance, points expiring soon, how points work, and every change.
// Points only change on the server, inside the same database transaction as the order they belong to.
export default async function RewardsPage() {
  const user = await requireUser(undefined, "/rewards");
  const s = await pointsSummary(user.id);
  const r = s.rules;
  return (
    <div className="container-x py-5 md:py-8">
      <h1 className="h-page mb-5">Reward points</h1>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-forest p-6 text-white shadow-card">
            <p className="relative text-sm text-[#DDE8CF]">Points you can use</p>
            <p className="tnum relative mt-1 text-4xl font-extrabold" data-points={s.balance}>{s.balance}</p>
            <p className="tnum relative mt-1 text-sm text-[#DDE8CF]">Worth {rupees(Math.floor(s.balance / r.pointsPerRupee))} off your next order</p>
            {s.expiringSoon > 0 && s.nextExpiry && <p className="relative mt-2 rounded-lg bg-white/15 px-2 py-1 text-xs">{s.expiringSoon} points expire within 30 days (first on {date(s.nextExpiry)}).</p>}
          </div>
          <section className="card p-4 text-sm">
            <h2 className="mb-2 flex items-center gap-2 font-extrabold"><Icon name="info" className="h-4 w-4 text-brand" /> How points work</h2>
            {r.enabled ? (
              <ul className="space-y-1.5 text-muted">
                <li>Earn {r.earnPer100} {r.earnPer100 === 1 ? "point" : "points"} for every ₹100 of items, when your order is delivered.</li>
                <li>{r.pointsPerRupee === 1 ? "1 point = ₹1" : `${r.pointsPerRupee} points = ₹1`} off items at checkout (not delivery charges).</li>
                <li>Points expire {r.expiryMonths} months after you earn them. The oldest are used first.</li>
                <li>Cancelled orders give your points back. A refund takes back the points that money earned.</li>
              </ul>
            ) : <p className="text-muted">Reward points are paused right now. Points you already have are kept.</p>}
          </section>
        </div>
        <section className="card p-4 sm:p-5">
          <h2 className="h-section mb-3">History</h2>
          {s.history.length === 0 ? (
            <EmptyState icon="receipt" title="No points yet" text="You earn points when an order is delivered." action={{ label: "Start shopping", href: "/" }} />
          ) : (
            <ul className="divide-y divide-line">
              {s.history.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold">{TYPE[h.type] ?? h.type}</span>
                    <span className="block truncate text-xs text-muted">{h.note} · {date(h.createdAt)}</span>
                  </span>
                  <span className={`tnum shrink-0 font-extrabold ${h.points > 0 ? "text-brand-dark" : "text-ink"}`}>{h.points > 0 ? `+${h.points}` : h.points}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
