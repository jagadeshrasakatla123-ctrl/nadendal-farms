import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { markAllRead } from "@/lib/actions/notifications";
import { EmptyState, Icon, type IconName } from "@/components/kit";

export const metadata: Metadata = { title: "Notifications" };

const ICON: Record<string, IconName> = {
  ORDER_PLACED: "receipt", PAYMENT_CONFIRMED: "card", ORDER_STATUS: "truck", ORDER_PROGRESS: "clock", DELIVERED: "check",
  CANCELLED: "close", REFUND: "refund", PASSWORD_CHANGED: "shield", NEW_ORDER: "leaf", DELIVERY_ASSIGNED: "truck",
};
const CHANNEL: Record<string, string> = { SENT: "sent", FAILED: "could not be sent", PENDING: "sending", NOT_CONFIGURED: "not set up", NO_ADDRESS: "no address saved" };

// NOTIFICATIONS – every message about my orders, payments and account, newest first (Notification table).
// Under each one: whether it also went out by email / SMS (only "sent" when the provider accepted it).
export default async function NotificationsPage() {
  const user = await requireUser(undefined, "/notifications");
  const items = await db.notification.findMany({
    where: { userId: user.id },
    include: { deliveries: { select: { channel: true, status: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="h-page">Notifications</h1>
        {unread > 0 && (
          <form action={markAllRead}><button type="submit" className="btn-ghost text-brand">Mark all as read ({unread})</button></form>
        )}
      </div>
      {items.length === 0 ? (
        <EmptyState icon="bell" title="No notifications yet" text="Order confirmations, payment updates and delivery news will appear here." action={{ label: "Start shopping", href: "/products" }} />
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((n) => (
            <li key={n.id} className={`flex gap-3 p-4 ${n.readAt ? "" : "bg-brand-50/60"}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-brand ring-1 ring-line"><Icon name={ICON[n.kind] ?? "bell"} className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">{n.title}{!n.readAt && <span className="chip bg-brand py-0.5 text-[10px] text-white">New</span>}</p>
                <p className="text-sm text-ink/85">{n.body}</p>
                <p className="mt-1 text-xs text-muted">
                  <time dateTime={n.createdAt.toISOString()}>{n.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</time>
                  {n.deliveries.map((d) => <span key={d.channel}> · {d.channel === "EMAIL" ? "Email" : "SMS"}: {CHANNEL[d.status] ?? d.status}</span>)}
                </p>
                {n.link && <Link href={n.link} className="mt-1 inline-flex min-h-[36px] items-center gap-1 text-sm font-bold text-brand hover:underline">Open <Icon name="next" className="h-4 w-4" /></Link>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
