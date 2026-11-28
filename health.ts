import "server-only";
import { statSync } from "node:fs";
import path from "node:path";
import { db } from "./db";
import { paymentsConfig, webhookConfigured } from "./payments";
import { emailConfig } from "./messaging";

// SYSTEM HEALTH (Phase 10) – real measurements only, for Admin → System health and GET /api/health.
// Nothing here is estimated: if a number can't be measured (e.g. database size on an unknown database),
// it is shown as "not available" instead of a guess.

const STARTED_AT = new Date();
const HOUR = 3_600_000;

export const databaseKind = () => (/^postgres(ql)?:/i.test(process.env.DATABASE_URL ?? "") ? "PostgreSQL" : /^file:/i.test(process.env.DATABASE_URL ?? "") ? "SQLite" : "Unknown");

/** Can the server reach the database, and how fast? */
export async function pingDatabase(): Promise<{ ok: boolean; ms: number }> {
  const t = performance.now();
  try {
    await db.$queryRaw`SELECT 1`;
    return { ok: true, ms: Math.round(performance.now() - t) };
  } catch {
    return { ok: false, ms: Math.round(performance.now() - t) };
  }
}

/** Database size in bytes, and (PostgreSQL only) open connections – null when it can't be measured. */
async function databaseStorage(): Promise<{ bytes: number | null; connections: number | null; maxConnections: number | null }> {
  const kind = databaseKind();
  try {
    if (kind === "PostgreSQL") {
      const [size] = await db.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database())::bigint AS size`;
      const [conn] = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM pg_stat_activity WHERE datname = current_database()`;
      const [max] = await db.$queryRaw<{ max_connections: string }[]>`SHOW max_connections`;
      return { bytes: Number(size?.size ?? 0), connections: Number(conn?.n ?? 0), maxConnections: Number(max?.max_connections ?? 0) || null };
    }
    if (kind === "SQLite") {
      // DATABASE_URL="file:./dev.db" is relative to the prisma folder.
      const file = (process.env.DATABASE_URL ?? "").replace(/^file:/i, "").split("?")[0];
      const full = path.isAbsolute(file) ? file : path.join(process.cwd(), "prisma", file);
      return { bytes: statSync(full).size, connections: null, maxConnections: null };
    }
  } catch {
    // fall through: not measurable
  }
  return { bytes: null, connections: null, maxConnections: null };
}

/** The short public answer for GET /api/health (uptime monitors call this). Never includes keys or personal data. */
export async function publicHealth() {
  const dbCheck = await pingDatabase();
  const pay = paymentsConfig();
  return {
    status: dbCheck.ok ? "up" : "degraded",
    database: dbCheck.ok ? "ok" : "unreachable",
    databaseMs: dbCheck.ms,
    uptimeSeconds: Math.round(process.uptime()),
    payments: { mode: pay.mode, configured: !pay.problem, webhook: webhookConfigured() },
    time: new Date().toISOString(),
  };
}

/** Everything for the admin's System health page. */
export async function systemHealth() {
  const now = Date.now();
  const day = new Date(now - 24 * HOUR), week = new Date(now - 7 * 24 * HOUR);
  const [dbCheck, storage, errors24, errorsWeek, bySource, latestErrors, failedPayments24, stuckPayments, failedRefunds, pendingRefunds,
    failedMessages, waitingMessages, lastWebhook, counts] = await Promise.all([
    pingDatabase(),
    databaseStorage(),
    db.errorLog.count({ where: { createdAt: { gte: day } } }),
    db.errorLog.count({ where: { createdAt: { gte: week } } }),
    db.errorLog.groupBy({ by: ["source"], where: { createdAt: { gte: week } }, _count: true }),
    db.errorLog.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    db.payment.count({ where: { status: "FAILED", createdAt: { gte: day } } }),
    db.payment.count({ where: { status: "CREATED", createdAt: { lt: new Date(now - 10 * 60_000) } } }),
    db.refund.count({ where: { status: "FAILED" } }),
    db.refund.count({ where: { status: "PENDING", createdAt: { lt: new Date(now - HOUR) } } }),
    db.notificationDelivery.count({ where: { status: "FAILED", createdAt: { gte: week } } }),
    db.notificationDelivery.count({ where: { status: "PENDING" } }),
    db.webhookEvent.findFirst({ orderBy: { receivedAt: "desc" }, select: { receivedAt: true } }),
    Promise.all([db.user.count(), db.product.count(), db.order.count(), db.payment.count(), db.inventoryMovement.count(), db.errorLog.count()]),
  ]);
  const mem = process.memoryUsage();
  const pay = paymentsConfig();
  return {
    server: {
      startedAt: STARTED_AT,
      uptimeSeconds: Math.round(process.uptime()),
      node: process.version,
      environment: process.env.NODE_ENV ?? "development",
      memoryMb: Math.round(mem.rss / 1_048_576),
    },
    database: { kind: databaseKind(), ok: dbCheck.ok, ms: dbCheck.ms, ...storage, rows: { users: counts[0], products: counts[1], orders: counts[2], payments: counts[3], stockMovements: counts[4], errorLog: counts[5] } },
    errors: { last24h: errors24, last7d: errorsWeek, bySource: bySource.map((b) => ({ source: b.source, count: b._count })).sort((a, b) => b.count - a.count), latest: latestErrors },
    payments: { mode: pay.mode, problem: pay.problem ?? null, webhook: webhookConfigured(), lastWebhookAt: lastWebhook?.receivedAt ?? null, failed24h: failedPayments24, stuck: stuckPayments },
    refunds: { failed: failedRefunds, pendingOverAnHour: pendingRefunds },
    messages: { email: !!emailConfig(), failed7d: failedMessages, waiting: waitingMessages },
  };
}
