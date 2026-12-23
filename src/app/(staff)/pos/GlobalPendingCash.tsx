"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PendingCashRequests } from "@/lib/cash/PendingCashRequests";
import { clearReceipt } from "@/lib/cash/receipt";
import { readQueue, removeFromQueue } from "./queue";

export const POS_QUEUE_CHANGED_EVENT = "ucom-pos-queue-changed";
export const CASH_PENDING_BUSY_EVENT = "ucom-cash-pending-busy";
export const CASH_PENDING_RESOLVED_EVENT = "ucom-cash-pending-resolved";

export type CashPendingResolvedDetail = {
  action: string;
  id: string;
};

export function notifyPosQueueChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(POS_QUEUE_CHANGED_EVENT));
  }
}

export function GlobalPendingCash() {
  const [queuedIds, setQueuedIds] = useState<string[]>([]);

  useEffect(() => {
    const syncQueueIds = () => {
      setQueuedIds(readQueue().map((sale) => sale.clientUuid));
    };
    Promise.resolve().then(syncQueueIds);
    window.addEventListener("storage", syncQueueIds);
    window.addEventListener(POS_QUEUE_CHANGED_EVENT, syncQueueIds);
    return () => {
      window.removeEventListener("storage", syncQueueIds);
      window.removeEventListener(POS_QUEUE_CHANGED_EVENT, syncQueueIds);
    };
  }, []);

  return (
    <PendingCashRequests
      queuedIds={queuedIds}
      onBusyChange={(isBusy) => {
        window.dispatchEvent(new CustomEvent<boolean>(CASH_PENDING_BUSY_EVENT, { detail: isBusy }));
      }}
      onResolved={(action, id) => {
        if (action === "covered_sale") {
          removeFromQueue(id);
          clearReceipt(id);
          notifyPosQueueChanged();
        }
        toast.success("ยืนยันรายการเดิมเรียบร้อยแล้ว");
        window.dispatchEvent(
          new CustomEvent<CashPendingResolvedDetail>(CASH_PENDING_RESOLVED_EVENT, {
            detail: { action, id },
          }),
        );
      }}
    />
  );
}
