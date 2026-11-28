import "server-only";
import { db } from "./db";
import { notify } from "./notify";
import { logAdmin } from "./staff";
import { allow, MINUTES } from "./ratelimit";
import { longText } from "./validate";
import { orderNumber } from "./orderDisplay";
import type { SessionUser } from "./types";
import {
  CUSTOMER_TOPICS, isSupportStatus, isSupportTopic, MAX_OPEN_REQUESTS, MAX_SUPPORT_MESSAGE, NEEDS_ORDER, statusAfterMessage,
  SUPPORT_STATUS_LABEL, TOPIC_LABEL, type SupportStatus, type SupportTopic,
} from "./supportRules";

// CUSTOMER SUPPORT (Phase 10) – support requests are the existing Enquiry rows (the Contact page saves them too),
// now with an optional order, a status and a conversation (EnquiryNote). Rules are in supportRules.ts.
// Customers only ever see and change their OWN requests; the team needs the "messages" permission.
// Nothing here refunds money: a refund request is answered by the team with the normal refund button in Orders.

export class SupportError extends Error {}
const OPEN: SupportStatus[] = ["NEW", "READ", "WAITING"];

/** A signed-in customer opens a support request (optionally about one of their own orders). */
export async function openRequest(user: SessionUser, input: { topic: unknown; orderId: unknown; message: unknown }) {
  const topic = String(input.topic ?? "");
  if (!isSupportTopic(topic) || !CUSTOMER_TOPICS.includes(topic)) throw new SupportError("Please choose what your request is about.");
  const message = longText(input.message, 10, MAX_SUPPORT_MESSAGE);
  if (!message) throw new SupportError(`Please describe the problem (10–${MAX_SUPPORT_MESSAGE} characters).`);
  const orderId = String(input.orderId ?? "").trim() || null;
  if (NEEDS_ORDER.includes(topic as SupportTopic) && !orderId) throw new SupportError("Please choose the order you want a refund for.");
  if (orderId) {
    const own = await db.order.findFirst({ where: { id: orderId, customerId: user.id }, select: { id: true } });
    if (!own) throw new SupportError("That order was not found in your orders.");
  }
  if (!(await allow(`support:user:${user.id}`, 5, MINUTES(60)))) throw new SupportError("You have opened several requests in the last hour. Please wait a little, or add to an existing request.");
  const open = await db.enquiry.count({ where: { userId: user.id, status: { in: OPEN } } });
  if (open >= MAX_OPEN_REQUESTS) throw new SupportError(`You already have ${open} open requests. Please add to one of them instead.`);
  return db.enquiry.create({
    data: { name: user.name, phone: user.phone, email: user.email ?? null, topic, message, userId: user.id, orderId },
  });
}

/** The customer adds a message to their own request. A resolved request opens again. */
export async function customerReply(user: SessionUser, enquiryId: string, raw: unknown) {
  const message = longText(raw, 2, MAX_SUPPORT_MESSAGE);
  if (!message) throw new SupportError("Please write your message.");
  if (!(await allow(`support-reply:user:${user.id}`, 20, MINUTES(60)))) throw new SupportError("Too many messages. Please wait a little.");
  return db.$transaction(async (tx) => {
    const e = await tx.enquiry.findFirst({ where: { id: enquiryId, userId: user.id } });
    if (!e) throw new SupportError("Request not found.");
    await tx.enquiryNote.create({ data: { enquiryId: e.id, authorId: user.id, authorName: user.name, fromTeam: false, message } });
    const status = statusAfterMessage(e.status, false);
    await tx.enquiry.update({ where: { id: e.id }, data: { status, closedAt: null } });
    return e.id;
  });
}

/** A team member answers. The customer sees it on the website (My support requests) and gets a notification. */
export async function teamReply(me: SessionUser, enquiryId: string, raw: unknown, nextStatus: unknown) {
  const message = longText(raw, 2, MAX_SUPPORT_MESSAGE);
  if (!message) throw new SupportError("Please write the reply.");
  const status = statusAfterMessage("READ", true, isSupportStatus(nextStatus) ? nextStatus : undefined);
  return db.$transaction(async (tx) => {
    const e = await tx.enquiry.findUnique({ where: { id: enquiryId } });
    if (!e) throw new SupportError("Request not found.");
    await tx.enquiryNote.create({ data: { enquiryId: e.id, authorId: me.id, authorName: me.name, fromTeam: true, message } });
    await tx.enquiry.update({ where: { id: e.id }, data: { status, closedAt: status === "CLOSED" ? new Date() : null } });
    if (e.userId) {
      await notify(tx, e.userId, {
        kind: "SUPPORT_REPLY",
        title: "Reply to your support request",
        body: `Nadendla Farms replied about “${TOPIC_LABEL[e.topic as SupportTopic] ?? e.topic}”: ${message.slice(0, 200)}`,
        link: `/account/support/${e.id}`,
      });
    }
    await logAdmin(tx, me, "support.reply", e.id, `${e.topic} → ${status}`);
    return { status, emailOrPhone: !e.userId ? (e.email ?? e.phone ?? "") : "" };
  });
}

/** Change the status only (e.g. "In progress", "Resolved"). */
export async function setRequestStatus(me: SessionUser, enquiryId: string, status: unknown) {
  if (!isSupportStatus(status)) throw new SupportError("Unknown status.");
  const r = await db.enquiry.updateMany({ where: { id: enquiryId }, data: { status, closedAt: status === "CLOSED" ? new Date() : null } });
  if (r.count === 0) throw new SupportError("Request not found.");
  await logAdmin(db, me, "support.status", enquiryId, SUPPORT_STATUS_LABEL[status]);
}

/** The customer's own requests, newest activity first. */
export function myRequests(userId: string) {
  return db.enquiry.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 50,
    include: { order: { select: { id: true } }, _count: { select: { notes: true } } },
  });
}

export async function myRequest(userId: string, id: string) {
  return db.enquiry.findFirst({
    where: { id, userId },
    include: { order: { select: { id: true, groupId: true, status: true } }, notes: { orderBy: { createdAt: "asc" } } },
  });
}

export const orderLabel = (id: string) => `#${orderNumber(id)}`;
