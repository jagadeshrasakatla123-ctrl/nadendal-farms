import Image from "next/image";
import type { Farmer } from "@/lib/types";
import { VerifiedTick } from "@/components/kit";

// FARMER CARD – who grows the food. The badge comes from the admin's "verified" switch.
export default function FarmerCard({ farmer: f, productCount }: { farmer: Farmer; productCount?: number }) {
  const initials = f.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="card flex w-[260px] shrink-0 flex-col gap-3 p-4 sm:w-auto">
      <div className="flex items-center gap-3">
        {f.photoUrl ? (
          <Image src={f.photoUrl} alt={f.name} width={56} height={56} unoptimized={!f.photoUrl.startsWith("/")} className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-50 text-lg font-extrabold text-brand-dark" aria-hidden="true">{initials}</span>
        )}
        <div className="min-w-0">
          <p className="flex items-center gap-1 font-extrabold leading-tight">{f.name}{f.verified && <VerifiedTick className="h-4 w-4" />}</p>
          <p className="truncate text-sm text-muted">{f.farm}</p>
        </div>
      </div>
      <ul className="space-y-0.5 text-[13px] text-muted">
        {f.location && <li>{f.location}</li>}
        {f.speciality && <li className="text-ink">{f.speciality}</li>}
        <li>{f.yearsFarming > 0 ? `${f.yearsFarming} years farming` : "New on Nadendla Farms"}{productCount !== undefined && ` · ${productCount} ${productCount === 1 ? "product" : "products"}`}</li>
      </ul>
      <span className={`chip self-start py-1 ${f.verified ? "bg-brand-50 text-brand-dark" : "bg-[#F1EEE8] text-muted"}`}>
        {f.verified ? "Verified farmer" : "Verification pending"}
      </span>
    </div>
  );
}
