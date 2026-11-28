import Link from "next/link";
import { db } from "@/lib/db";
import { setEnquiryStatus, teamSupportReply } from "@/lib/actions/support";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState } from "@/components/kit";
import { orderNumber } from "@/lib/orderDisplay";
import { STATUS_LABEL, type OrderStatus } from "@/lib/rules";
import { feedbackSummary, isSupportStatus, isSupportTopic, statusLabel, SUPPORT_STATUSES, SUPPORT_TOPICS, TOPIC_LABEL, topicLabel } from "@/lib/supportRules";
import { Pager } from "./team";

// ADMIN → SUPPORT (Phase 10; was "Messages"). Contact-page messages and customers' support requests in one inbox:
// complaints, order questions and refund requests, each with a status and a conversation. Refund requests are
// answered with the normal refund button in Orders – nothing is refunded from here. Plus customer feedback.

const ist = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const PER_PAGE = 20;
const STATUS_CLS: Record<string, string> = { NEW: "bg-turmeric text-ink", READ: "bg-brand-50 text-brand-dark", WAITING: "bg-sky-100 text-ink", CLOSED: "bg-page text-muted" };
const small = "h-9 rounded-lg border border-line px-2 text-sm";

export async function SupportTab({ view, status, topic, page }: { view?: string; status?: string; topic?: string; page: number }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Link href="/admin?tab=messages" className={`chip h-9 px-4 ${view !== "feedback" ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>Support requests</Link>
        <Link href="/admin?tab=messages&view=feedback" className={`chip h-9 px-4 ${view === "feedback" ? "bg-brand text-white" : "bg-white ring-1 ring-line"}`}>Customer feedback</Link>
      </div>
      {view === "feedback" ? <FeedbackView page={page} /> : <RequestsView status={status} topic={topic} page={page} />}
    </div>
  );
}

async function RequestsView({ status, topic, page }: { status?: string; topic?: string; page: number }) {
  const st = status === "all" ? null : isSupportStatus(status) ? status : "open";
  const tp = isSupportTopic(topic) ? topic : null;
  const where = {
    ...(st === "open" ? { status: { in: ["NEW", "READ", "WAITING"] } } : st ? { status: st } : {}),
    ...(tp ? { topic: tp } : {}),
  };
  const [total, rows, counts] = await Promise.all([
    db.enquiry.count({ where }),
    db.enquiry.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { notes: { orderBy: { createdAt: "asc" } }, order: { select: { id: true, groupId: true, status: true, total: true, amountPaid: true, amountRefunded: true } } },
    }),
    db.enquiry.groupBy({ by: ["status"], _count: true }),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const rank: Record<string, number> = { NEW: 0, READ: 1, WAITING: 2, CLOSED: 3 };
  const list = [...rows].sort((a, b) => (rank[a.status] ?? 4) - (rank[b.status] ?? 4));
  const href = (over: Record<string, string | undefined>) => {
    const u = new URLSearchParams({ tab: "messages", ...(status ? { status } : {}), ...(tp ? { topic: tp } : {}) });
    for (const [k, v] of Object.entries(over)) { if (v) u.set(k, v); else u.delete(k); }
    return `/admin?${u}`;
  };

  return (
    <div className="space-y-3">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {[["open", `Open (${n("NEW") + n("READ") + n("WAITING")})`], ...SUPPORT_STATUSES.map((s) => [s, `${statusLabel(s)} (${n(s)})`]), ["all", "All"]].map(([k, label]) => (
          <Link key={k} href={href({ status: k === "open" ? undefined : k, page: undefined })} aria-current={(st ?? "all") === k ? "page" : undefined}
            className={`flex h-10 shrink-0 items-center rounded-full border px-4 text-[13px] font-semibold ${(st ?? "all") === k ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>{label}</Link>
        ))}
      </div>
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="messages" />
        {status && <input type="hidden" name="status" value={status} />}
        <select name="topic" defaultValue={tp ?? ""} aria-label="Topic" className="h-10 rounded-xl border border-line px-2 text-sm">
          <option value="">All topics</option>{SUPPORT_TOPICS.map((t) => <option key={t} value={t}>{TOPIC_LABEL[t]}</option>)}
        </select>
        <button type="submit" className="btn-outline h-10 min-h-0 text-sm">Apply</button>
      </form>
      <p className="text-sm text-muted">From the Contact page and from customers&apos; <b>My support requests</b> page. A reply is shown to the customer on the website (and in their notifications). For Contact-page messages without an account, reply by phone or email. <b className="tnum text-ink">{total}</b> request{total === 1 ? "" : "s"}.</p>
      {list.length === 0 && <EmptyState icon="chat" title={st === "open" && !tp ? "No open requests" : "Nothing matches"} text="New messages and support requests appear here." />}
      {list.map((m) => (
        <article key={m.id} className={`card space-y-3 p-4 ${m.status === "NEW" ? "border-brand ring-1 ring-brand" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-extrabold">{m.name} <span className="chip ml-1 bg-page text-muted">{topicLabel(m.topic)}</span></p>
              <p className="text-xs text-muted">Opened {ist(m.createdAt)}{m.userId ? " · customer account" : " · Contact page"}</p>
            </div>
            <span className={`chip ${STATUS_CLS[m.status] ?? "bg-page text-muted"}`}>{statusLabel(m.status)}</span>
          </div>
          {m.order && (
            <p className="flex flex-wrap items-center gap-2 rounded-xl bg-page p-2 text-sm">
              <span>Order <Link href={`/orders/${m.order.id}`} className="font-mono font-bold hover:text-brand">#{orderNumber(m.order.id)}</Link> · {STATUS_LABEL[m.order.status as OrderStatus] ?? m.order.status} · paid ₹{m.order.amountPaid}{m.order.amountRefunded > 0 ? ` · refunded ₹${m.order.amountRefunded}` : ""}</span>
              {m.topic === "REFUND" && <Link href={`/admin?tab=orders&q=${encodeURIComponent(m.order.groupId)}`} className="font-bold text-brand hover:underline">Open in Orders to refund →</Link>}
            </p>
          )}
          <p className="whitespace-pre-line text-sm">{m.message}</p>
          {m.notes.length > 0 && (
            <ol className="space-y-2 border-l-2 border-brand-50 pl-3">
              {m.notes.map((x) => (
                <li key={x.id} className={`rounded-xl p-2 text-sm ${x.fromTeam ? "bg-brand-50" : "bg-page"}`}>
                  <p className="text-xs font-bold">{x.fromTeam ? `${x.authorName} (team)` : x.authorName} · <span className="font-normal text-muted">{ist(x.createdAt)}</span></p>
                  <p className="whitespace-pre-line">{x.message}</p>
                </li>
              ))}
            </ol>
          )}
          <p className="flex flex-wrap gap-3 text-sm">
            {m.phone && <a href={`tel:${m.phone}`} className="font-semibold text-brand hover:underline">{m.phone}</a>}
            {m.email && <a href={`mailto:${m.email}`} className="font-semibold text-brand hover:underline">{m.email}</a>}
          </p>
          {m.userId && (
            <ActionForm key={`${m.id}-${m.notes.length}`} action={teamSupportReply} okText="Reply sent" className="space-y-2">
              <input type="hidden" name="id" value={m.id} />
              <textarea name="message" required minLength={2} maxLength={2000} rows={2} placeholder="Write a reply the customer will see…" aria-label="Reply" className="w-full rounded-xl border border-line p-2 text-sm" />
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-muted">Then mark as
                  <select name="status" defaultValue="WAITING" className={`${small} ml-1`}>
                    <option value="WAITING">Waiting for customer</option><option value="READ">In progress</option><option value="CLOSED">Resolved</option>
                  </select>
                </label>
                <SubmitButton className="btn-primary h-9 min-h-0 px-4 text-xs" pendingText="Sending…">Send reply</SubmitButton>
              </div>
            </ActionForm>
          )}
          <div className="flex flex-wrap gap-2">
            {(["READ", "WAITING", "CLOSED", "NEW"] as const).filter((s) => s !== m.status).map((s) => (
              <ActionForm key={s} action={setEnquiryStatus}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="status" value={s} />
                <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…">{s === "READ" ? "Mark in progress" : s === "WAITING" ? "Waiting for customer" : s === "CLOSED" ? "Resolve" : "Mark new"}</SubmitButton>
              </ActionForm>
            ))}
          </div>
        </article>
      ))}
      <Pager page={page} total={total} perPage={PER_PAGE} href={(p) => href({ page: p > 1 ? String(p) : undefined })} />
    </div>
  );
}

async function FeedbackView({ page }: { page: number }) {
  const [all, total, rows] = await Promise.all([
    db.feedback.findMany({ select: { rating: true } }),
    db.feedback.count(),
    db.feedback.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      include: { customer: { select: { name: true } }, order: { select: { id: true, farmer: { select: { farmName: true, name: true } } } } },
    }),
  ]);
  const s = feedbackSummary(all);
  if (total === 0) return <EmptyState icon="heart" title="No feedback yet" text="Customers can rate an order (1–5 stars) after it is delivered. Ratings appear here." />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Ratings from customers after delivery – seen only by the team, never shown on the website.</p>
      <div className="card flex flex-wrap items-center gap-6 p-4">
        <p><span className="tnum text-3xl font-extrabold">{s.average.toFixed(1)}</span> <span className="text-sm text-muted">average from {s.total} rating{s.total === 1 ? "" : "s"}</span></p>
        <ul className="tnum flex flex-wrap gap-3 text-sm">{s.counts.map((c, i) => <li key={i}><b>{i + 1}★</b> {c}</li>).reverse()}</ul>
      </div>
      <div className="card divide-y divide-line">
        {rows.map((f) => (
          <div key={f.id} className="flex flex-wrap items-start justify-between gap-2 p-3 text-sm">
            <div className="min-w-0">
              <p><b className="text-turmeric-ink" aria-label={`${f.rating} out of 5`}>{"★".repeat(f.rating)}<span className="text-line">{"★".repeat(5 - f.rating)}</span></b> · {f.customer.name} · <Link href={`/orders/${f.order.id}`} className="font-mono font-bold hover:text-brand">#{orderNumber(f.order.id)}</Link> · {f.order.farmer.farmName ?? f.order.farmer.name}</p>
              {f.comment && <p className="mt-1 whitespace-pre-line">{f.comment}</p>}
            </div>
            <span className="text-xs text-muted">{ist(f.createdAt)}</span>
          </div>
        ))}
      </div>
      <Pager page={page} total={total} perPage={PER_PAGE} href={(p) => `/admin?tab=messages&view=feedback${p > 1 ? `&page=${p}` : ""}`} />
    </div>
  );
}
