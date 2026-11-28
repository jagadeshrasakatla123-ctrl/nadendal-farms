import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Icon } from "@/components/kit";
import AddressBook from "@/components/AddressBook";

export const metadata: Metadata = { title: "Saved addresses" };

// ADDRESS MANAGEMENT – add, edit, delete and choose the default delivery address (up to 10).
// Saved in the database (Address table) through src/lib/actions/account.ts, so they work on every device.
export default async function AddressesPage() {
  const user = await requireUser(undefined, "/account/addresses");
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    select: { id: true, label: true, name: true, phone: true, house: true, street: true, area: true, landmark: true, city: true, state: true, pin: true, instructions: true, isDefault: true },
  });

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <Link href="/account" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-bold text-brand"><Icon name="back" className="h-4 w-4" /> My profile</Link>
      <div>
        <h1 className="h-page">Saved addresses</h1>
        <p className="mt-1 text-sm text-muted">Choose one at checkout with a single tap. The default address is selected first. You can save up to 10.</p>
      </div>
      <section className="card p-4 sm:p-5">
        <AddressBook initial={addresses} mode="manage" defaultName={user.name} defaultPhone={user.phone} />
      </section>
    </div>
  );
}
