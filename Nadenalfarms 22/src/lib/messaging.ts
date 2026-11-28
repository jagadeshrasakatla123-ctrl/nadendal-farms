import "server-only";

// MESSAGING PROVIDERS – the only file that talks to email / SMS companies.
// Nothing is ever reported as "sent" unless the provider's server accepted the message.
//
//   Email: Resend (https://resend.com) – set RESEND_API_KEY and EMAIL_FROM in .env.
//   SMS:   MSG91 (https://msg91.com) Flow API – set MSG91_AUTH_KEY and one DLT-approved template id
//          per message type: MSG91_TEMPLATE_ORDER_PLACED, MSG91_TEMPLATE_ORDER_STATUS, MSG91_TEMPLATE_DELIVERED,
//          MSG91_TEMPLATE_CANCELLED, MSG91_TEMPLATE_PAYMENT_CONFIRMED, MSG91_TEMPLATE_REFUND, MSG91_TEMPLATE_PASSWORD_CHANGED,
//          MSG91_TEMPLATE_PASSWORD_RESET.
//          (Indian rules: business SMS must use templates registered on the DLT portal.)
//          A message type without a template is simply not sent by SMS.
// To use other companies, replace sendEmail / sendSms below – nothing else needs to change.

export type Channel = "EMAIL" | "SMS";
export type SendResult = { ok: true; providerRef: string | null } | { ok: false; error: string; retry: boolean };

const env = (k: string) => process.env[k]?.trim() ?? "";

export function emailConfig() {
  const key = env("RESEND_API_KEY"), from = env("EMAIL_FROM");
  return key && from ? { provider: "resend", key, from } : null;
}
export function smsConfig(kind?: string) {
  const key = env("MSG91_AUTH_KEY");
  if (!key) return null;
  const template = kind ? env(`MSG91_TEMPLATE_${kind}`) : "";
  return { provider: "msg91", key, template };
}
/** For the admin page: which channels are switched on. */
export function messagingStatus() {
  const e = emailConfig(), s = smsConfig();
  const kinds = ["ORDER_PLACED", "PAYMENT_CONFIRMED", "ORDER_STATUS", "DELIVERED", "CANCELLED", "REFUND", "PASSWORD_CHANGED", "PASSWORD_RESET"];
  return { email: !!e, sms: !!s, smsTemplates: s ? kinds.filter((k) => env(`MSG91_TEMPLATE_${k}`)) : [] };
}

async function post(url: string, headers: Record<string, string>, body: unknown) {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

export async function sendEmail(to: string, subject: string, text: string): Promise<SendResult> {
  const c = emailConfig();
  if (!c) return { ok: false, error: "Email is not set up", retry: false };
  const r = await post("https://api.resend.com/emails", { Authorization: `Bearer ${c.key}` }, { from: c.from, to: [to], subject, text });
  if (r.status >= 200 && r.status < 300 && r.data && typeof r.data.id === "string") return { ok: true, providerRef: r.data.id };
  const msg = typeof r.data?.message === "string" ? r.data.message : `HTTP ${r.status || "no answer"}`;
  return { ok: false, error: `Email provider: ${msg}`.slice(0, 300), retry: r.status === 0 || r.status === 429 || r.status >= 500 };
}

/** vars are the variables the DLT template expects (e.g. name, order, status, amount, link). */
export async function sendSms(phone10: string, kind: string, vars: Record<string, string>): Promise<SendResult> {
  const c = smsConfig(kind);
  if (!c) return { ok: false, error: "SMS is not set up", retry: false };
  if (!c.template) return { ok: false, error: `No SMS template for ${kind}`, retry: false };
  if (!/^[6-9]\d{9}$/.test(phone10)) return { ok: false, error: "Not a valid Indian mobile number", retry: false };
  const r = await post("https://control.msg91.com/api/v5/flow", { authkey: c.key }, {
    template_id: c.template, short_url: "0", recipients: [{ mobiles: `91${phone10}`, ...vars }],
  });
  if (r.status >= 200 && r.status < 300 && r.data?.type === "success") return { ok: true, providerRef: typeof r.data.message === "string" ? r.data.message : null };
  const msg = typeof r.data?.message === "string" ? r.data.message : `HTTP ${r.status || "no answer"}`;
  return { ok: false, error: `SMS provider: ${msg}`.slice(0, 300), retry: r.status === 0 || r.status === 429 || r.status >= 500 };
}
