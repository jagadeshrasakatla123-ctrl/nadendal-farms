import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_WALLET_TOPUP, MIN_WALLET_TOPUP, rupees, WALLET_RULES } from "@/lib/rules";
import { onlinePaymentStatus } from "@/lib/payments";
import { EmptyState, Icon, type IconName } from "@/components/kit";
import TopupForm from "./TopupForm";

export const metadata: Metadata = { title: "Wallet" };

const TYPE: Record<string, { label: string; icon: IconName }> = {
  TOPUP: { label: "Money added", icon: "wallet" },
  PAYMENT: { label: "Paid for an order", icon: "cart" },
  REFUND: { label: "Refund", icon: "refund" },
};

const TABS: { id: string; label: string; type?: string }[] = [
  { id: "all", label: "All" },
  { id: "added", label: "Money added", type: "TOPUP" },
  { id: "spent", label: "Payments", type: "PAYMENT" },
  { id: "refunds", label: "Refunds", type: "REFUND" },
];

// WALLET – balance, add money, how the wallet works, and every rupee in or out (filter by type).
// Money only moves on the server (src/lib/actions/shop.ts, src/lib/orders.ts); this page just shows it.
// Adding money needs online payment, which is switched on in a later phase; until then the form says so.
export default async function WalletPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser(undefined, "/wallet");
  const { show } = await searchParams;
  const tab = TABS.find((t) => t.id === show) ?? TABS[0];
  const [txns, refundTotal] = await Promise.all([
    db.walletTransaction.findMany({
      where: { userId: user.id, ...(tab.type ? { type: tab.type } : {}) },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.walletTransaction.aggregate({ where: { userId: user.id, type: "REFUND" }, _sum: { amount: true } }),
  ]);
  const refunded = refundTotal?._sum?.amount ?? 0;
  const online = onlinePaymentStatus();
  const rule = WALLET_RULES.appliesTo;
  const ruleText = rule.length === 0 ? null
    : `You need at least ${rupees(WALLET_RULES.minBalance)} in your wallet to ${rule.map((u) => (u === "WALLET_PAYMENT" ? "pay with the wallet" : u === "COD" ? "use cash on delivery" : "pre-order")).join(", ")}.`;

  return (
    <div className="container-x py-5 md:py-8">
      <h1 className="h-page mb-5">Wallet</h1>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-forest p-6 text-white shadow-card">
            <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
            <p className="relative flex items-center gap-2 text-sm text-[#DDE8CF]"><Icon name="wallet" className="h-5 w-5" /> Wallet balance</p>
            <p className="tnum relative mt-1 text-4xl font-extrabold">{rupees(user.walletBalance)}</p>
            {refunded > 0 && <p className="tnum relative mt-1 text-xs text-[#DDE8CF]">Refunds received so far: {rupees(refunded)}</p>}
          </div>
          <TopupForm online={{ available: online.available, reason: online.reason }} />
          <section className="card p-4 text-sm">
            <h2 className="mb-2 flex items-center gap-2 font-extrabold"><Icon name="info" className="h-4 w-4 text-brand" /> How the wallet works</h2>
            <ul className="space-y-1.5 text-muted">
              <li>• Add money from <b className="text-ink">{rupees(MIN_WALLET_TOPUP)}</b> up to {rupees(MAX_WALLET_TOPUP)} at a time.</li>
              <li>• Pay for an order at checkout when your balance covers the total.</li>
              {ruleText && <li>• {ruleText}</li>}
              <li>• Refunds for cancelled orders arrive here instantly.</li>
              <li>• Every rupee in or out is listed on this page.</li>
            </ul>
          </section>
        </div>

        <section className="card p-4 sm:p-5">
          <h2 className="h-section">History</h2>
          <nav aria-label="Filter history" className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1">
            {TABS.map((t) => (
              <Link key={t.id} href={t.id === "all" ? "/wallet" : `/wallet?show=${t.id}`} scroll={false} aria-current={t.id === tab.id ? "page" : undefined}
                className={`flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-semibold transition ${t.id === tab.id ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>
                {t.label}
              </Link>
            ))}
          </nav>
          {txns.length === 0 ? (
            <div className="mt-3">
              <EmptyState icon={tab.id === "refunds" ? "refund" : "wallet"} title={tab.id === "all" ? "No transactions yet" : `No ${tab.label.toLowerCase()} yet`}
                text={tab.id === "refunds" ? "Refunds from cancelled orders will appear here." : "Money you add, spend or get back will be listed here."} />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {txns.map((t) => {
                const kind = TYPE[t.type] ?? { label: t.type, icon: "wallet" as IconName };
                const plus = t.amount > 0;
                return (
                  <li key={t.id} className="flex items-center gap-3 py-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${plus ? "bg-brand-50 text-brand" : "bg-page text-muted"}`}>
                      <Icon name={kind.icon} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{t.note || kind.label}</p>
                      <p className="text-xs text-muted">{kind.label} · {t.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                        {t.reference?.startsWith("NF") && <> · <Link href={`/order-confirmation?group=${encodeURIComponent(t.reference)}`} className="font-semibold text-brand hover:underline">Order {t.reference}</Link></>}
                      </p>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className={`tnum block font-extrabold ${plus ? "text-brand-dark" : "text-ink"}`}>{plus ? "+" : "−"}{rupees(Math.abs(t.amount))}</span>
                      {t.balanceAfter !== null && <span className="tnum block text-[11px] text-muted">Balance {rupees(t.balanceAfter)}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
