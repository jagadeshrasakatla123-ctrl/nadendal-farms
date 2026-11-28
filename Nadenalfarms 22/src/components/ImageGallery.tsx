"use client";
// PRODUCT PHOTO GALLERY
// - Swipe between photos on phones; arrows and thumbnails on computers.
// - Tap / click a photo to open a large preview (arrows, Escape to close).
// - All photos sit in the same square frame so the page never jumps.
// - No photo? A clearly-labelled placeholder is shown – never a picture of something else.
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/kit";
import ProductImage from "./ProductImage";

export default function ImageGallery({ images, alt, emoji, dim = false, compact = false, priority = false }: {
  images: string[]; alt: string; emoji: string; dim?: boolean; compact?: boolean; priority?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const many = images.length > 1;

  // Back to the first photo only when the photos really change (not on the page's automatic refresh).
  const photosKey = images.join("|");
  useEffect(() => { setIndex(0); track.current?.scrollTo({ left: 0 }); }, [photosKey]);

  const go = useCallback((i: number) => {
    const el = track.current;
    if (!el) return;
    const next = (i + images.length) % images.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    setIndex(next);
  }, [images.length]);

  if (images.length === 0) {
    return (
      <div className="relative">
        <ProductImage src={null} alt={alt} emoji={emoji} dim={dim} className={`aspect-square w-full rounded-3xl ${compact ? "text-7xl" : "text-8xl"}`} />
        <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-muted shadow-card">Photo coming soon</span>
      </div>
    );
  }

  return (
    <div>
      <div className="group relative">
        <div
          ref={track}
          onScroll={(e) => { const el = e.currentTarget; setIndex(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1))); }}
          className="no-scrollbar flex aspect-square w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden rounded-3xl bg-[#F1F4EC]"
          aria-roledescription="carousel"
          aria-label={`${alt} photos`}
        >
          {images.map((src, i) => (
            <button key={`${src}-${i}`} type="button" onClick={() => setPreview(i)} aria-label={`Enlarge photo ${i + 1} of ${images.length}`}
              className="relative h-full w-full shrink-0 snap-center cursor-zoom-in">
              <ProductImage src={src} alt={i === 0 ? alt : `${alt} – photo ${i + 1}`} emoji={emoji} dim={dim} priority={priority && i === 0}
                sizes="(max-width: 768px) 100vw, 560px" className={`h-full w-full ${compact ? "text-7xl" : "text-8xl"}`} />
            </button>
          ))}
        </div>
        {many && (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous photo" className="absolute left-2 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow-card transition hover:bg-white md:flex md:opacity-0 md:group-hover:opacity-100">
              <Icon name="back" className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label="Next photo" className="absolute right-2 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 shadow-card transition hover:bg-white md:flex md:opacity-0 md:group-hover:opacity-100">
              <Icon name="next" className="h-5 w-5" />
            </button>
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5" aria-hidden="true">
              {images.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-brand" : "w-1.5 bg-white/90"}`} />)}
            </div>
          </>
        )}
        <span className="pointer-events-none absolute bottom-3 right-3 hidden h-8 w-8 items-center justify-center rounded-full bg-white/90 text-ink shadow-card md:flex" aria-hidden="true">
          <Icon name="expand" className="h-4 w-4" />
        </span>
      </div>

      {many && !compact && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {images.map((src, i) => (
            <button key={`t-${src}-${i}`} type="button" onClick={() => go(i)} aria-label={`Show photo ${i + 1}`} aria-current={i === index}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${i === index ? "border-brand" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <ProductImage src={src} alt="" emoji={emoji} sizes="64px" className="h-full w-full text-2xl" />
            </button>
          ))}
        </div>
      )}

      {preview !== null && <Lightbox images={images} start={preview} alt={alt} emoji={emoji} onClose={() => setPreview(null)} />}
    </div>
  );
}

/** Full-screen photo preview. */
function Lightbox({ images, start, alt, emoji, onClose }: { images: string[]; start: number; alt: string; emoji: string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const n = images.length;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setI((x) => (x + 1) % n);
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + n) % n);
    };
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prev; };
  }, [n, onClose]);

  return (
    <div className="fixed inset-0 z-[80] flex animate-fade-in flex-col bg-ink/95" role="dialog" aria-modal="true" aria-label={`${alt} – photo preview`}>
      <div className="flex items-center justify-between p-3 text-white">
        <span className="tnum text-sm font-semibold">{i + 1} / {n}</span>
        <button type="button" onClick={onClose} aria-label="Close preview" autoFocus className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10">
          <Icon name="close" className="h-6 w-6" />
        </button>
      </div>
      <div className="relative flex-1" onClick={onClose}>
        <div className="absolute inset-4 sm:inset-10" onClick={(e) => e.stopPropagation()}>
          <ProductImage key={i} src={images[i]} alt={alt} emoji={emoji} fit="contain" sizes="100vw" className="h-full w-full animate-fade-in bg-transparent text-9xl" />
        </div>
        {n > 1 && (
          <>
            <button type="button" onClick={(e) => { e.stopPropagation(); setI((x) => (x - 1 + n) % n); }} aria-label="Previous photo" className="absolute left-3 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
              <Icon name="back" className="h-6 w-6" />
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); setI((x) => (x + 1) % n); }} aria-label="Next photo" className="absolute right-3 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
              <Icon name="next" className="h-6 w-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
