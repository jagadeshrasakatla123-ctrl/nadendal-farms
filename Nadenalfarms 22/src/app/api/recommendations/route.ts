import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { buyAgain, forCart, forProduct } from "@/lib/recommend";

// GET /api/recommendations – suggestions learned from real orders (module 2). Only product ids are returned;
// load the products themselves from /api/products/:id.
//   ?product=<id>        "Frequently bought together" (null when real orders don't show it yet)
//   ?cart=<id>,<id>,…    "Customers also bought" (falls back to current best sellers)
//   ?buyAgain=1          the signed-in customer's own earlier products that are on sale now (401 when signed out)
export const dynamic = "force-dynamic";
const isId = (v: string) => /^[a-z0-9]{10,40}$/i.test(v);

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("product")) {
    const id = sp.get("product")!;
    if (!isId(id)) return fail(400, "bad_product", "Unknown product id.");
    return ok({ recommendation: await forProduct(id) });
  }
  if (sp.get("cart")) {
    const ids = sp.get("cart")!.split(",").filter(isId).slice(0, 50);
    if (!ids.length) return fail(400, "bad_cart", "Send product ids separated by commas.");
    return ok({ recommendation: await forCart(ids) });
  }
  if (sp.get("buyAgain") === "1") {
    const user = await getUser();
    if (!user) return fail(401, "login_required", "Log in to see your earlier products.");
    return ok({ recommendation: user.role === "CUSTOMER" ? await buyAgain(user.id) : null });
  }
  return fail(400, "bad_request", "Use ?product=, ?cart= or ?buyAgain=1.");
}
