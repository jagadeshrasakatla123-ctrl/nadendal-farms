"use client";
// ANNOUNCEMENT BAR – the thin strip at the very top of the shop.
// 1. Sample-data notice (yellow) – shown automatically while any SAMPLE product (npm run db:setup:demo)
//    is on sale, and gone as soon as there are none. The wording is in src/lib/site.ts (demoNotice).
// 2. The store's real rules (from src/lib/rules.ts). Phones show one at a time, computers show all three.
// No invented offers: add real campaigns here only when the client confirms them.
import { useEffect, useState } from "react";
import { SITE, hasValue } from "@/lib/site";
import { Icon, TRUST_POINTS } from "@/components/kit";
import { useCatalog } from "@/context/CatalogContext";

export default function AnnouncementBar() {
  const { hasSamples } = useCatalog();
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % TRUST_POINTS.length), 4000);
    return () => clearInterval(t);
  }, []);
  const current = TRUST_POINTS[i];

  return (
    <div>
      {hasSamples && hasValue(SITE.demoNotice) && (
        <p className="bg-turmeric-50 px-4 py-1.5 text-center text-[12px] font-bold leading-snug text-turmeric-ink">
          <Icon name="info" className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
          {SITE.demoNotice}
        </p>
      )}
      <div className="bg-forest text-[12.5px] font-semibold text-[#DDE8CF]">
        {/* Phones: one message at a time */}
        <p key={i} className="flex h-8 animate-fade-in items-center justify-center gap-1.5 px-4 md:hidden">
          <Icon name={current.icon} className="h-4 w-4 shrink-0" />
          <span className="truncate">{current.short}</span>
        </p>
        {/* Computers: all of them */}
        <ul className="container-x hidden h-9 items-center justify-center gap-8 md:flex">
          {TRUST_POINTS.map((t) => (
            <li key={t.short} className="flex items-center gap-1.5">
              <Icon name={t.icon} className="h-4 w-4" />
              {t.short}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
