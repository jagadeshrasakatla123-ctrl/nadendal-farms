"use client";
import { useState } from "react";
import { PREORDER_ADVANCE_PERCENT, preorderSplit, rupees } from "@/lib/rules";
import { inputCls } from "@/components/kit";

// Shows the advance / remaining split for any amount, using the same rule the checkout will use.
export default function PreorderCalculator() {
  const [value, setValue] = useState("");
  const amount = Math.min(10_00_000, Number(value.replace(/\D/g, "")) || 0);
  const { advance, remaining } = preorderSplit(amount);
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1.5 block font-bold">Order amount (₹)</span>
        <input value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 7))} inputMode="numeric" placeholder="e.g. 1000" className={inputCls} />
      </label>
      <div className="grid grid-cols-2 gap-3" aria-live="polite">
        <div className="rounded-2xl bg-brand p-4 text-white">
          <p className="text-xs font-semibold text-[#DDE8CF]">Advance now ({PREORDER_ADVANCE_PERCENT}%)</p>
          <p className="tnum mt-1 text-2xl font-extrabold">{rupees(advance)}</p>
        </div>
        <div className="rounded-2xl bg-cream p-4">
          <p className="text-xs font-semibold text-muted">Remaining ({100 - PREORDER_ADVANCE_PERCENT}%)</p>
          <p className="tnum mt-1 text-2xl font-extrabold">{rupees(remaining)}</p>
        </div>
      </div>
    </div>
  );
}
