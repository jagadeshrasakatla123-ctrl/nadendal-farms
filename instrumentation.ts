// NEXT.JS INSTRUMENTATION (Phase 10) – Next.js calls onRequestError for every unexpected server error
// in a page, an API route or a server action. We save it to the error log (Admin → System health).
// Only the path is kept (no query string, no request body, no headers), and the message is cleaned of
// phone numbers, emails and secrets before it is saved (src/lib/supportRules.ts → redactSecrets).

export async function register() {
  // Nothing to start. (Kept so Next.js always loads this file.)
}

type RequestInfo = { path?: string; method?: string };
type ErrorContext = { routeType?: "render" | "route" | "action" | "middleware"; routePath?: string };

export async function onRequestError(error: unknown, request: RequestInfo, context: ErrorContext) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return; // the database is only reachable from the Node.js server
  try {
    const { logError } = await import("./lib/errorLog");
    const source = context?.routeType === "route" ? "API" : context?.routeType === "action" ? "ACTION" : "PAGE";
    const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : null;
    if (digest && /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test(digest)) return; // normal redirects / "not found", not errors
    await logError(source, request?.path ?? context?.routePath ?? "", error, digest);
  } catch {
    // Never let error logging cause another error.
  }
}
