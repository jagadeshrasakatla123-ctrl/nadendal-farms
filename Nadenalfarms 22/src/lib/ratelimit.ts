import "server-only";
import { headers } from "next/headers";
import { db } from "./db";

// RATE LIMITING – slows down password guessing and form spam.
// Each attempt is one row in the RateEvent table; we count rows in a time window.
// Stored in the database so it keeps working with several servers or after a restart.

const DAY = 24 * 60 * 60 * 1000;

/** Count of events for `key` in the last `windowMs`. */
export async function countRecent(key: string, windowMs: number) {
  return db.rateEvent.count({ where: { key, createdAt: { gt: new Date(Date.now() - windowMs) } } });
}

export async function record(key: string) {
  await db.rateEvent.create({ data: { key } });
  // Tidy up old rows now and then (about 1 call in 50).
  if (Math.random() < 0.02) await db.rateEvent.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - DAY) } } }).catch(() => {});
}

export async function clear(key: string) {
  await db.rateEvent.deleteMany({ where: { key } });
}

/**
 * Allows at most `limit` actions per `windowMs` for `key`, and records this one.
 * Returns false (and records nothing) when the limit is reached.
 */
export async function allow(key: string, limit: number, windowMs: number) {
  if ((await countRecent(key, windowMs)) >= limit) return false;
  await record(key);
  return true;
}

/** The visitor's IP address as reported by the hosting proxy ("local" in development). */
export async function clientIp() {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || h.get("x-real-ip") || "local").slice(0, 64);
}

export const MINUTES = (n: number) => n * 60 * 1000;
