import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/kit";

export const metadata: Metadata = { title: "Account deleted", robots: { index: false } };

// Shown after "Delete my account" (Phase 10). The person is already logged out.
export default function AccountDeletedPage() {
  return (
    <div className="container-x flex flex-col items-center py-14 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand"><Icon name="check" className="h-8 w-8" /></span>
      <h1 className="h-page mt-4">Your account has been deleted</h1>
      <p className="mt-2 max-w-md text-muted">Your name, phone number, email, addresses and messages have been removed. Past orders are kept for our sales records without your details. Thank you for shopping with Nadendla Farms.</p>
      <Link href="/" className="btn-primary mt-5">Go to the shop</Link>
    </div>
  );
}
