import { ok, fail, pick, readJson, sameOrigin } from "@/lib/api";
import { registerWith } from "@/lib/authFlow";

// POST /api/auth/register  { "name": "…", "phone": "9876543210", "password": "…", "role"?: "CUSTOMER" | "FARMER" | "DELIVERY",
//                            "farmName"?: "…", "location"?: "…" }
// Creates the account and logs in (same secure cookie as the website). Nobody can sign up as ADMIN.
// Farmers and delivery partners wait for admin approval. Rate-limited (10 sign-ups per network per hour).
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const body = await readJson(req);
  if (!body) return fail(400, "bad_json", "Send JSON: { name, phone, password }.");
  const r = await registerWith({
    name: pick(body, "name"), phone: pick(body, "phone"), password: pick(body, "password"),
    role: pick(body, "role"), farmName: pick(body, "farmName"), location: pick(body, "location"),
  });
  if (!r.ok) return fail(r.status, r.status === 429 ? "rate_limited" : r.status === 409 ? "already_registered" : "invalid", r.error);
  return ok({ user: { id: r.userId, role: r.role } }, { status: 201 });
}
