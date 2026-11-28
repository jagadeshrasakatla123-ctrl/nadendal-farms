import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { myRequests } from "@/lib/support";
import { orderNumber, orderWhen } from "@/lib/orderDisplay";
import { CUSTOMER_TOPICS, statusLabel, TOPIC_LABEL, topicLabel } from "@/lib/supportRules";
import { Icon } from "@/components/kit";
import { NewRequestForm } from "./SupportForms";

export const metadata: Metadata = { title: "My support requests", robots: { index: false } };

const STATUS_CLS: Record<string, string> = { NEW: "bg-turmeric-50 text-turmeric-ink", READ: "bg-brand-50 text-brand-dark", WAITING: "bg-sky-100 text-ink", CLOSED: "bg-page text-muted" };

// MY SUPPORT REQUESTS (Phase 10) – questions, complaints and refund requests, each with its own conversation
// with the Nadendla Farms team. ?order=<id> starts a request about that order (from the order page).
export default async function SupportPage({ searchParams }: { searchParams: Promise<{ order?: string; topic?: string }> }) {
  const user = await requireUser(undefined, "/account/support");
  const sp = await searchParams;
  const [requests, orders] = await Promise.all([
    myRequests(user.id),
    db.order.findMany({ where: { customerId: user.id }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, createdAt: true, total: true, farmer: { select: { farmName: true, name: true } } } }),
  ]);
  const orderOptions = orders.map((o) => ({ id: o.id, label: `#${orderNumber(o.id)} · ${o.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} · ₹${o.total} · ${o.farmer.farmName ?? o.farmer.name}` }));
  const preselect = orders.some((o) => o.id === sp.order) ? sp.order : undefined;

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <Link href="/account" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"><Icon name="back" className="h-4 w-4" /> My profile</Link>
      <h1 className="h-page">My support requests</h1>

      <section className="card space-y-3 p-4 sm:p-5">
        <h2 className="h-section">New request</h2>
        <p className="text-sm text-muted">Questions about an order, complaints and refund requests. Our team replies here, and you get a notification.</p>
        <NewRequestForm topics={CUSTOMER_TOPICS.map((t) => ({ id: t, label: TOPIC_LABEL[t] }))} orders={orderOptions} orderId={preselect} topic={sp.topic} />
      </section>

      <section className="space-y-2">
        <h2 className="h-section">Your requests</h2>
        {requests.length === 0 ? <p className="text-sm text-muted">You haven&apos;t opened any requests yet.</p> : (
          <ul className="card divide-y divide-line">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/account/support/${r.id}`} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-page">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{topicLabel(r.topic)}{r.order && <span className="font-mono text-sm font-normal text-muted"> · #{orderNumber(r.order.id)}</span>}</span>
                    <span className="block truncate text-sm text-muted">{r.message}</span>
                    <span className="block text-xs text-muted">Updated {orderWhen(r.updatedAt)}{r._count.notes > 0 && ` · ${r._count.notes} message${r._count.notes === 1 ? "" : "s"}`}</span>
                  </span>
                  <span className={`chip shrink-0 ${STATUS_CLS[r.status] ?? "bg-page text-muted"}`}>{r.status === "WAITING" ? "Reply from us" : statusLabel(r.status)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
