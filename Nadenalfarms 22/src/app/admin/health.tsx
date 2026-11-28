import { systemHealth } from "@/lib/health";
import { clearOldErrors } from "@/lib/actions/system";
import { ActionForm, SubmitButton } from "@/components/ui";
import { EmptyState } from "@/components/kit";
import { ERROR_KEEP_DAYS } from "@/lib/supportRules";

// ADMIN → SYSTEM HEALTH (Phase 10). Live measurements from this server and its database – nothing estimated.
// Website uptime from OUTSIDE (is the site reachable from the internet?) needs an outside monitor calling
// /api/health – see docs/OPERATIONS.md.

const ist = (d: Date) => d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const SOURCE_LABEL: Record<string, string> = { PAGE: "Pages", API: "API", ACTION: "Buttons & forms", PAYMENT: "Payments", NOTIFY: "Email / SMS", CLIENT: "Customers' browsers", OTHER: "Other" };

function duration(s: number) {
  const d = Math.floor(s / 86_400), h = Math.floor((s % 86_400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
}
function size(bytes: number | null) {
  if (bytes === null) return "not available";
  return bytes >= 1_073_741_824 ? `${(bytes / 1_073_741_824).toFixed(2)} GB` : bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function Check({ label, value, state, note }: { label: string; value: string; state: "ok" | "warn" | "bad" | "info"; note?: string }) {
  const color = state === "ok" ? "bg-brand-50 text-brand-dark" : state === "warn" ? "bg-turmeric text-ink" : state === "bad" ? "bg-danger-50 text-danger" : "bg-page text-muted";
  const word = state === "ok" ? "OK" : state === "warn" ? "Check" : state === "bad" ? "Problem" : "Info";
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-2.5">
      <span className="min-w-0">
        <span className="block text-sm font-bold">{label}</span>
        {note && <span className="block text-xs text-muted">{note}</span>}
      </span>
      <span className="flex items-center gap-2">
        <span className="tnum text-sm font-bold">{value}</span>
        <span className={`chip ${color}`}>{word}</span>
      </span>
    </li>
  );
}

export async function HealthTab() {
  const h = await systemHealth();
  const dbSlow = h.database.ms > 500;
  const connWarn = h.database.connections !== null && h.database.maxConnections !== null && h.database.connections > h.database.maxConnections * 0.8;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Measured just now on this server. Refresh the page to measure again. For alerts when the whole website is down, set up an outside uptime monitor on <code className="rounded bg-page px-1">/api/health</code> (docs/OPERATIONS.md).</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="h-section mb-1">Server &amp; database</h2>
          <ul className="divide-y divide-line">
            <Check label="Website server" value={`running ${duration(h.server.uptimeSeconds)}`} state="ok" note={`Started ${ist(h.server.startedAt)} · Node.js ${h.server.node} · ${h.server.environment} · ${h.server.memoryMb} MB memory`} />
            <Check label={`Database (${h.database.kind})`} value={h.database.ok ? `${h.database.ms} ms` : "not reachable"} state={!h.database.ok ? "bad" : dbSlow ? "warn" : "ok"} note={dbSlow ? "Slower than 500 ms – the server or database may be busy." : "Time to answer a simple question."} />
            <Check label="Database size" value={size(h.database.bytes)} state="info" note={`${h.database.rows.orders} orders · ${h.database.rows.products} products · ${h.database.rows.users} accounts · ${h.database.rows.stockMovements} stock changes`} />
            {h.database.connections !== null && <Check label="Database connections" value={`${h.database.connections}${h.database.maxConnections ? ` of ${h.database.maxConnections}` : ""}`} state={connWarn ? "warn" : "ok"} note="Open connections to the PostgreSQL database right now." />}
          </ul>
        </section>

        <section className="card p-4">
          <h2 className="h-section mb-1">Payments, refunds &amp; messages</h2>
          <ul className="divide-y divide-line">
            <Check label="Online payments" value={h.payments.mode === "off" ? "not set up" : h.payments.mode === "demo" ? "test window" : h.payments.mode === "test" ? "Razorpay TEST" : "Razorpay LIVE"} state={h.payments.problem ? "bad" : h.payments.mode === "live" || h.payments.mode === "test" ? "ok" : "info"} note={h.payments.problem ?? (h.payments.webhook ? `Webhook set up${h.payments.lastWebhookAt ? ` · last event ${ist(h.payments.lastWebhookAt)}` : " · no event received yet"}` : "Webhook secret not set")} />
            <Check label="Failed payments (24 h)" value={String(h.payments.failed24h)} state={h.payments.failed24h > 5 ? "warn" : "ok"} note="Customers whose payment did not go through (they can try again)." />
            <Check label="Unfinished payments (older than 10 min)" value={String(h.payments.stuck)} state={h.payments.stuck > 0 ? "warn" : "ok"} note="Use “Check stuck payments” in Orders to settle them." />
            <Check label="Refunds Razorpay could not complete" value={String(h.refunds.failed)} state={h.refunds.failed > 0 ? "bad" : "ok"} note={h.refunds.pendingOverAnHour > 0 ? `${h.refunds.pendingOverAnHour} refund(s) waiting more than an hour.` : "See Payments to retry or move to the wallet."} />
            <Check label="Email / SMS that failed (7 days)" value={String(h.messages.failed7d)} state={h.messages.failed7d > 0 ? "warn" : "ok"} note={`${h.messages.waiting} waiting to be sent${h.messages.email ? "" : " · email is not set up"}`} />
          </ul>
        </section>
      </div>

      <section className="card space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="h-section">Error log</h2>
            <p className="tnum text-sm text-muted"><b className="text-ink">{h.errors.last24h}</b> in the last 24 hours · <b className="text-ink">{h.errors.last7d}</b> in 7 days{h.errors.bySource.length > 0 && ` · ${h.errors.bySource.map((b) => `${SOURCE_LABEL[b.source] ?? b.source} ${b.count}`).join(", ")}`}</p>
            <p className="text-xs text-muted">Phone numbers, emails and keys are removed before an error is saved. Entries are kept {ERROR_KEEP_DAYS} days.</p>
          </div>
          {h.database.rows.errorLog > 0 && (
            <ActionForm action={clearOldErrors} okText="Old entries deleted">
              <input type="hidden" name="days" value="30" />
              <SubmitButton className="btn-outline h-9 min-h-0 px-3 text-xs" pendingText="…" confirm="Delete error-log entries older than 30 days?">Delete entries older than 30 days</SubmitButton>
            </ActionForm>
          )}
        </div>
        {h.errors.latest.length === 0 ? <EmptyState icon="check" title="No errors recorded" text="Unexpected server errors will appear here." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-page text-xs text-muted"><tr><th className="p-2">When</th><th className="p-2">Where</th><th className="p-2">What happened</th><th className="p-2">Code</th></tr></thead>
              <tbody className="divide-y divide-line">
                {h.errors.latest.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap p-2 text-xs">{ist(e.createdAt)}</td>
                    <td className="p-2 text-xs"><span className="chip bg-page text-muted">{SOURCE_LABEL[e.source] ?? e.source}</span> <span className="font-mono">{e.path || "—"}</span></td>
                    <td className="break-all p-2 text-xs">{e.message}</td>
                    <td className="p-2 font-mono text-xs">{e.digest ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
