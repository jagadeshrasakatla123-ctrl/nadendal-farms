"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";
import { register } from "@/lib/actions/auth";
import { Field, Message, Notice, SubmitButton, inputCls } from "@/components/ui";
import { Icon, type IconName } from "@/components/kit";
import { MIN_PASSWORD, passwordProblem } from "@/lib/validate";
import Logo from "@/components/Logo";

// CREATE AN ACCOUNT – customers can shop straight away;
// farmers and delivery partners wait for the admin to approve them.
const ROLES: { id: string; label: string; icon: IconName }[] = [
  { id: "CUSTOMER", label: "Buy food", icon: "cart" },
  { id: "FARMER", label: "Sell as farmer", icon: "leaf" },
  { id: "DELIVERY", label: "Deliver orders", icon: "truck" },
];

function RegisterForm() {
  const params = useSearchParams();
  const initial = ROLES.some((r) => r.id === params.get("role")) ? params.get("role")! : "CUSTOMER";
  const [role, setRole] = useState(initial);
  const [state, action] = useActionState(register, undefined);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);

  const phoneDigits = phone.replace(/\D/g, "").slice(-10);
  const phoneError = phone && !/^[6-9]\d{9}$/.test(phoneDigits) ? "Enter a 10-digit mobile number starting with 6, 7, 8 or 9." : null;
  const passError = password ? passwordProblem(password) : null;

  return (
    <div className="container-x flex justify-center py-8 md:py-12">
      <form action={action} className="card w-full max-w-md space-y-4 p-6">
        <div className="flex flex-col items-center text-center">
          <Logo height={80} priority />
          <h1 className="mt-3 text-2xl font-extrabold">Create your account</h1>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-bold">I want to…</legend>
          <div className="grid grid-cols-3 gap-2">
            {ROLES.map((r) => (
              <button type="button" key={r.id} onClick={() => setRole(r.id)} aria-pressed={role === r.id}
                className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-xs font-bold transition ${role === r.id ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-brand"}`}>
                <Icon name={r.icon} className="h-6 w-6" />
                {r.label}
              </button>
            ))}
          </div>
        </fieldset>
        <input type="hidden" name="role" value={role} />
        <input type="hidden" name="next" value={params.get("next") ?? "/"} />

        <Field label="Your name"><input name="name" required minLength={2} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <Field label="Mobile number" error={phoneError}>
          <input name="phone" type="tel" inputMode="numeric" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!phoneError} placeholder="10-digit mobile number" className={inputCls} />
        </Field>
        <Field label="Password" hint={`At least ${MIN_PASSWORD} characters, not only numbers`} error={passError}>
          <span className="relative block">
            <input name="password" type={show ? "text" : "password"} required minLength={MIN_PASSWORD} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!passError} className={`${inputCls} pr-20`} />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1 top-1/2 h-10 -translate-y-1/2 rounded-lg px-3 text-xs font-bold text-brand hover:bg-brand-50" aria-pressed={show}>
              {show ? "Hide" : "Show"}
            </button>
          </span>
        </Field>

        {role === "FARMER" && (
          <>
            <Field label="Farm name" hint="Optional"><input name="farmName" className={inputCls} placeholder="e.g. Sri Lakshmi Farms" /></Field>
            <Field label="Village / district" hint="Optional"><input name="location" className={inputCls} placeholder="e.g. Tenali, Guntur" /></Field>
          </>
        )}
        {role !== "CUSTOMER" && (
          <Message kind="info">Our team checks and approves {role === "FARMER" ? "farmer" : "delivery partner"} accounts before you can start. You can log in meanwhile to see your status.</Message>
        )}

        <Notice state={state} />
        <SubmitButton className="btn-primary h-12 w-full" pendingText="Creating account…" disabled={!!phoneError || !!passError}>Create account</SubmitButton>
        <p className="border-t border-line pt-4 text-center text-sm">
          Already registered? <Link href="/login" className="font-bold text-brand underline-offset-2 hover:underline">Log in</Link>
        </p>
      </form>
    </div>
  );
}

export default function RegisterPage() {
  return <Suspense><RegisterForm /></Suspense>;
}
