"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";
import { setNewPassword } from "@/lib/actions/auth";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";
import { MIN_PASSWORD } from "@/lib/validate";
import Logo from "@/components/Logo";

// RESET PASSWORD – opened from the one-time link (/reset-password?token=…). The server checks the link,
// sets the new password and logs out every device.
function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, action] = useActionState(setNewPassword, undefined);
  const [show, setShow] = useState(false);
  return (
    <div className="container-x flex justify-center py-8 md:py-12">
      <form action={action} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex flex-col items-center text-center">
          <Logo height={80} priority />
          <h1 className="mt-3 text-2xl font-extrabold">Choose a new password</h1>
        </div>
        {!token ? (
          <p className="text-sm text-danger">This link is incomplete. <Link href="/forgot-password" className="font-bold underline">Ask for a new one</Link>.</p>
        ) : state?.ok ? (
          <>
            <Notice state={state} />
            <Link href="/login" className="btn-primary h-12 w-full">Log in</Link>
          </>
        ) : (
          <>
            <input type="hidden" name="token" value={token} />
            <Field label="New password" hint={`At least ${MIN_PASSWORD} characters`}>
              <input name="password" type={show ? "text" : "password"} autoComplete="new-password" required minLength={MIN_PASSWORD} className={inputCls} />
            </Field>
            <Field label="Type it again">
              <input name="confirm" type={show ? "text" : "password"} autoComplete="new-password" required minLength={MIN_PASSWORD} className={inputCls} />
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4 accent-[#476E19]" /> Show passwords</label>
            <Notice state={state} />
            <SubmitButton className="btn-primary h-12 w-full" pendingText="Saving…">Save new password</SubmitButton>
            {state?.error && <p className="text-center text-xs"><Link href="/forgot-password" className="font-semibold text-brand underline">Ask for a new link</Link></p>}
          </>
        )}
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return <Suspense><ResetForm /></Suspense>;
}
