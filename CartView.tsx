"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { productHref, useCatalog } from "@/context/CatalogContext";
import { useToast } from "@/context/ToastContext";
import { validateCart } from "@/lib/actions/cart";
import type { CartCheck } from "@/lib/cart";
import { DELIVERY_FEE, FREE_DELIVERY_ABOVE, FREE_DELIVERY_TEXT, freeDeliveryGap, rupees } from "@/lib/rules";
import { MAX_QTY_PER_LINE } from "@/lib/validate";
import { EmptyState, Icon, PriceTag } from "@/components/kit";
import { Message, Spinner } from "@/components/ui";
import ProductImage from "./ProductImage";
import type { Product } from "@/lib/types";

// CART CONTENTS – used by the desktop side drawer and the phone /cart page.
// The list updates straight away when you change something. In the background the SERVER checks every
// item (still on sale? enough stock? today's price?) and the cart shows any problem before checkout.
// Final prices are worked out again by the server at checkout.

export default function CartView({ onLeave, stickyButton = false }: { onLeave?: () => void; stickyButton?: boolean }) {
  const c = useCart();
  const { getProduct, getFarmer, user } = useCatalog();
  const router = useRouter();
  const [check, setCheck] = useState<CartCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const seq = useRef(0);

  // Ask the server about the cart whenever it changes (after a short pause).
  const key = JSON.stringify(c.lines);
  useEffect(() => {
    if (!c.ready || Object.keys(c.lines).length === 0) { setCheck(null); return; }
    const mine = ++seq.current;
    setChecking(true);
    const t = setTimeout(() => {
      validateCart(c.lines)
        .then((r) => { if (mine === seq.current) { setCheck(r); setCheckFailed(!r); } })
        .catch(() => { if (mine === seq.current) setCheckFailed(true); })
        .finally(() => { if (mine === seq.current) setChecking(false); });
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, c.ready]);

  if (!c.ready) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading your cart">
        <div className="skeleton h-16 rounded-2xl" />
        {[0, 1, 2].map((i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}
        <div className="skeleton h-32 rounded-2xl" />
      </div>
    );
  }

  const items = Object.entries(c.lines)
    .map(([id, q]) => ({ p: getProduct(id), q, id }))
    .filter((x): x is { p: Product; q: number; id: string } => !!x.p);

  if (items.length === 0) {
    return (
      <div className="p-4">
        <EmptyState icon="cart" title="Your cart is empty" text="Add fresh produce straight from our farmers." action={{ label: "Start shopping", href: "/products" }} />
      </div>
    );
  }

  const issueFor = (id: string) => check?.issues.find((i) => i.productId === id)?.message ?? null;
  const fresh = check && !checking ? check : null; // server numbers that match the cart on screen
  const subtotal = fresh ? fresh.subtotal : c.subtotal;
  const delivery = fresh ? fresh.deliveryFee : c.delivery;
  const total = fresh ? fresh.total : c.total;
  const hasIssues = !!fresh && fresh.issues.length > 0;
  const away = freeDeliveryGap(subtotal, user ? user.firstOrder ?? null : null); // null = this customer already had their first order
  const progress = Math.min(100, Math.round((subtotal / FREE_DELIVERY_ABOVE) * 100));
  const checkout = () => {
    if (hasIssues) return;
    onLeave?.();
    router.push(user ? "/checkout" : "/login?next=/checkout");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4">
        {away === null ? (
          <p className="flex items-center gap-2 text-sm font-bold">
            <Icon name="truck" className="h-5 w-5 text-brand" /> Delivery charge <span className="tnum">{rupees(DELIVERY_FEE)}</span>
          </p>
        ) : (
          <>
            <p className="flex items-center gap-2 text-sm font-bold">
              <Icon name="truck" className="h-5 w-5 text-brand" />
              {away > 0 ? <>Add <span className="tnum">{rupees(away)}</span> more for free delivery on your first order</> : user ? "Your first order qualifies for free standard delivery" : "Your first order of this size gets free delivery"}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-50" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Progress to free delivery">
              <div className="h-full rounded-full bg-brand transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
          </>
        )}
        <p className="mt-1.5 text-[11px] text-muted">{FREE_DELIVERY_TEXT.rule} Some delivery areas have their own charge – shown at checkout.</p>
      </div>

      {hasIssues && (
        <Message kind="error">Some items need your attention before checkout. Change or remove them below.</Message>
      )}

      <ul className="card divide-y divide-line">
        {items.map(({ p, q, id }) => {
          const issue = issueFor(id);
          const serverPrice = fresh?.prices[id];
          const priceChanged = serverPrice !== undefined && serverPrice !== p.price;
          return (
            <li key={id} className={`flex gap-3 p-3 ${issue ? "bg-danger-50/40" : ""}`}>
              <Link href={productHref(p)} onClick={onLeave} className="shrink-0">
                <ProductImage src={p.imageUrl} alt={p.name} emoji={p.emoji} sizes="64px" className="h-16 w-16 rounded-xl text-3xl" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link href={productHref(p)} onClick={onLeave} className="truncate text-sm font-bold hover:text-brand-dark">{p.name}</Link>
                <p className="truncate text-xs text-muted">{p.unit} · <span className="tnum">{rupees(serverPrice ?? p.price)}</span> each · {getFarmer(p.farmerId)?.farm}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <PriceTag price={(serverPrice ?? p.price) * q} mrp={Math.max(p.mrp, serverPrice ?? p.price) * q} size="sm" />
                  <CartQty product={p} qty={q} />
                </div>
                {priceChanged && <p className="text-xs font-semibold text-turmeric-ink">Price updated to {rupees(serverPrice!)} each.</p>}
                {issue && <p role="alert" className="text-xs font-bold text-danger">{issue}</p>}
                <button type="button" onClick={() => c.remove(id)} aria-label={`Remove ${p.name} from cart`} className="mt-1 min-h-[32px] self-start text-xs font-semibold text-danger underline-offset-2 hover:underline">
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="card space-y-2 p-4 text-sm">
        <h3 className="flex items-center justify-between font-extrabold">Bill details {checking && <span className="flex items-center gap-1 text-xs font-semibold text-muted"><Spinner className="h-3 w-3" /> checking prices…</span>}</h3>
        <Row label="Items total" value={rupees(subtotal)} />
        {c.savings > 0 && <Row label="You save on MRP" value={`− ${rupees(c.savings)}`} green />}
        <Row label="Standard delivery" value={delivery === 0 ? "FREE" : rupees(delivery)} />
        <div className="border-t border-dashed border-line pt-2">
          <Row label="Estimated total" value={rupees(total)} bold />
        </div>
        <p className="text-xs text-muted">Coupons, delivery slots and any area charges are added at checkout, where the final total is confirmed.</p>
        {checkFailed && <p className="text-xs text-muted">Couldn&apos;t check prices just now – they will be checked at checkout.</p>}
      </div>

      <div className={stickyButton ? "sticky bottom-[76px] z-30 -mx-4 bg-page/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0" : ""}>
        <button type="button" onClick={checkout} disabled={hasIssues} className="btn-primary h-12 w-full text-[15px] disabled:opacity-60">
          {hasIssues ? "Fix the items above to continue" : <>{user ? "Proceed to checkout" : "Log in to checkout"} · <span className="tnum">{rupees(total)}</span></>}
        </button>
        {!user && <p className="mt-1.5 text-center text-xs text-muted">Your cart is kept when you log in.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/products" onClick={onLeave} className="btn-ghost text-brand"><Icon name="back" className="h-4 w-4" /> Continue shopping</Link>
        <button type="button" onClick={() => { if (window.confirm("Remove everything from your cart?")) c.clear(); }} className="min-h-[44px] px-3 text-xs font-semibold text-danger hover:underline">Clear cart</button>
      </div>
    </div>
  );
}

/** −  [qty]  +  where the number can also be typed. */
function CartQty({ product, qty }: { product: Product; qty: number }) {
  const c = useCart();
  const toast = useToast();
  const [text, setText] = useState(String(qty));
  useEffect(() => setText(String(qty)), [qty]);
  const limit = Math.min(product.stock, MAX_QTY_PER_LINE);

  const commit = () => {
    const n = Number(text);
    if (!text || !Number.isInteger(n) || n < 0) { setText(String(qty)); toast.show("Enter a whole number.", "error"); return; }
    if (n === qty) return;
    if (n === 0 && !window.confirm(`Remove ${product.name} from your cart?`)) { setText(String(qty)); return; }
    const msg = c.setQty(product.id, n);
    if (msg) toast.show(msg, "error");
  };
  const step = (d: number) => {
    if (d > 0) { const err = c.add(product.id); if (err) toast.show(err, "error"); }
    else c.decrease(product.id);
  };

  return (
    <div className="tnum flex h-10 items-center rounded-xl bg-brand font-extrabold text-white">
      <button type="button" onClick={() => step(-1)} aria-label={qty === 1 ? `Remove ${product.name}` : `One less ${product.name}`} className="flex h-10 w-9 items-center justify-center rounded-l-xl hover:bg-brand-dark active:scale-90">
        <Icon name="minus" className="h-4 w-4" strokeWidth={2.6} />
      </button>
      <input
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        inputMode="numeric"
        aria-label={`Quantity of ${product.name} (1 to ${limit})`}
        className="h-8 w-9 rounded-md bg-white/15 text-center text-sm font-extrabold text-white outline-none focus:bg-white focus:text-ink"
      />
      <button type="button" onClick={() => step(1)} disabled={qty >= limit} aria-label={`One more ${product.name}`} className="flex h-10 w-9 items-center justify-center rounded-r-xl hover:bg-brand-dark active:scale-90 disabled:opacity-50">
        <Icon name="plus" className="h-4 w-4" strokeWidth={2.6} />
      </button>
    </div>
  );
}

function Row({ label, value, bold, green }: { label: string; value: string; bold?: boolean; green?: boolean }) {
  return (
    <div className={`tnum flex justify-between gap-3 ${bold ? "text-base font-extrabold" : ""} ${green ? "font-semibold text-brand-dark" : ""}`}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}
