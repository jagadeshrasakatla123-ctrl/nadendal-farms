import { stockStatus, type StockCode } from "@/lib/productRules";

// AVAILABILITY LABEL – In stock / Low stock (only N left) / Out of stock / Coming soon / Temporarily unavailable.
// Worked out from the real stock number and the seller's availability setting (src/lib/productRules.ts).
const STYLE: Record<StockCode, { text: string; dot: string; bg: string }> = {
  IN_STOCK: { text: "text-brand-dark", dot: "bg-brand", bg: "bg-brand-50" },
  LOW_STOCK: { text: "text-chilli", dot: "bg-chilli", bg: "bg-[#FDEFE7]" },
  OUT_OF_STOCK: { text: "text-muted", dot: "bg-muted", bg: "bg-[#F1EEE8]" },
  COMING_SOON: { text: "text-turmeric-ink", dot: "bg-turmeric", bg: "bg-turmeric-50" },
  UNAVAILABLE: { text: "text-muted", dot: "bg-muted", bg: "bg-[#F1EEE8]" },
};

export default function StockBadge({ product, variant = "chip" }: { product: { stock: number; availability: string }; variant?: "chip" | "text" }) {
  const s = stockStatus(product);
  const st = STYLE[s.code];
  if (variant === "text") {
    return (
      <p className={`flex items-center gap-1 text-[11.5px] font-bold ${st.text}`}>
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dot}`} aria-hidden="true" />
        {s.label}
      </p>
    );
  }
  return (
    <span className={`chip py-1 ${st.bg} ${st.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}
