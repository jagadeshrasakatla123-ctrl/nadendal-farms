import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { logout } from "@/lib/actions/auth";
import { rupees } from "@/lib/rules";
import { Icon, type IconName } from "@/components/kit";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "./AccountForms";
import { deletionFacts } from "@/lib/accountDeletion";
import { deletionBlockers } from "@/lib/supportRules";

export const metadata: Metadata = { title: "My profile" };

const ROLE: Record<string, { label: string; panel?: { href: string; label: string; icon: IconName } }> = {
  CUSTOMER: { label: "Customer" },
  FARMER: { label: "Farmer", panel: { href: "/farmer", label: "Farmer panel", icon: "leaf" } },
  DELIVERY: { label: "Delivery partner", panel: { href: "/delivery", label: "Delivery panel", icon: "truck" } },
  ADMIN: { label: "Admin", panel: { href: "/admin", label: "Admin panel", icon: "shield" } },
};

// MY PROFILE – who you are, shortcuts (orders, wishlist, wallet, addresses), profile and password, log out.
// Profile and password are edited right here (src/lib/actions/account.ts); addresses have their own page.
export default async function AccountPage() {
  const user = await requireUser(undefined, "/account");
  const [orderCount, openCount, addressCount] = await Promise.all([
    db.order.count({ where: { customerId: user.id } }),
    db.order.count({ where: { customerId: user.id, status: { notIn: ["DELIVERED", "CANCELLED", "REFUND_PROCESSING", "REFUNDED"] } } }),
    db.address.count({ where: { userId: user.id } }), // (fixed in Phase 10: the old query asked for address fields that no longer exist)
  ]);
  const role = ROLE[user.role] ?? { label: user.role };
  const facts = user.role === "CUSTOMER" ? await deletionFacts(user.id) : null;
  const blockers = facts ? deletionBlockers(facts) : [];
  const initials = user.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="container-x max-w-2xl space-y-4 py-5 md:py-8">
      <h1 className="h-page">My profile</h1>

      <section className="card flex items-center gap-4 p-5">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-extrabold text-white" aria-hidden="true">{initials}</span>
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold">{user.name}</p>
          <p className="tnum text-sm text-muted">{user.phone}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <span className="chip bg-brand-50 text-brand-dark">{role.label}</span>
            {!user.approved && <span className="chip bg-turmeric-50 text-turmeric-ink">Waiting for admin approval</span>}
          </div>
        </div>
      </section>

      {role.panel && (
        <Link href={role.panel.href} className="card flex min-h-[64px] items-center gap-3 border-brand bg-brand-50 p-4 font-extrabold text-brand-dark hover:shadow-card">
          <Icon name={role.panel.icon} className="h-6 w-6" /> Open {role.panel.label}
          <Icon name="next" className="ml-auto h-5 w-5" />
        </Link>
      )}

      <section className="card divide-y divide-line">
        <Row href="/orders" icon="receipt" title="My orders" detail={openCount > 0 ? `${openCount} in progress · ${orderCount} total` : `${orderCount} total`} />
        <Row href="/wishlist" icon="heart" title="Wishlist" detail="Products saved for later" />
        <Row href="/wallet" icon="wallet" title="Wallet" detail={`Balance ${rupees(user.walletBalance)}`} />
        <Row href="/rewards" icon="tag" title="Reward points" detail="Earn on delivered orders, save at checkout" />
        <Row href="/preorders" icon="calendar" title="My pre-orders" detail="Bookings for coming harvests" />
        <Row href="/account/addresses" icon="pin" title="Saved addresses" detail={addressCount === 0 ? "None saved yet" : `${addressCount} saved`} />
        <Row href="/faq" icon="info" title="FAQ" />
        <Row href="/account/support" icon="chat" title="My support requests" detail="Order questions, complaints and refund requests" />
        <Row href="/contact" icon="phone" title="Contact us" />
      </section>

      <Panel icon="user" title="Profile" text="Your phone number is your login, so it can't be changed here – contact us to change it.">
        <ProfileForm name={user.name} email={user.email} />
      </Panel>

      <Panel icon="shield" title="Change password" text="Other phones and computers will be logged out.">
        <PasswordForm />
      </Panel>

      {user.role === "CUSTOMER" && (
        <Panel icon="close" title="Delete my account" text="Removes your name, phone, email, addresses and messages. Past orders are kept for our sales records, without your details.">
          <div className="space-y-3 text-sm">
            <p>This can&apos;t be undone. Unused reward points are lost, and you&apos;ll be logged out. You can register again later with the same phone number.</p>
            {blockers.length > 0 ? (
              <ul className="space-y-1 rounded-xl bg-turmeric-50 p-3 text-turmeric-ink" role="status">{blockers.map((b) => <li key={b}>• {b}</li>)}</ul>
            ) : <DeleteAccountForm />}
            <p className="text-xs text-muted">See our <Link href="/privacy-policy" className="font-semibold text-brand hover:underline">privacy policy</Link>.</p>
          </div>
        </Panel>
      )}

      <form action={logout}>
        <button type="submit" className="btn-danger h-12 w-full">
          <Icon name="logout" className="h-5 w-5" /> Log out
        </button>
      </form>
    </div>
  );
}

function Row({ href, icon, title, detail }: { href: string; icon: IconName; title: string; detail?: string }) {
  return (
    <Link href={href} className="flex min-h-[64px] items-center gap-3 px-4 py-3 hover:bg-page">
      <Icon name={icon} className="h-5 w-5 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        {detail && <span className="tnum block text-sm text-muted">{detail}</span>}
      </span>
      <Icon name="next" className="h-5 w-5 text-muted" />
    </Link>
  );
}

function Panel({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children: React.ReactNode }) {
  return (
    <details className="card group p-4 sm:p-5">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-3">
        <Icon name={icon} className="h-5 w-5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{title}</span>
          {text && <span className="block text-sm text-muted">{text}</span>}
        </span>
        <Icon name="down" className="h-5 w-5 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="mt-4 border-t border-line pt-4">{children}</div>
    </details>
  );
}
