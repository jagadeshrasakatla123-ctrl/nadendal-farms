"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";
import { login } from "@/lib/actions/auth";
import { Field, Notice, SubmitButton, inputCls } from "@/components/ui";
import Logo from "@/components/Logo";

// LOG IN – one page for customers, farmers, delivery partners and admin.
// After logging in, people go back to where they were (?next=…) or to their own panel.
function LoginForm() {
  const next = useSearchParams().get("next") ?? "/";
  const [state, action] = useActionState(login, undefined);
  const [show, setShow] = useState(false);
  const [phone, setPhone] = useState(""); // kept after a wrong password

  return (
    <div className="container-x flex justify-center py-8 md:py-12">
      <form action={action} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex flex-col items-center text-center">
          <Logo height={96} priority />
          <h1 className="mt-3 text-2xl font-extrabold">Welcome back</h1>
          <p className="text-sm text-muted">Customers, farmers, delivery partners and admin all log in here.</p>
        </div>
        <input type="hidden" name="next" value={next} />
        <Field label="Mobile number">
          <input name="phone" type="tel" inputMode="numeric" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" className={inputCls} />
        </Field>
        <Field label="Password">
          <span className="relative block">
            <input name="password" type={show ? "text" : "password"} autoComplete="current-password" required className={`${inputCls} pr-20`} />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1 top-1/2 h-10 -translate-y-1/2 rounded-lg px-3 text-xs font-bold text-brand hover:bg-brand-50" aria-pressed={show}>
              {show ? "Hide" : "Show"}
            </button>
          </span>
        </Field>
        <Notice state={state} />
        <SubmitButton className="btn-primary h-12 w-full" pendingText="Logging in…">Log in</SubmitButton>
        <p className="text-center text-sm"><Link href="/forgot-password" className="font-semibold text-brand underline-offset-2 hover:underline">Forgot password?</Link></p>
        <p className="border-t border-line pt-4 text-center text-sm">
          New here? <Link href={`/register?next=${encodeURIComponent(next)}`} className="font-bold text-brand underline-offset-2 hover:underline">Create an account</Link>
        </p>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
