"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PendingCashRequests } from "@/lib/cash/PendingCashRequests";

export const OWNER_CASH_RESOLVED_EVENT = "ucom-owner-cash-resolved";

export function OwnerCashBanner() {
  const router = useRouter();

  return (
    <PendingCashRequests
      queuedIds={[]}
      onBusyChange={() => undefined}
      onResolved={(action) => {
        toast.success("ยืนยันรายการเงินสดเดิมแล้ว");
        window.dispatchEvent(new CustomEvent(OWNER_CASH_RESOLVED_EVENT, { detail: { action } }));
        router.refresh();
      }}
    />
  );
}
