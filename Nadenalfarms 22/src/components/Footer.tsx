import Link from "next/link";
import { COD_TEXT, MIN_WALLET_TOPUP } from "@/lib/rules";
import type { CategoryInfo } from "@/lib/types";
import { SITE, hasValue } from "@/lib/site";
import { Icon } from "@/components/kit";
import Logo from "./Logo";

// FOOTER – every link goes to a real page.
// Contact details come from src/lib/site.ts and are shown ONLY when the client has filled them in
// (no made-up phone numbers or addresses).
export default function Footer({ categories }: { categories: CategoryInfo[] }) {
  const c = SITE.contact;
  const contact = [
    hasValue(c.phone) && { icon: "phone" as const, text: c.phone, href: `tel:${c.phone.replace(/\s/g, "")}` },
    hasValue(c.whatsapp) && { icon: "chat" as const, text: `WhatsApp +${c.whatsapp}`, href: `https://wa.me/${c.whatsapp}` },
    hasValue(c.email) && { icon: "mail" as const, text: c.email, href: `mailto:${c.email}` },
    hasValue(c.address) && { icon: "pin" as const, text: c.address, href: undefined },
    hasValue(c.hours) && { icon: "clock" as const, text: c.hours, href: undefined },
  ].filter(Boolean) as { icon: "phone" | "chat" | "mail" | "pin" | "clock"; text: string; href?: string }[];

  return (
    <footer className="mt-10 bg-forest pb-24 text-white md:pb-0">
      <div className="container-x grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo height={104} />
          <p className="max-w-xs text-sm leading-relaxed text-[#C9D6BC]">{SITE.tagline}</p>
          {contact.length > 0 ? (
            <ul className="space-y-1.5 text-sm text-[#C9D6BC]">
              {contact.map((x) => (
                <li key={x.text} className="flex items-start gap-2">
                  <Icon name={x.icon} className="mt-0.5 h-4 w-4 shrink-0" />
                  {x.href ? <a href={x.href} className="hover:text-white">{x.text}</a> : <span>{x.text}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <Link href="/contact" className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-white/10 px-3 text-sm font-semibold hover:bg-white/15">
              <Icon name="chat" className="h-4 w-4" /> Send us a message
            </Link>
          )}
        </div>

        <FooterCol title="Shop">
          <FLink href="/products">All products</FLink>
          {categories.filter((c) => c.status === "ACTIVE").map((cat) => <FLink key={cat.id} href={`/category/${cat.id}`}>{cat.name}</FLink>)}
          {categories.filter((c) => c.status === "COMING_SOON").map((cat) => (
            <FLink key={cat.id} href={`/category/${cat.id}`}>{cat.name} <span className="ml-1.5 rounded-full bg-white/10 px-1.5 text-[10px] font-bold uppercase">Soon</span></FLink>
          ))}
        </FooterCol>

        <FooterCol title="Your account">
          <FLink href="/account">My profile</FLink>
          <FLink href="/orders">My orders</FLink>
          <FLink href="/wishlist">Wishlist</FLink>
          <FLink href="/wallet">Wallet</FLink>
          <FLink href="/account/addresses">Saved addresses</FLink>
          <FLink href="/cart">Cart</FLink>
        </FooterCol>

        <FooterCol title="Help">
          <FLink href="/about">About us</FLink>
          <FLink href="/faq">FAQ</FLink>
          <FLink href="/contact">Contact us</FLink>
          <FLink href="/trace">QR traceability</FLink>
          <FLink href="/pre-order">Pre-orders</FLink>
          <FLink href="/register?role=FARMER">Sell as a farmer</FLink>
          <FLink href="/register?role=DELIVERY">Deliver with us</FLink>
        </FooterCol>

        <FooterCol title="Policies">
          <FLink href="/privacy-policy">Privacy policy</FLink>
          <FLink href="/terms">Terms &amp; conditions</FLink>
          <FLink href="/refund-policy">Cancellation &amp; refund</FLink>
          <li className="pt-2 text-xs leading-relaxed text-[#C9D6BC]">
            Cash on delivery ({COD_TEXT.tagline.toLowerCase()}), Nadendla wallet (top up from ₹{MIN_WALLET_TOPUP}), and UPI, card or net-banking through Razorpay once online payment is switched on.
          </li>
        </FooterCol>
      </div>
      <div className="border-t border-white/10">
        <p className="container-x py-4 text-xs text-[#C9D6BC]">
          © {new Date().getFullYear()} {hasValue(SITE.legal.businessName) ? SITE.legal.businessName : SITE.name} · Product photos: Pexels (free licence) and our farmers
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-extrabold">{title}</p>
      <ul className="mt-3 space-y-0.5">{children}</ul>
    </div>
  );
}
function FLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="inline-flex min-h-[34px] items-center text-sm text-[#C9D6BC] transition hover:text-white">{children}</Link>
    </li>
  );
}
