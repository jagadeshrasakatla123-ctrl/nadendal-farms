import { ok, fail, pick, readJson, sameOrigin } from "@/lib/api";
import { requestPasswordReset } from "@/lib/passwordReset";

// POST /api/auth/password-reset  { "phone": "9876543210" }
// Sends a one-time reset link by SMS / email when those are set up (503 with an explanation when not).
// The answer is the same whether or not the number is registered.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const body = await readJson(req);
  if (!body) return fail(400, "bad_json", "Send JSON: { phone }.");
  const r = await requestPasswordReset(pick(body, "phone"));
  if (!r.ok) return fail(r.status, r.status === 429 ? "rate_limited" : r.status === 503 ? "not_configured" : "invalid", r.error);
  return ok({ message: r.message });
}
