"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatDate } from "../sf-commissions/utils";

// " · ซื้อจาก ร้าน A บิล INV-1 (26 ธ.ค. 2569)" — empty for phones added before purchase bills (ADR 0037).
export function PurchaseSource({ deviceId }: { deviceId: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let isCurrent = true;
    void createClient().from("v_purchase_bill_lines").select("supplier_name, bill_no, bill_date").eq("device_unit_id", deviceId).maybeSingle()
      .then(({ data }) => {
        if (isCurrent && data) setText(` · ซื้อจาก ${data.supplier_name}${data.bill_no ? ` บิล ${data.bill_no}` : ""} (${formatDate(data.bill_date)})`);
      });
    return () => { isCurrent = false; };
  }, [deviceId]);
  return <span data-testid="stock-purchase-source">{text}</span>;
}
