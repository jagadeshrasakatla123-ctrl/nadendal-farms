import { ok, fail } from "@/lib/api";
import { publicHealth } from "@/lib/health";

// GET /api/health – is the server up and can it reach the database? For uptime monitors (e.g. UptimeRobot,
// Better Stack): check every few minutes and alert when the answer is not 200.
// Shows the payment MODE only (never any key) and no personal data.
//   200 { status: "up", database: "ok", databaseMs, uptimeSeconds, payments, time }
//   503 when the database can't be reached.
export const dynamic = "force-dynamic";

export async function GET() {
  const h = await publicHealth();
  if (h.database !== "ok") return fail(503, "db_unavailable", "Database is not reachable.");
  return ok(h);
}
