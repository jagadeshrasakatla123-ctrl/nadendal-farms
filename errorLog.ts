import "server-only";
import { db } from "./db";
import { cleanErrorMessage, cleanPath, ERROR_KEEP_DAYS, ERROR_SOURCES, type ErrorSource } from "./supportRules";

// SERVER ERROR LOG (Phase 10). Every unexpected server error is saved here (by src/instrumentation.ts)
// and shown in Admin → System health. The message is cleaned first (supportRules.redactSecrets):
// phone numbers, emails, keys, tokens and passwords are never stored. Logging can never break a page:
// if the database itself is down, the error goes to the server console only.

const recent = new Map<string, number>(); // the same error from the same place is saved at most once a minute

export async function logError(source: ErrorSource | string, path: unknown, err: unknown, digest?: string | null) {
  const src = (ERROR_SOURCES as readonly string[]).includes(source) ? source : "OTHER";
  const message = cleanErrorMessage(err);
  const where = cleanPath(path);
  console.error(`[error] ${src} ${where} ${message}`);
  const key = `${src}|${where}|${message}`;
  const now = Date.now();
  if ((recent.get(key) ?? 0) > now - 60_000) return;
  recent.set(key, now);
  if (recent.size > 500) recent.clear();
  try {
    await db.errorLog.create({ data: { source: src, path: where, message, digest: digest ? String(digest).slice(0, 40) : null } });
  } catch (e) {
    console.error("[error] could not save to the error log:", cleanErrorMessage(e, 200));
  }
}

/** Deletes old entries (kept ERROR_KEEP_DAYS days by default). Returns how many were removed. */
export async function pruneErrorLog(days = ERROR_KEEP_DAYS) {
  const r = await db.errorLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - days * 86_400_000) } } });
  return r.count;
}
