export const PENDING_CASH_EVENTS = {
  RESOLVED: "ucom:pending-cash-resolved",
  BUSY: "ucom:pending-cash-busy",
  QUEUED_IDS: "ucom:pending-cash-queued-ids",
} as const;

export type PendingCashResolvedDetail = { action: string; id: string };
export type PendingCashBusyDetail = { isBusy: boolean };
export type PendingCashQueuedIdsDetail = { ids: string[] } | string[];
