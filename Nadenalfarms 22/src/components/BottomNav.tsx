"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWishlist } from "@/context/WishlistContext";
import { useCatalog } from "@/context/CatalogContext";
import { Icon, type IconName } from "@/components/kit";

// PHONE BOTTOM BAR (hidden on tablets and computers).
// Every tab goes to a real page. Hidden inside the farmer / delivery / admin panels.
// The cart lives in the header cart button and the floating cart bar, so the 5 tabs are
// Home · Categories · Wishlist · Orders · Account.

export default function BottomNav() {
  const pathname = usePathname();
  const { count } = useWishlist();
  const { user } = useCatalog();
  if (/^\/(farmer|admin|delivery)/.test(pathname)) return null;

  const tabs: { href: string; label: string; icon: IconName; active: boolean; badge?: number }[] = [
    { href: "/", label: "Home", icon: "home", active: pathname === "/" },
    { href: "/categories", label: "Categories", icon: "grid", active: pathname.startsWith("/categor") || pathname.startsWith("/search") || pathname.startsWith("/product") },
    { href: "/wishlist", label: "Wishlist", icon: "heart", active: pathname === "/wishlist", badge: count },
    { href: "/orders", label: "Orders", icon: "receipt", active: pathname.startsWith("/orders") || pathname.startsWith("/order-confirmation") },
    { href: user ? "/account" : "/login", label: user ? "Account" : "Log in", icon: "user", active: pathname.startsWith("/account") || ["/wallet", "/login", "/register"].includes(pathname) },
  ];

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid h-[66px] grid-cols-5">
        {tabs.map((t) => (
          <li key={t.label}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${t.active ? "font-extrabold text-brand" : "font-semibold text-muted"}`}
            >
              {t.active && <span className="absolute inset-x-5 top-0 h-[3px] animate-fade-in rounded-b-full bg-brand" aria-hidden="true" />}
              <Icon name={t.icon} className="h-[22px] w-[22px]" strokeWidth={t.active ? 2.2 : 1.8} />
              {t.label}
              {!!t.badge && t.badge > 0 && (
                <span key={t.badge} className="tnum absolute left-1/2 top-2 ml-1.5 flex h-[18px] min-w-[18px] animate-pop items-center justify-center rounded-full bg-chilli px-1 text-[10.5px] font-extrabold text-white" aria-label={`${t.badge} saved`}>
                  {t.badge}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
