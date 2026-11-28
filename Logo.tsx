import Image from "next/image";

// THE NADENDLA FARMS LOGO – the client's ORIGINAL artwork, used exactly as supplied.
//   public/brand/nadendla-farms-logo.png          ← used on the site
//   public/brand/nadendla-farms-logo-original.jpg ← the untouched file the client sent
// The only change from the original file: the black area OUTSIDE the white rounded tile was made
// transparent so it sits cleanly on any background. Artwork, lettering, green colour and proportions
// are untouched. Never recolour, crop, stretch or redraw it – always pass a height and the width
// follows the original proportions.
// (Older files in /public/brand – horizontal, emblem and white versions – are no longer used.)

export const LOGO_SRC = "/brand/nadendla-farms-logo.png";
const W = 638, H = 640; // size of the file above

export default function Logo({ height = 48, priority = false, className = "" }: {
  height?: number;
  priority?: boolean;
  className?: string;
}) {
  const width = Math.round((W / H) * height);
  return (
    <Image
      src={LOGO_SRC}
      alt="Nadendla Farms"
      width={width}
      height={height}
      priority={priority}
      className={`select-none ${className}`}
      style={{ width, height }}
      draggable={false}
    />
  );
}
