import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { getUser } from "./auth";
import type { SessionUser } from "./types";
import { can, type OwnerOnly, type Permission } from "./staffRules";

// ADMIN TEAM AND PERMISSIONS – the rules themselves are in ./staffRules.ts (unit tested).
// This file adds the parts that need the database or the signed-in user.
export * from "./staffRules";

/** For server actions: the team member, if they may do this; otherwise an error. */
export async function assertPermission(perm: Permission | OwnerOnly): Promise<SessionUser> {
  const user = await getUser();
  if (!user || !can(user, perm)) throw new Error("You are not allowed to do this.");
  return user;
}

/** Writes one line to the activity log. Never include passwords, tokens or card details. */
export async function logAdmin(client: Prisma.TransactionClient | typeof db, actor: Pick<SessionUser, "id" | "name"> | null, action: string, target = "", details = "") {
  await client.adminLog.create({ data: { actorId: actor?.id ?? null, actorName: actor?.name ?? "system", action: action.slice(0, 60), target: target.slice(0, 100), details: details.slice(0, 300) } });
}

/** The actor object the order / refund code expects ("ADMIN" covers the whole team in order history). */
export const teamActor = (u: SessionUser) => ({ id: u.id, role: "ADMIN" as const });
