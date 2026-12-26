"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PendingCashRequests } from "./PendingCashRequests";
import {
  PENDING_CASH_EVENTS,
  type PendingCashBusyDetail,
  type PendingCashQueuedIdsDetail,
  type PendingCashResolvedDetail,
} from "./pendingEvents";

function parseQueuedIds(detail: unknown): string[] {
  if (Array.isArray(detail)) {
    return detail.filter((item): item is string => typeof item === "string");
  }
  if (detail && typeof detail === "object" && "ids" in detail && Array.isArray((detail as { ids?: unknown }).ids)) {
    return (detail as { ids: unknown[] }).ids.filter((item): item is string => typeof item === "string");
  }
  return [];
}

export function GlobalPendingCash() {
  const pathname = usePathname();
  const router = useRouter();
  const [queuedIds, setQueuedIds] = useState<string[]>([]);

  useEffect(() => {
    const onQueuedIds = (event: Event) => {
      const custom = event as CustomEvent<PendingCashQueuedIdsDetail>;
      setQueuedIds(parseQueuedIds(custom.detail));
    };
    window.addEventListener(PENDING_CASH_EVENTS.QUEUED_IDS, onQueuedIds);
    return () => {
      window.removeEventListener(PENDING_CASH_EVENTS.QUEUED_IDS, onQueuedIds);
    };
  }, []);

  const handleResolved = useCallback((action: string, id: string) => {
    window.dispatchEvent(
      new CustomEvent<PendingCashResolvedDetail>(PENDING_CASH_EVENTS.RESOLVED, {
        detail: { action, id },
      }),
    );
    router.refresh();
  }, [router]);

  const handleBusyChange = useCallback((isBusy: boolean) => {
    window.dispatchEvent(
      new CustomEvent<PendingCashBusyDetail>(PENDING_CASH_EVENTS.BUSY, {
        detail: { isBusy },
      }),
    );
  }, []);

  const activeQueuedIds = pathname === "/pos" ? queuedIds : [];
  const hideRecovery = pathname === "/cash";

  return (
    <div className="mb-3 flex flex-col gap-3 px-4 empty:hidden lg:px-0">
      <PendingCashRequests
        queuedIds={activeQueuedIds}
        onResolved={handleResolved}
        onBusyChange={handleBusyChange}
        hideRecovery={hideRecovery}
      />
    </div>
  );
}

export default GlobalPendingCash;
