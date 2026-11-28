import { ok, fail, sameOrigin } from "@/lib/api";
import { endSession } from "@/lib/auth";

// POST /api/auth/logout – ends this device's session.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  await endSession();
  return ok();
}
