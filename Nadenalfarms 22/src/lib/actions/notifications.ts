"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertLoggedIn } from "@/lib/auth";

/** Marks all of MY notifications as read (nobody can touch another person's). */
export async function markAllRead() {
  const user = await assertLoggedIn();
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}
