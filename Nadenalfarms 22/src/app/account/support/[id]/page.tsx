import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { myRequest } from "@/lib/support";
import { orderNumber, orderWhen } from "@/lib/orderDisplay";
import { STATUS_LABEL, type OrderStatus } from "@/lib/rules";
import { statusLabel, topicLabel } from "@/lib/supportRules";
import { Icon } from "@/components/kit";
import { ReplyForm } from "../SupportForms";

export const metadata: Metadata = { title: "Support request", robots: { index: false } };

// ONE SUPPORT REQUEST – the conversation with the team. Only the person who opened it can see it.
export default async function SupportRequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(undefined, `/account/support/${id}`);
  const r = await myRequest(user.id, id);
  if (!r) notFound();

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <Link href="/account/support" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"><Icon name="back" className="h-4 w-4" /> My support requests</Link>
      {sp.sent && <p role="status" className="card border-brand bg-brand-50 p-3 text-sm font-semibold text-brand-dark">Your request has reached our team. We&apos;ll reply here.</p>}
      <section className="card space-y-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="text-xl font-extrabold">{topicLabel(r.topic)}</h1>
          <span className="chip bg-page text-ink">{statusLabel(r.status)}</span>
        </div>
        <p className="text-xs text-muted">Opened {orderWhen(r.createdAt)}</p>
        {r.order && <p className="text-sm">About order <Link href={`/orders/${r.order.id}`} className="font-mono font-bold text-brand hover:underline">#{orderNumber(r.order.id)}</Link> · {STATUS_LABEL[r.order.status as OrderStatus] ?? r.order.status}</p>}
        <p className="whitespace-pre-line rounded-xl bg-page p-3 text-sm">{r.message}</p>
      </section>

      {r.notes.length > 0 && (
        <ol className="space-y-2" aria-label="Conversation">
          {r.notes.map((n) => (
            <li key={n.id} className={`card p-3 text-sm ${n.fromTeam ? "border-brand bg-brand-50" : ""}`}>
              <p className="text-xs font-bold">{n.fromTeam ? "Nadendla Farms" : "You"} · <span className="font-normal text-muted">{orderWhen(n.createdAt)}</span></p>
              <p className="mt-1 whitespace-pre-line">{n.message}</p>
            </li>
          ))}
        </ol>
      )}

      <section className="card p-4 sm:p-5">
        {r.status === "CLOSED" && <p className="mb-3 text-sm text-muted">This request is marked resolved. Write again if you still need help – it will open again.</p>}
        <ReplyForm id={r.id} />
      </section>
    </div>
  );
}
