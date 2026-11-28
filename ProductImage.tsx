"use client";
import Image from "next/image";
import { useState } from "react";

// PRODUCT PHOTO
// Real photos (Pexels stock photos and farmers' own uploads) are resized and compressed by
// Next.js for each screen, so phones download small files. If a photo can't load
// (no internet, deleted file) the product's emoji is shown instead, so the page never looks broken.
//
// Photos load lazily (only when they scroll into view) unless `priority` is set for the first ones.
// `className` sets the box size and shape (e.g. "h-16 w-16 rounded-xl"); `sizes` tells the
// browser how wide the photo is shown, so it picks the right file size.

// Only these sources go through the optimiser (see next.config.mjs). Anything else is shown as-is.
const optimisable = (src: string) => src.startsWith("/") || src.startsWith("https://images.pexels.com/");

export default function ProductImage({ src, alt, emoji, className = "", dim = false, sizes = "200px", priority = false, fit = "cover" }: {
  src: string | null;
  alt: string;
  emoji: string;
  className?: string;
  dim?: boolean;
  sizes?: string;
  priority?: boolean;
  fit?: "cover" | "contain";
}) {
  const [failed, setFailed] = useState(false);
  const show = !!src && !failed;
  return (
    <div className={`relative overflow-hidden bg-[#F1F4EC] ${className} ${dim ? "opacity-55 grayscale" : ""}`}>
      {show ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          unoptimized={!optimisable(src)}
          onError={() => setFailed(true)}
          className={fit === "contain" ? "object-contain" : "object-cover"}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center" role="img" aria-label={alt}>
          <span aria-hidden="true">{emoji}</span>
        </span>
      )}
    </div>
  );
}
