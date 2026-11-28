import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import type { Role, SessionUser } from "./types";

// LOGIN SESSIONS
// When someone logs in we create a random "ticket" (32 random bytes) and put it in an
// HttpOnly cookie. The database keeps only a fingerprint of it (HMAC with SESSION_SECRET),
// so even someone who reads the database cannot log in as anyone.
// Logging out, changing the password or being blocked deletes the ticket → the device is logged out.

const COOKIE = "nf_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16 || s === "change-me-to-a-long-random-string") {
    throw new Error("SESSION_SECRET is missing or still the example value in .env (use 32+ random characters).");
  }
  return s;
}
const fingerprint = (token: string) => createHmac("sha256", secret()).update(token).digest("hex");
/** Fingerprint of a secret token (sessions, password-reset links): only this is stored in the database. */
export const tokenFingerprint = (token: string) => fingerprint(token);

// ---- Passwords: never stored as plain text (scrypt + random salt) ----
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = scryptSync(password, salt, 64);
  const real = Buffer.from(hash, "hex");
  return real.length === test.length && timingSafeEqual(real, test);
}
/** Same time cost as a real check – used when the phone number doesn't exist, so attackers can't tell. */
export function fakePasswordCheck() {
  scryptSync("x", "0000000000000000", 64);
}

// ---- Sessions ----
export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const userAgent = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await db.session.create({
    data: { userId, tokenHash: fingerprint(token), expiresAt: new Date(Date.now() + MAX_AGE_SECONDS * 1000), userAgent },
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** Logs out THIS device. */
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: fingerprint(token) } });
  jar.delete(COOKIE);
}

/** Logs a person out everywhere (after a password change or when blocked). Optionally keeps this device. */
export async function endAllSessions(userId: string, keepCurrent = false) {
  let keep: string | undefined;
  if (keepCurrent) {
    const token = (await cookies()).get(COOKIE)?.value;
    if (token) keep = fingerprint(token);
  }
  await db.session.deleteMany({ where: { userId, ...(keep ? { tokenHash: { not: keep } } : {}) } });
}

/**
 * The logged-in person, or null. Reads fresh data from the database once per request
 * (React `cache`), so the header and the page share one lookup.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const s = await db.session.findUnique({ where: { tokenHash: fingerprint(token) }, include: { user: true } });
  if (!s) return null;
  if (s.expiresAt.getTime() < Date.now()) {
    await db.session.delete({ where: { id: s.id } }).catch(() => {});
    return null;
  }
  const u = s.user;
  if (u.blocked) return null;
  return {
    id: u.id, name: u.name, phone: u.phone, email: u.email,
    role: u.role as Role, approved: u.approved, walletBalance: u.walletBalance,
    ...(u.role === "STAFF" ? { permissions: u.permissions.split(",").map((x) => x.trim()).filter(Boolean) } : {}),
  };
});

/** Use at the top of a page. Sends the visitor to login if they are not allowed. */
export async function requireUser(roles?: Role[], nextPath = "/"): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (roles && !roles.includes(user.role)) redirect("/");
  return user;
}

/** For server actions: throws instead of redirecting. Farmers / delivery partners must also be approved. */
export async function assertRole(roles: Role[]): Promise<SessionUser> {
  const user = await getUser();
  if (!user || !roles.includes(user.role)) throw new Error("You are not allowed to do this.");
  if (!user.approved && user.role !== "CUSTOMER") throw new Error("Your account is waiting for admin approval.");
  return user;
}

/** For shopping actions: any logged-in, not-blocked person may buy. */
export async function assertLoggedIn(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) throw new Error("Please log in first.");
  return user;
}
