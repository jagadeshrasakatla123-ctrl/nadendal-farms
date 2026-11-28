import { fail, ok, pick, readJson, sameOrigin } from "@/lib/api";
import { allow, clientIp, MINUTES } from "@/lib/ratelimit";
import { logError } from "@/lib/errorLog";

// POST /api/errors  { message, path, digest? }
//   The website's own error page reports errors that happened in the BROWSER (server errors are caught by
//   src/instrumentation.ts). Same website only, at most 10 reports per 10 minutes per network, small bodies only.
//   The message is cleaned of phone numbers, emails and secrets before it is saved.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const body = await readJson(req, 4 * 1024);
  if (!body) return fail(400, "bad_json", "Send JSON: { message, path }.");
  const ip = await clientIp();
  if (!(await allow(`errors:ip:${ip}`, 10, MINUTES(10)))) return ok({ saved: false }); // quietly ignore floods
  const message = String(pick(body, "message") ?? "").slice(0, 500);
  if (!message) return fail(400, "invalid", "message is required.");
  const digest = String(pick(body, "digest") ?? "").slice(0, 40) || null;
  await logError("CLIENT", pick(body, "path"), message, digest);
  return ok({ saved: true });
}
