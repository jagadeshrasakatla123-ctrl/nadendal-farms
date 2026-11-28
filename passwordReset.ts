import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { endAllSessions, hashPassword, tokenFingerprint } from "./auth";
import { emailConfig, sendEmail, sendSms, smsConfig } from "./messaging";
import { appUrl, notify } from "./notify";
import { allow, clientIp, MINUTES } from "./ratelimit";
import { cleanPhone, isMobile, passwordProblem } from "./validate";
import { SITE } from "./site";

// PASSWORD RESET
// - A one-time link (random 32-byte token) that works for 30 minutes. Only its fingerprint is stored.
// - Sent by SMS (MSG91 template PASSWORD_RESET) and/or email (Resend, if the person saved an email) –
//   only when those are set up. Until then the website says so, and the admin can make a link
//   (People tab) to pass on to the person after checking who they are.
// - Using the link sets the new password, logs out every device and cancels the other links.
// - The answer never says whether a phone number is registered.

export const RESET_MINUTES = 30;

export function resetChannels() {
  return { sms: !!smsConfig("PASSWORD_RESET")?.template, email: !!emailConfig() };
}

async function newLink(userId: string, via: "SMS" | "EMAIL" | "ADMIN") {
  const token = randomBytes(32).toString("base64url");
  await db.passwordReset.create({ data: { userId, via, tokenHash: tokenFingerprint(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) } });
  return { token, path: `/reset-password?token=${token}` };
}

export type ResetRequestResult = { ok: true; message: string } | { ok: false; status: number; error: string };

export async function requestPasswordReset(phoneIn: unknown): Promise<ResetRequestResult> {
  const ch = resetChannels();
  if (!ch.sms && !ch.email) {
    return { ok: false, status: 503, error: "Resetting a password by SMS or email isn't set up yet. Please contact Nadendla Farms – after checking it's you, the team can send you a reset link." };
  }
  if (!isMobile(phoneIn)) return { ok: false, status: 400, error: "Please enter your 10-digit mobile number." };
  const phone = cleanPhone(phoneIn);
  const ip = await clientIp();
  if (!(await allow(`reset:ip:${ip}`, 10, MINUTES(60))) || !(await allow(`reset:phone:${phone}`, 3, MINUTES(60)))) {
    return { ok: false, status: 429, error: "Too many reset requests. Please try again in an hour." };
  }
  const generic = { ok: true as const, message: `If this number has an account, we've sent a reset link${ch.sms && ch.email ? " by SMS (and email, if you saved one)" : ch.sms ? " by SMS" : " to the email address saved on it"}. It works for ${RESET_MINUTES} minutes.` };
  const user = await db.user.findUnique({ where: { phone } });
  if (!user || user.blocked) return generic;
  const base = appUrl();
  if (!base) { console.error("[password reset] APP_URL is not set – cannot build the link"); return { ok: false, status: 503, error: "Password reset is not fully set up yet. Please contact Nadendla Farms." }; }

  const sent: string[] = [];
  if (ch.sms) {
    const { path } = await newLink(user.id, "SMS");
    const r = await sendSms(user.phone, "PASSWORD_RESET", { name: user.name.split(" ")[0], link: `${base}${path}`, minutes: String(RESET_MINUTES) });
    if (r.ok) sent.push("SMS"); else console.error("[password reset] SMS", r.error);
  }
  if (ch.email && user.email) {
    const { path } = await newLink(user.id, "EMAIL");
    const r = await sendEmail(user.email, `Reset your ${SITE.name} password`,
      `Hello ${user.name},\n\nOpen this link to choose a new password (it works for ${RESET_MINUTES} minutes):\n${base}${path}\n\nIf you didn't ask for this, ignore this message – your password stays the same.\n\n${SITE.name}`);
    if (r.ok) sent.push("EMAIL"); else console.error("[password reset] email", r.error);
  }
  if (sent.length === 0) return { ok: false, status: 502, error: "We couldn't send the reset link just now. Please try again in a few minutes." };
  return generic;
}

/** Admin: make a reset link for a person (after confirming who they are). Shown once to the admin. */
export async function adminResetLink(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("Person not found.");
  if (user.role === "ADMIN") throw new Error("Admin passwords can't be reset from here.");
  const { path } = await newLink(user.id, "ADMIN");
  return { path, url: `${appUrl() ?? ""}${path}`, expiresInMinutes: RESET_MINUTES, name: user.name };
}

export type ResetResult = { ok: true; message: string } | { ok: false; status: number; error: string };

export async function resetPassword(tokenIn: unknown, passwordIn: unknown, confirmIn?: unknown): Promise<ResetResult> {
  const token = typeof tokenIn === "string" && /^[A-Za-z0-9_-]{40,60}$/.test(tokenIn) ? tokenIn : null;
  if (!token) return { ok: false, status: 400, error: "This reset link is not valid. Please ask for a new one." };
  if (!(await allow(`reset-use:ip:${await clientIp()}`, 20, MINUTES(15)))) return { ok: false, status: 429, error: "Too many attempts. Please wait 15 minutes." };
  const problem = passwordProblem(passwordIn);
  if (problem) return { ok: false, status: 400, error: problem };
  if (confirmIn !== undefined && confirmIn !== passwordIn) return { ok: false, status: 400, error: "The two passwords don't match." };

  const row = await db.passwordReset.findUnique({ where: { tokenHash: tokenFingerprint(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { ok: false, status: 400, error: "This reset link has expired or was already used. Please ask for a new one." };
  const user = await db.user.findUnique({ where: { id: row.userId } });
  if (!user || user.blocked) return { ok: false, status: 400, error: "This reset link is not valid. Please ask for a new one." };

  // Use the link (only once – the check and the change happen in one step).
  const used = await db.passwordReset.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (used.count === 0) return { ok: false, status: 400, error: "This reset link was already used. Please ask for a new one." };
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(passwordIn as string) } });
    await tx.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await notify(tx, user.id, { kind: "PASSWORD_CHANGED", title: "Password changed", body: "Your password was changed with a reset link. If this wasn't you, contact Nadendla Farms straight away.", link: "/account" });
  });
  await endAllSessions(user.id);
  return { ok: true, message: "Password changed. Please log in with your new password." };
}
