// INPUT CHECKS – used by every server action and API route.
// This file has no imports, so it can be unit-tested on its own (tests/unit/validate.test.ts)
// and used safely in the browser too.
// Rule: never trust anything that comes from a form, the URL, or a request body.

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;
export const MAX_CART_LINES = 50;
export const MAX_QTY_PER_LINE = 99;

/** Keeps digits only and returns the last 10 (so "+91 98765 43210" → "9876543210"). */
export function cleanPhone(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "").slice(-10);
}

/** Indian mobile number: 10 digits starting with 6, 7, 8 or 9. */
export function isMobile(v: unknown): boolean {
  return /^[6-9]\d{9}$/.test(cleanPhone(v)) && String(v ?? "").replace(/\D/g, "").length >= 10;
}

export function isPin(v: unknown): boolean {
  return /^[1-9]\d{5}$/.test(String(v ?? "").trim());
}

export function isEmail(v: unknown): boolean {
  const s = String(v ?? "").trim();
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

/** Trimmed text with length limits. Returns null when it doesn't fit. */
export function text(v: unknown, min: number, max: number): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).replace(/\s+/g, " ").trim();
  return s.length >= min && s.length <= max ? s : null;
}

/** Multi-line text (keeps line breaks) with length limits. */
export function longText(v: unknown, min: number, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  return s.length >= min && s.length <= max ? s : null;
}

/** Whole number within limits, or null. Accepts "12" and 12; rejects 1.5, "abc", NaN. */
export function int(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== "string" || pw.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (pw.length > MAX_PASSWORD) return "Password is too long.";
  if (/^\d+$/.test(pw)) return "Please use letters as well as numbers.";
  return null;
}

/** Safe internal redirect target: must start with one "/" (blocks "//evil.com" and "https://…"). */
export function safeNext(v: unknown): string {
  const s = String(v ?? "/");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
}

/**
 * Cart from the browser → clean { productId: qty } map.
 * Drops anything that isn't a sensible id or a whole quantity 1–99, and caps the number of lines.
 */
export function cleanCartLines(input: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const [id, q] of Object.entries(input as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_CART_LINES) break;
    if (!/^[a-z0-9]{10,40}$/i.test(id)) continue;
    const qty = int(q, 1, MAX_QTY_PER_LINE);
    if (qty !== null) out[id] = qty;
  }
  return out;
}

/** Looks at the first bytes of a file to see what it REALLY is (the file name and browser label can lie). */
export function detectImageType(bytes: Uint8Array): "jpg" | "png" | "webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return "png";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "webp";
  return null;
}

// Topics on the public Contact page (signed-in customers have more on "My support requests" – supportRules.ts).
export const ENQUIRY_TOPICS = ["ORDER", "COMPLAINT", "FARMER", "DELIVERY", "BULK", "OTHER"] as const;
export type EnquiryTopic = (typeof ENQUIRY_TOPICS)[number];
