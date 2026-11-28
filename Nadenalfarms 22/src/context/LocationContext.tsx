"use client";
// DELIVERY LOCATION – the PIN code shown in the header ("Deliver to 522001").
// Kept in this browser (localStorage). It is a convenience only:
//  - it pre-fills the PIN code at checkout when no saved address is chosen;
//  - it does NOT check whether we deliver there – the delivery-area list is still being
//    confirmed by the client (see DeliveryCheck.tsx). The picker says so plainly.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export interface DeliveryLocation { pin: string; town?: string; label?: string }
interface LocationCtx {
  location: DeliveryLocation | null;
  setLocation: (l: DeliveryLocation | null) => void;
  pickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
}

const Ctx = createContext<LocationCtx | null>(null);
const KEY = "nadendlafarms-location";
export const isPinCode = (v: string) => /^[1-9]\d{5}$/.test(v.trim());

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [location, setLoc] = useState<DeliveryLocation | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (saved && typeof saved.pin === "string" && isPinCode(saved.pin)) setLoc(saved);
    } catch {}
  }, []);

  const setLocation = useCallback((l: DeliveryLocation | null) => {
    setLoc(l);
    try {
      if (l) localStorage.setItem(KEY, JSON.stringify(l));
      else localStorage.removeItem(KEY);
    } catch {}
  }, []);

  const value = useMemo<LocationCtx>(() => ({
    location, setLocation, pickerOpen,
    openPicker: () => setPickerOpen(true),
    closePicker: () => setPickerOpen(false),
  }), [location, setLocation, pickerOpen]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocation() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useLocation must be used inside LocationProvider");
  return c;
}
