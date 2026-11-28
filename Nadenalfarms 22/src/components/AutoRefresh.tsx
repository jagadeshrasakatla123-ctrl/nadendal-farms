"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

// LIVE UPDATES: quietly re-loads fresh data from the server every few seconds,
// so stock, prices and order status stay up to date without pressing refresh.
export default function AutoRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
