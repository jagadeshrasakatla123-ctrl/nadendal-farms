import Image from "next/image";
import Link from "next/link";
import { SITE } from "@/lib/site";

// HOME PAGE BANNER – one clear message, year-round. Edit the words in src/lib/site.ts.
// Photo: free Pexels farm photo (swap for the client's own farm photo when available).
const PHOTO = "https://images.pexels.com/photos/2694393/pexels-photo-2694393.jpeg?auto=compress&cs=tinysrgb&w=1600";

export default function HeroBanners() {
  const h = SITE.hero;
  return (
    <section className="container-x pt-4 md:pt-6">
      <div className="relative overflow-hidden rounded-3xl bg-forest">
        <Image src={PHOTO} alt="" fill priority sizes="(max-width: 1280px) 100vw, 1216px" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-forest via-forest/85 to-forest/30" aria-hidden="true" />
        <div className="relative flex min-h-[220px] max-w-xl flex-col justify-center gap-3 p-6 sm:min-h-[300px] sm:p-10">
          <span className="self-start rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">{h.eyebrow}</span>
          <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-white sm:text-4xl">{h.title}</h1>
          <p className="text-sm text-[#DDE8CF] sm:text-base">{h.text}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Link href={h.primary.href} className="btn-secondary">{h.primary.label}</Link>
            <Link href={h.secondary.href} className="inline-flex min-h-[44px] items-center rounded-xl border-[1.5px] border-white px-5 text-sm font-bold text-white hover:bg-white/10">{h.secondary.label}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
