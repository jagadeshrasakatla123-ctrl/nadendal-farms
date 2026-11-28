import { timingSafeEqual } from "node:crypto";
import { apiUser, fail, isResponse, ok, sameOrigin } from "@/lib/api";
import { reconcilePayments } from "@/lib/reconcile";
import { pruneErrorLog } from "@/lib/errorLog";

// POST /api/payments/reconcile – checks online payments that never finished (see src/lib/reconcile.ts).
// Allowed for: a scheduled job sending header "x-cron-secret: <CRON_SECRET>", or a logged-in admin.
// Also deletes error-log entries older than 90 days (Phase 10), so the log never grows without limit.
export const dynamic = "force-dynamic";

function cronAllowed(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = req.headers.get("x-cron-secret") ?? "";
  return secret.length >= 16 && got.length === secret.length && timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

export async function POST(req: Request) {
  if (!cronAllowed(req)) {
    if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
    const user = await apiUser(["ADMIN"]);
    if (isResponse(user)) return user;
  }
  const report = await reconcilePayments();
  const errorLogRemoved = await pruneErrorLog().catch(() => 0);
  return ok({ report, errorLogRemoved });
}
