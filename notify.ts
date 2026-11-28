import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { logError } from "./errorLog";
import { emailConfig, sendEmail, sendSms, smsConfig } from "./messaging";
import { SITE } from "./site";

// NOTIFICATIONS
// 1. notify() writes the notification (shown on /notifications) and one delivery row per channel – inside the
//    same database transaction as the order change, so a notification exists only if the change was saved.
// 2. deliverPending() then sends the emails / SMS through src/lib/messaging.ts (a moment after the change,
//    from the "Send pending messages" button in the admin panel, and from the stuck-payment check).
// Deliveries without provider keys are saved as NOT_CONFIGURED – never as SENT.

type Client = Prisma.TransactionClient | typeof db;
export type NotifyKind = "ORDER_PLACED" | "PAYMENT_CONFIRMED" | "ORDER_STATUS" | "ORDER_PROGRESS" | "DELIVERED" | "CANCELLED" | "REFUND" | "PASSWORD_CHANGED" | "NEW_ORDER" | "DELIVERY_ASSIGNED" | "LOW_STOCK" | "BACK_IN_STOCK" | "SUPPORT_REPLY";

/** Messages that also go out by email / SMS (others stay on the website only). */
const OUTSIDE: NotifyKind[] = ["ORDER_PLACED", "PAYMENT_CONFIRMED", "ORDER_STATUS", "DELIVERED", "CANCELLED", "REFUND", "PASSWORD_CHANGED"];

export interface NotifyInput {
  kind: NotifyKind;
  title: string;
  body: string;
  link?: string | null;
  /** variables for the SMS template, e.g. { order: "NF2K…", status: "Packed" } */
  sms?: Record<string, string>;
}

export async function notify(client: Client, userId: string, n: NotifyInput) {
  const user = await client.user.findUnique({ where: { id: userId }, select: { name: true, phone: true, email: true } });
  if (!user) return null;
  const deliveries: { channel: string; to: string; provider: string; status: string }[] = [];
  if (OUTSIDE.includes(n.kind)) {
    const e = emailConfig();
    deliveries.push({ channel: "EMAIL", to: user.email ?? "", provider: e ? e.provider : "", status: !e ? "NOT_CONFIGURED" : user.email ? "PENDING" : "NO_ADDRESS" });
    const s = smsConfig(n.kind);
    deliveries.push({ channel: "SMS", to: user.phone, provider: s ? s.provider : "", status: !s || !s.template ? "NOT_CONFIGURED" : "PENDING" });
  }
  const row = await client.notification.create({
    data: {
      userId, kind: n.kind, title: n.title.slice(0, 120), body: n.body.slice(0, 1000), link: n.link ?? null,
      deliveries: deliveries.length ? { create: deliveries } : undefined,
    },
  });
  // The SMS template variables are rebuilt from the notification when sending (smsVars below).
  if (deliveries.some((d) => d.status === "PENDING")) scheduleDelivery();
  return row;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Send shortly after the current database transaction has finished. */
export function scheduleDelivery(delayMs = 1500) {
  if (process.env.NOTIFY_AUTO_SEND === "no" || timer) return;
  timer = setTimeout(() => { timer = null; deliverPending().catch((e) => logError("NOTIFY", "deliverPending", e)); }, delayMs);
  (timer as { unref?: () => void }).unref?.();
}

const smsVars = (n: { title: string; body: string; link: string | null }, name: string) => {
  const order = n.body.match(/\bNF[0-9A-Z]{6,}\b/)?.[0] ?? n.title.match(/#[0-9A-Z]{6}/)?.[0] ?? "";
  return { name: name.split(" ")[0].slice(0, 30), order, status: n.title.slice(0, 30), message: n.body.slice(0, 120) };
};

/** Sends up to `limit` waiting emails / SMS. Each is tried at most 3 times. */
export async function deliverPending(limit = 25) {
  const rows = await db.notificationDelivery.findMany({
    where: { status: "PENDING", attempts: { lt: 3 } },
    include: { notification: { include: { user: { select: { name: true } } } } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  let sent = 0, failed = 0;
  for (const d of rows) {
    // Claim the row first so two senders never send the same message twice.
    const claim = await db.notificationDelivery.updateMany({ where: { id: d.id, status: "PENDING", attempts: d.attempts }, data: { attempts: d.attempts + 1 } });
    if (claim.count === 0) continue;
    const n = d.notification;
    const link = n.link ? `${appUrl() ?? ""}${n.link}` : "";
    const r = d.channel === "EMAIL"
      ? await sendEmail(d.to, `${n.title} – ${SITE.name}`, `${n.body}${link ? `\n\n${link}` : ""}\n\n${SITE.name}`)
      : await sendSms(d.to, n.kind, { ...smsVars(n, n.user.name), link });
    if (r.ok) { sent++; await db.notificationDelivery.update({ where: { id: d.id }, data: { status: "SENT", providerRef: r.providerRef, error: null } }); }
    else {
      failed++;
      const giveUp = !r.retry || d.attempts + 1 >= 3;
      await db.notificationDelivery.update({ where: { id: d.id }, data: { status: giveUp ? "FAILED" : "PENDING", error: r.error } });
    }
  }
  return { checked: rows.length, sent, failed };
}

/** The website's public address for links in messages (APP_URL in .env, e.g. https://nadendlafarms.in). */
export function appUrl(): string | null {
  const u = process.env.APP_URL?.trim().replace(/\/$/, "");
  return u && /^https?:\/\//.test(u) ? u : null;
}
