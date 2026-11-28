import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api";
import { serviceabilityFor } from "@/lib/checkout";
import { isIndianPin } from "@/lib/checkoutRules";
import { allow, clientIp, MINUTES } from "@/lib/ratelimit";

// GET /api/delivery/check?pin=522601 – do we deliver to this PIN code?
// Answers from the admin's delivery areas (ServiceArea table). While none are set up it says so
// (mode "NOT_CONFIGURED") and promises nothing. Never returns other areas' details.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const pin = (req.nextUrl.searchParams.get("pin") ?? "").trim();
  if (!isIndianPin(pin)) return fail(400, "bad_pin", "Enter a valid 6-digit PIN code.");
  if (!(await allow(`pincheck:ip:${await clientIp()}`, 60, MINUTES(10)))) return fail(429, "rate_limited", "Too many checks. Please wait a few minutes.");
  const s = await serviceabilityFor(pin);
  return ok({
    pin, mode: s.mode, serviceable: s.serviceable, message: s.message, estimate: s.estimate, codAvailable: s.codAvailable,
    minOrderValue: s.area?.minOrderValue ?? null,
  });
}
