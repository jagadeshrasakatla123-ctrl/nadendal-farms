"use server";
import { redirect } from "next/navigation";
import { endSession } from "@/lib/auth";
import { homeFor, loginWith, registerWith } from "@/lib/authFlow";
import { requestPasswordReset, resetPassword } from "@/lib/passwordReset";
import { safeNext } from "@/lib/validate";

// "Server actions" = functions that run on the server when a form is submitted.

export type FormState = { error?: string; ok?: string } | undefined;

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const r = await loginWith(form.get("phone"), form.get("password"));
  if (!r.ok) return { error: r.error };
  const next = safeNext(form.get("next"));
  redirect(next !== "/" ? next : homeFor(r.role));
}

export async function register(_prev: FormState, form: FormData): Promise<FormState> {
  const r = await registerWith({
    name: form.get("name"), phone: form.get("phone"), password: form.get("password"),
    role: form.get("role"), farmName: form.get("farmName"), location: form.get("location"),
  });
  if (!r.ok) return { error: r.error };
  const next = safeNext(form.get("next"));
  redirect(r.role === "CUSTOMER" && next !== "/" ? next : homeFor(r.role));
}

/** "Forgot password" form: sends a reset link by SMS / email (when those are set up). */
export async function forgotPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const r = await requestPasswordReset(form.get("phone"));
  return r.ok ? { ok: r.message } : { error: r.error };
}

/** "Choose a new password" form opened from the reset link. */
export async function setNewPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const r = await resetPassword(form.get("token"), form.get("password"), form.get("confirm"));
  return r.ok ? { ok: r.message } : { error: r.error };
}

export async function logout() {
  await endSession();
  redirect("/");
}
