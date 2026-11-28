import { db } from "@/lib/db";
import { apiUser, fail, isResponse, ok, pick, readJson, sameOrigin } from "@/lib/api";
import { saveEnquiry } from "@/lib/actions/enquiry";
import { isSupportStatus } from "@/lib/supportRules";

// POST /api/enquiries  { name, phone?, email?, topic: ORDER|COMPLAINT|FARMER|DELIVERY|BULK|OTHER, message }
//   Public contact form. Needs a phone or an email. Max 5 per hour per network.
// GET  /api/enquiries?status=NEW|READ|WAITING|CLOSED – admin only (the newest 100, with their replies).
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const body = await readJson(req, 8 * 1024);
  if (!body) return fail(400, "bad_json", "Send JSON: { name, phone or email, topic, message }.");
  if (pick(body, "website")) return ok({ id: null }); // spam trap
  const r = await saveEnquiry({ name: pick(body, "name"), phone: pick(body, "phone"), email: pick(body, "email"), topic: pick(body, "topic"), message: pick(body, "message") });
  if (!r.ok) return fail(r.status, r.status === 429 ? "rate_limited" : "invalid", r.error);
  return ok({ id: r.id }, { status: 201 });
}

export async function GET(req: Request) {
  const user = await apiUser(["ADMIN"]);
  if (isResponse(user)) return user;
  const status = new URL(req.url).searchParams.get("status");
  const enquiries = await db.enquiry.findMany({
    where: isSupportStatus(status) ? { status } : {},
    include: { notes: { orderBy: { createdAt: "asc" } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return ok({ enquiries });
}
