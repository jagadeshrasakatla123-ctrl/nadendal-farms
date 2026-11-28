import { ok, fail, pick, readJson, sameOrigin } from "@/lib/api";
import { loginWith } from "@/lib/authFlow";

// POST /api/auth/login  { "phone": "9000000020", "password": "…" }
// Sets the same secure session cookie as the website. Rate-limited (5 wrong tries per phone per 15 min).
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const body = await readJson(req);
  if (!body) return fail(400, "bad_json", "Send JSON: { phone, password }.");
  const r = await loginWith(pick(body, "phone"), pick(body, "password"));
  if (!r.ok) return fail(r.status, r.status === 429 ? "rate_limited" : r.status === 403 ? "blocked" : "invalid_login", r.error);
  return ok({ user: { id: r.userId, role: r.role } });
}
