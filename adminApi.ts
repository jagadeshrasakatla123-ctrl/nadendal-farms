import "server-only";
import { apiUser, fail, isResponse, readJson, sameOrigin } from "./api";
import { CatalogError } from "./catalogAdmin";
import type { SessionUser } from "./types";
import { db } from "./db";
import { logError } from "./errorLog";
import { can, logAdmin, permissionForApiPath } from "./staff";

// SHARED PIECES FOR THE ADMIN CATALOGUE API (src/app/api/admin/**).
// Every admin endpoint: logged-in ADMIN only; requests that change data must come from this website
// (or from a non-browser tool such as a future admin app); bodies are size-limited JSON.

/**
 * Returns the team member, or a ready-made 401 / 403 answer. The owner (ADMIN) may use every admin endpoint;
 * STAFF only the sections they have permission for (decided from the path, see permissionForApiPath).
 * Every request that changes data is written to the activity log.
 */
export async function adminOnly(req: Request, changesData: boolean): Promise<SessionUser | Response> {
  if (changesData && !sameOrigin(req)) return fail(403, "bad_origin", "Request from another website refused.");
  const user = await apiUser(["ADMIN", "STAFF"]);
  if (isResponse(user)) return user;
  const path = new URL(req.url).pathname;
  if (!can(user, permissionForApiPath(path))) return fail(403, "forbidden", "You don't have permission for this section.");
  if (changesData) await logAdmin(db, user, `api.${req.method.toLowerCase()}`, path.slice(0, 100));
  return user;
}

/** Reads a JSON body (max 64 KB) or answers 400. */
export async function jsonBody(req: Request): Promise<Record<string, unknown> | Response> {
  const body = await readJson(req, 64 * 1024);
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "bad_body", "Send a JSON object in the request body.");
  return body as Record<string, unknown>;
}

/** Turns an error into a clear JSON answer. Unexpected errors are logged on the server, never shown in detail. */
export function apiError(e: unknown) {
  if (e instanceof CatalogError) return fail(e.status, e.status === 404 ? "not_found" : "invalid", e.message);
  const msg = e instanceof Error ? e.message : "";
  if (/Unique constraint/i.test(msg)) return fail(409, "duplicate", "That value is already used by another record.");
  void logError("API", "/api/admin", e);
  return fail(500, "server_error", "Something went wrong on the server. Please try again.");
}

export const validId = (id: string) => /^[a-z0-9]{10,40}$/i.test(id);
export { isResponse };
