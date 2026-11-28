"use client";
import Link from "next/link";
import { useActionState } from "react";
import { forgotPassword } from "@/lib/actions/auth";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";
import Logo from "@/components/Logo";

// FORGOT PASSWORD – asks for the mobile number and sends a one-time reset link by SMS / email.
// If SMS and email are not set up yet, the server says so honestly (the admin can make a link instead).
export default function ForgotPasswordPage() {
  const [state, action] = useActionState(forgotPassword, undefined);
  return (
    <div className="container-x flex justify-center py-8 md:py-12">
      <form action={action} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex flex-col items-center text-center">
          <Logo height={80} priority />
          <h1 className="mt-3 text-2xl font-extrabold">Forgot password?</h1>
          <p className="text-sm text-muted">Enter the mobile number you log in with. We&apos;ll send you a link to choose a new password.</p>
        </div>
        <Field label="Mobile number">
          <input name="phone" type="tel" inputMode="numeric" autoComplete="tel" required placeholder="10-digit mobile number" className={inputCls} />
        </Field>
        <Notice state={state} />
        {!state?.ok && <SubmitButton className="btn-primary h-12 w-full" pendingText="Sending…">Send reset link</SubmitButton>}
        <p className="border-t border-line pt-4 text-center text-sm">
          Remembered it? <Link href="/login" className="font-bold text-brand underline-offset-2 hover:underline">Log in</Link>
        </p>
      </form>
    </div>
  );
}
