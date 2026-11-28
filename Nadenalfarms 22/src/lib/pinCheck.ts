// Browser helper: asks the server whether we deliver to a PIN code (GET /api/delivery/check).
// The answer comes from the admin's delivery areas; nothing is guessed in the browser.

export interface PinCheck { pin: string; mode: "NOT_CONFIGURED" | "LISTED"; serviceable: boolean; message: string; estimate: string | null; codAvailable: boolean; minOrderValue: number | null }

const cache = new Map<string, { at: number; value: PinCheck }>();

export async function checkPin(pin: string): Promise<PinCheck | { error: string }> {
  const hit = cache.get(pin);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  try {
    const r = await fetch(`/api/delivery/check?pin=${encodeURIComponent(pin)}`, { cache: "no-store" });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.ok) return { error: d?.error?.message ?? "Could not check this PIN code. Please try again." };
    const value = d as PinCheck;
    cache.set(pin, { at: Date.now(), value });
    return value;
  } catch {
    return { error: "Could not check this PIN code. Check your internet and try again." };
  }
}
