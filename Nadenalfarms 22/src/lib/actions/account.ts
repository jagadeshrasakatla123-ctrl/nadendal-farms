"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { assertLoggedIn, endAllSessions, endSession, hashPassword, verifyPassword } from "@/lib/auth";
import { deleteCustomerData, DeletionError } from "@/lib/accountDeletion";
import { allow, MINUTES } from "@/lib/ratelimit";
import { isEmail, passwordProblem, text } from "@/lib/validate";
import { checkAddressInput, type AddressErrors } from "@/lib/checkoutRules";
import type { SavedAddress } from "@/lib/types";
import type { FormState } from "./auth";

// MY ACCOUNT – profile, password and saved addresses.
// A person can only ever change their OWN data (every query uses user.id from the session).

const refresh = () => revalidatePath("/", "layout");
const MAX_ADDRESSES = 10;

export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertLoggedIn();
    const name = text(form.get("name"), 2, 60);
    const emailIn = String(form.get("email") ?? "").trim();
    if (!name) return { error: "Please enter your name (2–60 letters)." };
    if (emailIn && !isEmail(emailIn)) return { error: "That email address doesn't look right." };
    await db.user.update({ where: { id: user.id }, data: { name, email: emailIn ? emailIn.toLowerCase() : null } });
    refresh();
    return { ok: "Profile saved." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save." };
  }
}

/** Change password. Logs out every OTHER device, keeps this one logged in. */
export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertLoggedIn();
    if (!(await allow(`password:user:${user.id}`, 5, MINUTES(15)))) return { error: "Too many attempts. Please wait 15 minutes." };
    const current = String(form.get("current") ?? "");
    const next = String(form.get("next") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!verifyPassword(current, row.passwordHash)) return { error: "Your current password is not correct." };
    const problem = passwordProblem(next);
    if (problem) return { error: problem };
    if (next !== confirm) return { error: "The two new passwords don't match." };
    if (next === current) return { error: "The new password must be different from the current one." };
    await db.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(next) } });
    await endAllSessions(user.id, true);
    return { ok: "Password changed. Other devices have been logged out." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not change password." };
  }
}

/** "Delete my account" (Phase 10 – privacy). Needs the password and the word DELETE. See src/lib/accountDeletion.ts. */
export async function deleteMyAccount(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertLoggedIn();
    if (!(await allow(`delete-account:user:${user.id}`, 5, MINUTES(15)))) return { error: "Too many attempts. Please wait 15 minutes." };
    if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") return { error: "Please type DELETE to confirm." };
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!verifyPassword(String(form.get("password") ?? ""), row.passwordHash)) return { error: "Your password is not correct." };
    await deleteCustomerData(user.id, { id: user.id, name: user.name, isOwner: false });
  } catch (e) {
    if (e instanceof DeletionError) return { error: e.reasons.join(" ") };
    return { error: e instanceof Error ? e.message : "Could not delete the account." };
  }
  await endSession();
  redirect("/account-deleted");
}

// ---- SAVED ADDRESSES ----
// Used by the Saved addresses page and by the checkout (add / edit without leaving checkout).
// Every change returns the person's whole, fresh address list.

export type AddressResult =
  | { ok: true; addresses: SavedAddress[]; savedId?: string; message: string }
  | { ok: false; error: string; errors?: AddressErrors };

const ADDRESS_SELECT = { id: true, label: true, name: true, phone: true, house: true, street: true, area: true, landmark: true, city: true, state: true, pin: true, instructions: true, isDefault: true } as const;
const listAddresses = (userId: string) => db.address.findMany({ where: { userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], select: ADDRESS_SELECT });
const validId = (v: unknown) => typeof v === "string" && /^[a-z0-9]{5,40}$/i.test(v);

/** Add a new address (no id) or change one of your own (with id). */
export async function saveAddress(input: Record<string, unknown> & { id?: string | null; makeDefault?: boolean }): Promise<AddressResult> {
  try {
    const user = await assertLoggedIn();
    if (!(await allow(`address:user:${user.id}`, 40, MINUTES(10)))) return { ok: false, error: "Too many changes. Please wait a few minutes." };
    const checked = checkAddressInput(input);
    if (!checked.ok) return { ok: false, error: "Please check the highlighted fields.", errors: checked.errors };
    const v = checked.value;
    const id = input?.id;
    let savedId: string;
    if (id) {
      if (!validId(id)) return { ok: false, error: "Address not found." };
      const r = await db.address.updateMany({ where: { id, userId: user.id }, data: v });
      if (r.count === 0) return { ok: false, error: "Address not found." };
      savedId = id;
    } else {
      const count = await db.address.count({ where: { userId: user.id } });
      if (count >= MAX_ADDRESSES) return { ok: false, error: `You can save up to ${MAX_ADDRESSES} addresses. Delete one first.` };
      const created = await db.address.create({ data: { ...v, userId: user.id, isDefault: count === 0 } });
      savedId = created.id;
    }
    if (input?.makeDefault === true) await setDefault(user.id, savedId);
    refresh();
    return { ok: true, addresses: await listAddresses(user.id), savedId, message: id ? "Address updated." : "Address saved." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the address." };
  }
}

/** Delete one of your addresses. If it was the default, the oldest remaining one becomes the default. */
export async function removeAddress(id: string): Promise<AddressResult> {
  try {
    const user = await assertLoggedIn();
    if (!validId(id)) return { ok: false, error: "Address not found." };
    const a = await db.address.findFirst({ where: { id, userId: user.id } });
    if (!a) return { ok: false, error: "Address not found." };
    await db.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: a.id } });
      if (a.isDefault) {
        const next = await tx.address.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
    refresh();
    return { ok: true, addresses: await listAddresses(user.id), message: "Address deleted." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not delete the address." };
  }
}

/** Make one of your addresses the default (selected first at checkout). */
export async function makeDefaultAddress(id: string): Promise<AddressResult> {
  try {
    const user = await assertLoggedIn();
    if (!validId(id) || !(await db.address.findFirst({ where: { id, userId: user.id } }))) return { ok: false, error: "Address not found." };
    await setDefault(user.id, id);
    refresh();
    return { ok: true, addresses: await listAddresses(user.id), message: "Default address changed." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not change the default address." };
  }
}

async function setDefault(userId: string, id: string) {
  await db.$transaction([
    db.address.updateMany({ where: { userId }, data: { isDefault: false } }),
    db.address.updateMany({ where: { id, userId }, data: { isDefault: true } }),
  ]);
}
