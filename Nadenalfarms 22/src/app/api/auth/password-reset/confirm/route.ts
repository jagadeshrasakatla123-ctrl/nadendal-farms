import { ok, fail, pick, readJson, sameOrigin } from "@/lib/api";
import { resetPassword } from "@/lib/passwordReset";

// POST /api/auth/password-reset/confirm  { "token": "<from the link>", "password": "new password" }
// Sets the new password (once per link, within 30 minutes) and logs out every device.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const body = await readJson(req);
  if (!body) return fail(400, "bad_json", "Send JSON: { token, password }.");
  const r = await resetPassword(pick(body, "token"), pick(body, "password"));
  if (!r.ok) return fail(r.status, r.status === 429 ? "rate_limited" : "invalid", r.error);
  return ok({ message: r.message });
}
