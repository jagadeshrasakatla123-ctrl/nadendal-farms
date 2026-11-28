import { apiUser, fail, isResponse, ok, pick, readJson, sameOrigin } from "@/lib/api";
import { checkCart, readCart, writeCart } from "@/lib/cart";

// GET /api/cart  – the saved cart { lines: { productId: qty } } plus a price check from the server.
// PUT /api/cart  { "lines": { "<productId>": 2 } } – replaces the saved cart (max 50 lines, 1–99 each).
// Logged-in only. Prices in the check come from the database, never from the request.
// The full bill (address, delivery, coupon, payment) is worked out at checkout.
export const dynamic = "force-dynamic";

async function withCheck(lines: Record<string, number>, userId: string) {
  if (Object.keys(lines).length === 0) return { lines, quote: null, issues: [] };
  const c = await checkCart(lines, userId);
  return { lines, quote: { subtotal: c.subtotal, deliveryFee: c.deliveryFee, total: c.total }, issues: c.issues };
}

export async function GET() {
  const user = await apiUser();
  if (isResponse(user)) return user;
  return ok(await withCheck(await readCart(user.id), user.id));
}

export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const user = await apiUser();
  if (isResponse(user)) return user;
  const body = await readJson(req);
  const lines = pick(body, "lines");
  if (!lines || typeof lines !== "object") return fail(400, "bad_body", "Send JSON: { lines: { productId: qty } }.");
  return ok(await withCheck(await writeCart(user.id, lines), user.id));
}
