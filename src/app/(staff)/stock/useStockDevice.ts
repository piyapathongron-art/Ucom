"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { StockRow } from "./types";

export type StockDevice = Pick<StockRow, "name" | "status" | "acquisition" | "cost" | "price">;
type Lookup = { imei: string; device: StockDevice | null } | null;

// Looks a typed/scanned IMEI up in stock (add-device duplicate check, consign-out preview).
// It is only a preview: the RPCs still enforce uniqueness and eligibility.
export function useStockDevice(imei: string) {
  const [lookup, setLookup] = useState<Lookup>(null);
  const code = imei.trim();
  useEffect(() => {
    if (code.length < 6) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      void Promise.resolve(createClient().from("v_pos_stock").select("name, status, acquisition, cost, price")
        .eq("kind", "device").eq("code", code).maybeSingle())
        .then((result) => { if (isCurrent) setLookup({ imei: code, device: result.error ? null : result.data }); });
    }, 300);
    return () => { isCurrent = false; clearTimeout(timer); };
  }, [code]);
  // A lookup for an older IMEI is never shown.
  return { isSearching: code.length >= 6 && lookup?.imei !== code, device: lookup?.imei === code ? lookup.device : undefined };
}
