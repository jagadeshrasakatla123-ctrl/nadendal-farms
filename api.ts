import "server-only";
import { NextResponse } from "next/server";
import { getUser } from "./auth";
import type { Role, SessionUser } from "./types";

// HELPERS FOR /api ROUTES
// Every API answer is JSON: { ok: true, ...data } or { ok: false, error: { code, message } }.
// Logged-in requests use the same secure session cookie as the website.

export function ok(data: Record<string, unknown> = {}, init?: { status?: number }) {
  return NextResponse.json({ ok: true, ...data }, { status: init?.status ?? 200, headers: { "Cache-Control": "no-store" } });
}

export function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Login check for API routes. Returns the person, or a ready-made 401/403 answer. */
export async function apiUser(roles?: Role[]): Promise<SessionUser | Response> {
  const user = await getUser();
  if (!user) return fail(401, "unauthenticated", "Please log in.");
  if (roles && !roles.includes(user.role)) return fail(403, "forbidden", "You are not allowed to do this.");
  if (roles && user.role !== "CUSTOMER" && !user.approved) return fail(403, "not_approved", "Your account is waiting for admin approval.");
  return user;
}
export const isResponse = (x: unknown): x is Response => x instanceof Response;

/**
 * Blocks cross-site form/fetch attacks (CSRF) on requests that change data with a cookie:
 * if the browser says the request came from another website, refuse it.
 */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true; // not a browser cross-site request (apps, curl, server-to-server)
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Reads a JSON body (max 32 KB). Returns null if it is missing, too big or not JSON. */
export async function readJson(req: Request, maxBytes = 32 * 1024): Promise<unknown | null> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) return null;
  const raw = await req.text();
  if (raw.length > maxBytes) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export const pick = (o: unknown, key: string): unknown => (o && typeof o === "object" ? (o as Record<string, unknown>)[key] : undefined);
