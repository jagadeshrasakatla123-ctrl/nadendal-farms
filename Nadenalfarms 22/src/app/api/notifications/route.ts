import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { apiUser, fail, isResponse, ok, sameOrigin } from "@/lib/api";

// GET  /api/notifications            – my latest notifications (?unread=1 for unread only), with email/SMS delivery status
// POST /api/notifications            – mark all my notifications as read
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await apiUser();
  if (isResponse(user)) return user;
  const unreadOnly = req.nextUrl.searchParams.get("unread") === "1";
  const items = await db.notification.findMany({
    where: { userId: user.id, ...(unreadOnly ? { readAt: null } : {}) },
    select: { id: true, kind: true, title: true, body: true, link: true, readAt: true, createdAt: true, deliveries: { select: { channel: true, status: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return ok({ notifications: items, unread: await db.notification.count({ where: { userId: user.id, readAt: null } }) });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const user = await apiUser();
  if (isResponse(user)) return user;
  const r = await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  return ok({ markedRead: r.count });
}
