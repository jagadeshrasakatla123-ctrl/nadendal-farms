import "server-only";
import { db } from "./db";

// STORE SETTINGS changed by the owner in the dashboard (Setting table). Read fresh on every use.
type Client = Pick<typeof db, "setting">;

export async function getSetting(key: string, client: Client = db): Promise<string> {
  return (await client.setting.findUnique({ where: { key } }))?.value ?? "";
}

/** While paused, the checkout refuses new orders with this message (browsing and existing orders are unaffected). */
export async function ordersPaused(client: Client = db): Promise<string | null> {
  if ((await getSetting("orders.paused", client)) !== "1") return null;
  return (await getSetting("orders.pausedMessage", client)).trim() || "We are not taking new orders right now. Please check back soon.";
}
