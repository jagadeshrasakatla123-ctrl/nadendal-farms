"use client";
// QUICK VIEW – a pop-up with a product's photos, price, pack sizes and ADD button, without leaving the list.
// One pop-up for the whole page (not one per card), opened with  useQuickView().open(productId).
import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { discountPercent, productHref, useCatalog } from "./CatalogContext";
import { stockStatus } from "@/lib/productRules";
import { freshness } from "@/lib/display";
import { Icon, PriceTag, VerifiedTick } from "@/components/kit";
import QuantityStepper from "@/components/kit/QuantityStepper";
import Sheet from "@/components/Sheet";
import ImageGallery from "@/components/ImageGallery";
import WishlistButton from "@/components/WishlistButton";
import StockBadge from "@/components/StockBadge";

const Ctx = createContext<{ open: (id: string) => void } | null>(null);

export function QuickViewProvider({ children }: { children: React.ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  const open = useCallback((pid: string) => setId(pid), []);
  const close = useCallback(() => setId(null), []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <QuickView id={id} onClose={close} onSwitch={setId} />
    </Ctx.Provider>
  );
}

export function useQuickView() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useQuickView must be used inside QuickViewProvider");
  return c;
}

function QuickView({ id, onClose, onSwitch }: { id: string | null; onClose: () => void; onSwitch: (id: string) => void }) {
  const { getProduct, getFarmer, getCategory, packSizesOf } = useCatalog();
  const p = id ? getProduct(id) : undefined;
  if (!p) return null;
  const farmer = getFarmer(p.farmerId);
  const cat = getCategory(p.category);
  const sizes = packSizesOf(p);
  const off = discountPercent(p);
  const fresh = freshness(p);
  const status = stockStatus(p);

  return (
    <Sheet open onClose={onClose} title="Quick view" labelId="quick-view-title" size="lg"
      footer={
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1"><PriceTag price={p.price} mrp={p.mrp} /><p className="truncate text-xs text-muted">{p.unit}</p></div>
          <QuantityStepper product={p} size="lg" />
        </div>
      }>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="relative">
          <ImageGallery images={p.images} alt={p.name} emoji={p.emoji} dim={!status.buyable} compact />
          <WishlistButton productId={p.id} productName={p.name} className="absolute right-2 top-2 z-10" />
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {p.isSample && <span className="chip bg-turmeric-50 text-turmeric-ink">Sample</span>}
            {off > 0 && <span className="chip bg-chilli text-white">{off}% OFF</span>}
            {p.organic && <span className="chip bg-brand-50 text-brand-dark">Organic</span>}
            {fresh && <span className={`chip ${fresh.today ? "bg-turmeric text-ink" : "bg-brand-50 text-brand-dark"}`}>{fresh.label}</span>}
          </div>
          <div>
            {cat && <p className="text-xs font-semibold uppercase tracking-wide text-muted">{cat.name}</p>}
            <h3 className="text-xl font-extrabold leading-tight">{p.name}</h3>
            <p className="text-sm text-muted">{p.unit}</p>
          </div>
          <StockBadge product={p} />
          {sizes.length > 1 && (
            <div>
              <p className="mb-1.5 text-sm font-bold">Pack size</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Pack size">
                {sizes.map((s) => (
                  <button key={s.id} type="button" role="radio" aria-checked={s.id === p.id} onClick={() => onSwitch(s.id)}
                    className={`min-h-[44px] rounded-xl border px-3 text-left text-sm transition ${s.id === p.id ? "border-brand bg-brand-50 font-bold ring-1 ring-brand" : "border-line hover:border-brand"}`}>
                    <span className="block">{s.unit}</span>
                    <span className="tnum block text-xs text-muted">₹{s.price.toLocaleString("en-IN")}{!stockStatus(s).buyable && ` · ${stockStatus(s).label}`}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {p.summary && <p className="text-sm leading-relaxed text-muted">{p.summary}</p>}
          {farmer && (
            <p className="flex items-center gap-1 text-sm"><span className="text-muted">Grown by</span> <b>{farmer.farm}</b>{farmer.verified && <VerifiedTick className="h-4 w-4" />}</p>
          )}
          <Link href={productHref(p)} onClick={onClose} className="btn-outline w-full">
            View full details <Icon name="next" className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </Sheet>
  );
}
