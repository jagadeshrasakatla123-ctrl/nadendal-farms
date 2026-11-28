"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertPermission, logAdmin } from "@/lib/staff";
import { pruneErrorLog } from "@/lib/errorLog";

// ADMIN → SYSTEM HEALTH buttons (Phase 10). Needs the "system" permission (the owner always has it).

/** Deletes error-log entries older than N days (7–365). */
export async function clearOldErrors(form: FormData) {
  const me = await assertPermission("system");
  const days = Math.min(365, Math.max(7, Number.parseInt(String(form.get("days") ?? "30"), 10) || 30));
  const removed = await pruneErrorLog(days);
  await logAdmin(db, me, "errors.clear", "", `older than ${days} days: ${removed} removed`);
  revalidatePath("/admin");
}
