"use client";
import { Icon } from "@/components/kit";

// Opens the browser's print window for the receipt. Choose "Save as PDF" there to download it.
export default function PrintButton({ label = "Print / save receipt as PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn-outline no-print h-12">
      <Icon name="receipt" className="h-5 w-5" /> {label}
    </button>
  );
}
