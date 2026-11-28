"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/context/CartContext";
import { useCatalog } from "@/context/CatalogContext";
import { useLocation } from "@/context/LocationContext";
import { useWishlist } from "@/context/WishlistContext";
import { rupees } from "@/lib/rules";
import { logout } from "@/lib/actions/auth";
import { Icon, type IconName } from "@/components/kit";
import Logo from "./Logo";
import SearchBox from "./SearchBox";
import AnnouncementBar from "./AnnouncementBar";

// SITE HEADER (white, with the client's original logo)
// Phones:    announcement · [logo | deliver to | account | cart] · search
// Computers: announcement · [logo | deliver to | search | wishlist | account | cart] · category row
// Farmer / delivery / admin panels get a simpler header with "Back to shop".
// NOTE: the sticky part's height matches --hdr in globals.css (used by sticky filter bars). Change both together.

const PANEL = /^\/(farmer|admin|delivery)/;

export default function Header() {
  const pathname = usePathname();
  return PANEL.test(pathname) ? <PanelHeader pathname={pathname} /> : <ShopHeader pathname={pathname} />;
}

function ShopHeader({ pathname }: { pathname: string }) {
  const cart = useCart();
  const { user, activeCategories, comingSoonCategories } = useCatalog();
  const wish = useWishlist();
  return (
    <>
      <AnnouncementBar />
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/90">
        {/* ---------- Phone ---------- */}
        <div className="container-x md:hidden">
          <div className="flex h-16 items-center gap-2">
            <Link href="/" aria-label="Nadendla Farms home" className="shrink-0">
              <Logo height={48} priority />
            </Link>
            <LocationButton compact />
            <Link
              href={user ? "/account" : `/login?next=${encodeURIComponent(pathname)}`}
              aria-label={user ? "My account" : "Log in"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-brand-50"
            >
              <Icon name="user" className="h-[22px] w-[22px]" />
            </Link>
            <Link href="/cart" aria-label={`Cart, ${cart.count} items`} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white">
              <Icon name="cart" className="h-[21px] w-[21px]" />
              <CountBadge n={cart.count} />
            </Link>
          </div>
          <div className="pb-3">
            <SearchBox />
          </div>
        </div>

        {/* ---------- Tablet & computer ---------- */}
        <div className="container-x hidden h-[76px] items-center gap-4 md:flex">
          <Link href="/" aria-label="Nadendla Farms home" className="shrink-0">
            <Logo height={60} priority />
          </Link>
          <div className="max-w-[150px] shrink-0 border-l border-line pl-3 lg:max-w-[220px] lg:pl-4">
            <LocationButton />
          </div>
          <div className="min-w-0 flex-1">
            <SearchBox />
          </div>
          <Link href="/wishlist" aria-label={`Wishlist, ${wish.count} saved`} className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-brand-50">
            <Icon name="heart" className="h-[22px] w-[22px]" />
            <CountBadge n={wish.count} tone="ink" />
          </Link>
          <AccountMenu />
          <button
            type="button"
            onClick={() => cart.setOpen(true)}
            className="btn-primary h-12 shrink-0 px-4"
            aria-label={`Open cart, ${cart.count} items`}
          >
            <span className="relative">
              <Icon name="cart" className="h-[22px] w-[22px]" />
            </span>
            {cart.count > 0 ? (
              <span key={cart.count} className="tnum flex animate-pop flex-col text-left leading-tight">
                <span className="text-[13px]">{cart.count} {cart.count === 1 ? "item" : "items"}</span>
                <span className="text-[13px] font-extrabold">{rupees(cart.total)}</span>
              </span>
            ) : (
              <span>Cart</span>
            )}
          </button>
        </div>

        {/* Category row – tablets & computers */}
        <nav aria-label="Categories" className="hidden border-t border-line md:block">
          <ul className="container-x no-scrollbar flex h-12 items-center gap-1 overflow-x-auto">
            <li className="shrink-0">
              <Link href="/products" aria-current={pathname === "/products" ? "page" : undefined}
                className={`flex h-9 items-center rounded-full px-3.5 text-[13px] font-bold transition ${pathname === "/products" ? "bg-brand text-white" : "text-brand hover:bg-brand-50"}`}>
                All products
              </Link>
            </li>
            {activeCategories.map((c) => {
              const active = pathname === `/category/${c.id}`;
              return (
                <li key={c.id} className="shrink-0">
                  <Link
                    href={`/category/${c.id}`}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-9 items-center rounded-full px-3.5 text-[13px] font-semibold transition ${active ? "bg-brand text-white" : "text-ink hover:bg-brand-50"}`}
                  >
                    {c.name}
                  </Link>
                </li>
              );
            })}
            {comingSoonCategories.map((c) => (
              <li key={c.id} className="shrink-0">
                <Link href={`/category/${c.id}`} className="flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-muted hover:bg-page">
                  {c.name}
                  <span className="rounded-full bg-turmeric-50 px-1.5 py-px text-[10px] font-extrabold uppercase tracking-wide text-turmeric-ink">Soon</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
    </>
  );
}

/** Small round number on the cart / wishlist icons. Pops each time the number changes. */
function CountBadge({ n, tone = "chilli" }: { n: number; tone?: "chilli" | "ink" }) {
  if (n <= 0) return null;
  return (
    <span key={n} aria-hidden="true"
      className={`tnum absolute -right-1 -top-1 flex h-[19px] min-w-[19px] animate-pop items-center justify-center rounded-full px-1 text-[10.5px] font-extrabold text-white ring-2 ring-white ${tone === "ink" ? "bg-ink" : "bg-chilli"}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** "Deliver to …" – opens the location picker. */
function LocationButton({ compact = false }: { compact?: boolean }) {
  const { location, openPicker } = useLocation();
  const text = location ? `${location.label ? `${location.label} · ` : ""}${location.pin}` : "Set PIN code";
  return (
    <button type="button" onClick={openPicker} aria-label={`Delivery location: ${text}. Change`}
      className={`flex min-w-0 max-w-full flex-col items-start rounded-xl text-left hover:bg-brand-50 ${compact ? "min-h-[44px] flex-1 px-1.5" : "min-h-[48px] px-2"}`}>
      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Deliver to</span>
      <span className="flex max-w-full items-center gap-1 text-sm font-extrabold text-ink">
        <span className="truncate">{text}</span>
        <Icon name="down" className="h-4 w-4 shrink-0 text-brand" />
      </span>
    </button>
  );
}

function PanelHeader({ pathname }: { pathname: string }) {
  const { user } = useCatalog();
  const section = pathname.split("/")[1];
  const label = { admin: "Admin panel", farmer: "Farmer panel", delivery: "Delivery panel" }[section] ?? "Panel";
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="container-x flex h-16 items-center gap-3">
        <Link href="/" aria-label="Nadendla Farms shop" className="shrink-0">
          <Logo height={48} />
        </Link>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-dark">{label}</span>
        <span className="flex-1" />
        <Link href="/" className="btn-ghost hidden sm:inline-flex">
          <Icon name="store" className="h-5 w-5" /> Back to shop
        </Link>
        {user ? <AccountMenu compact /> : null}
      </div>
    </header>
  );
}

/** Account button with a small menu (computers). Every item is a real page or the real log-out action. */
function AccountMenu({ compact = false }: { compact?: boolean }) {
  const { user } = useCatalog();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  if (!user) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="btn-ghost shrink-0">
        <Icon name="user" className="h-[22px] w-[22px]" /> Log in
      </Link>
    );
  }

  const items: { href: string; label: string; icon: IconName }[] = [
    ...(user.role === "ADMIN" || user.role === "STAFF" ? [{ href: "/admin", label: "Admin dashboard", icon: "shield" as IconName }] : []),
    ...(user.role === "FARMER" ? [{ href: "/farmer", label: "Farmer panel", icon: "leaf" as IconName }] : []),
    ...(user.role === "DELIVERY" ? [{ href: "/delivery", label: "Delivery panel", icon: "truck" as IconName }] : []),
    { href: "/account", label: "My profile", icon: "user" },
    { href: "/notifications", label: `Notifications${user.unread ? ` (${user.unread} new)` : ""}`, icon: "bell" },
    { href: "/orders", label: "My orders", icon: "receipt" },
    { href: "/wishlist", label: "Wishlist", icon: "heart" },
    { href: "/account/addresses", label: "Saved addresses", icon: "pin" },
    { href: "/wallet", label: `Wallet · ${rupees(user.walletBalance)}`, icon: "wallet" },
  ];

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="btn-ghost"
      >
        <span className="relative">
          <Icon name="user" className="h-[22px] w-[22px]" />
          {!!user.unread && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-danger ring-2 ring-white" aria-label={`${user.unread} new notifications`} />}
        </span>
        <span className={compact ? "hidden sm:inline" : "hidden lg:inline"}>{user.name.split(" ")[0]}</span>
        <Icon name="down" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 origin-top-right animate-toast-in rounded-2xl border border-line bg-white p-2 shadow-pop">
          <p className="px-3 pb-2 pt-1 text-xs text-muted">Signed in as <span className="font-bold text-ink">{user.phone}</span></p>
          {items.map((l) => (
            <Link key={l.href} href={l.href} role="menuitem" className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold hover:bg-brand-50">
              <Icon name={l.icon} className="h-5 w-5 text-brand" /> {l.label}
            </Link>
          ))}
          <form action={logout} className="mt-1 border-t border-line pt-1">
            <button type="submit" role="menuitem" className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-danger hover:bg-danger-50">
              <Icon name="logout" className="h-5 w-5" /> Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
