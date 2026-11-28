import "server-only";
import { db } from "./db";
import { fakePasswordCheck, hashPassword, startSession, verifyPassword } from "./auth";
import { allow, clear, clientIp, countRecent, MINUTES, record } from "./ratelimit";
import { cleanPhone, isMobile, passwordProblem, text } from "./validate";

// LOGIN AND SIGN-UP RULES – shared by the website forms and the /api/auth endpoints.

const FAIL_WINDOW = MINUTES(15);
const MAX_FAILS_PER_PHONE = 5;
const MAX_FAILS_PER_IP = 30;

export type AuthResult = { ok: true; userId: string; role: string } | { ok: false; status: number; error: string };

export async function loginWith(phoneIn: unknown, passwordIn: unknown): Promise<AuthResult> {
  const phone = cleanPhone(phoneIn);
  const password = typeof passwordIn === "string" ? passwordIn : "";
  const ip = await clientIp();
  const phoneKey = `login-fail:phone:${phone}`;
  const ipKey = `login-fail:ip:${ip}`;

  if ((await countRecent(phoneKey, FAIL_WINDOW)) >= MAX_FAILS_PER_PHONE || (await countRecent(ipKey, FAIL_WINDOW)) >= MAX_FAILS_PER_IP) {
    return { ok: false, status: 429, error: "Too many wrong attempts. Please wait 15 minutes and try again." };
  }

  const user = phone.length === 10 ? await db.user.findUnique({ where: { phone } }) : null;
  const good = user ? verifyPassword(password, user.passwordHash) : (fakePasswordCheck(), false);
  if (!user || !good) {
    await record(phoneKey);
    await record(ipKey);
    return { ok: false, status: 401, error: "Wrong phone number or password." };
  }
  if (user.blocked) return { ok: false, status: 403, error: "This account has been blocked. Please contact us." };

  await clear(phoneKey);
  await startSession(user.id);
  return { ok: true, userId: user.id, role: user.role };
}

export async function registerWith(input: { name: unknown; phone: unknown; password: unknown; role: unknown; farmName?: unknown; location?: unknown }): Promise<AuthResult> {
  const ip = await clientIp();
  if (!(await allow(`register:ip:${ip}`, 10, MINUTES(60)))) {
    return { ok: false, status: 429, error: "Too many sign-ups from this network. Please try again in an hour." };
  }
  const name = text(input.name, 2, 60);
  const phone = cleanPhone(input.phone);
  const roleIn = String(input.role ?? "CUSTOMER");
  const role = ["CUSTOMER", "FARMER", "DELIVERY"].includes(roleIn) ? roleIn : "CUSTOMER"; // nobody can sign up as ADMIN

  if (!name) return { ok: false, status: 400, error: "Please enter your name (2–60 letters)." };
  if (!isMobile(input.phone)) return { ok: false, status: 400, error: "Please enter a valid 10-digit mobile number." };
  const pwProblem = passwordProblem(input.password);
  if (pwProblem) return { ok: false, status: 400, error: pwProblem };
  if (await db.user.findUnique({ where: { phone } })) return { ok: false, status: 409, error: "This phone number is already registered. Please log in." };

  const farmName = role === "FARMER" ? text(input.farmName, 2, 80) ?? `${name}'s Farm` : null;
  const location = role === "FARMER" ? text(input.location, 2, 80) : null;
  const user = await db.user.create({
    data: {
      name, phone, role,
      passwordHash: hashPassword(input.password as string),
      approved: role === "CUSTOMER", // farmers & delivery partners wait for admin approval
      farmName, location,
    },
  });
  await startSession(user.id);
  return { ok: true, userId: user.id, role };
}

export const homeFor = (role: string) =>
  role === "ADMIN" || role === "STAFF" ? "/admin" : role === "FARMER" ? "/farmer" : role === "DELIVERY" ? "/delivery" : "/";
