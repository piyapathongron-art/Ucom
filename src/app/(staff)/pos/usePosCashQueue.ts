"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  CASH_PAUSE_KEY,
  cashMeta as fetchCashMeta,
  getReceivingDevice,
  isCashQueueReadable,
  isDefiniteCashError,
  pauseReceivingPos,
  resumeReceivingPos,
} from "@/lib/cash/client";
import { clearReceipt, sendReceipt } from "@/lib/cash/receipt";
import type { CashMeta, CashStatus } from "@/lib/cash/types";
import { useCashMeta } from "@/lib/cash/useCashStatus";
import { toSafeUserError } from "@/lib/errors";
import type { Json } from "@/lib/types/database";
import {
  CASH_PENDING_BUSY_EVENT,
  CASH_PENDING_RESOLVED_EVENT,
  notifyPosQueueChanged,
  type CashPendingResolvedDetail,
} from "./GlobalPendingCash";
import { markFailed, readQueue, removeFromQueue, type QueuedSale } from "./queue";

function statusToMeta(status: CashStatus): CashMeta {
  return {
    enabled: Boolean(status.epoch),
    epoch: status.epoch,
    version: status.version,
    isReceivingPaused: status.isReceivingPaused,
    ackVersion: status.ackVersion,
    receivingDevice: status.receivingDevice,
    pendingBalance: status.pending,
    drawerBalance: status.drawer,
    availableBalance: status.available,
    reservedBalance: status.reserved,
    asOf: status.asOf,
  };
}

export function usePosCashQueue({
  moneyBusyRef,
  clientUuidRef,
  onSaleResolved,
  onReloadCatalog,
  onReloadWallets,
  onCheckoutError,
}: {
  moneyBusyRef: MutableRefObject<boolean>;
  clientUuidRef: MutableRefObject<string>;
  onSaleResolved: () => void;
  onReloadCatalog: () => void;
  onReloadWallets: () => void;
  onCheckoutError: (message: string) => void;
}) {
  const [deviceId, setDeviceId] = useState("");
  const [metaOverride, setMetaOverride] = useState<CashMeta | null>(null);
  const [errorOverride, setErrorOverride] = useState<string | null | undefined>(undefined);
  const [isChangingReceiving, setIsChangingReceiving] = useState(false);
  const [queue, setQueue] = useState<QueuedSale[]>([]);
  const [queueOpen, setQueueOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingRemoveUuid, setPendingRemoveUuid] = useState<string | null>(null);

  const syncBusyRef = useRef(false);
  const ackBusyRef = useRef(false);

  const { meta: initialMeta, error: initialMetaError } = useCashMeta();
  const cashMeta = metaOverride ?? initialMeta;
  const cashError =
    errorOverride !== undefined ? errorOverride : metaOverride ? null : initialMetaError;

  const setCashMeta = useCallback(
    (next: CashMeta | null | ((prev: CashMeta | null) => CashMeta | null)) => {
      setMetaOverride((prev) =>
        typeof next === "function" ? next(prev ?? initialMeta) : next,
      );
    },
    [initialMeta],
  );
  const setCashError = useCallback((next: string | null) => {
    setErrorOverride(next);
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => setDeviceId(getReceivingDevice()));
    let isCancelled = false;
    const refresh = () => {
      if (moneyBusyRef.current || syncBusyRef.current || ackBusyRef.current) return;
      fetchCashMeta({ cached: true })
        .then((nextMeta) => {
          if (!isCancelled) {
            setCashMeta(nextMeta);
            setDeviceId(getReceivingDevice());
            setCashError(null);
          }
        })
        .catch(() => {
          if (!isCancelled) setCashError("ตรวจสถานะเงินสดไม่ได้ กรุณาเชื่อมต่อก่อนรับเงิน");
        });
    };
    const storageChanged = (event: StorageEvent) => {
      if (event.key?.startsWith(CASH_PAUSE_KEY)) {
        setCashMeta((prev) => (prev ? { ...prev } : prev));
        refresh();
      }
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("online", refresh);
    window.addEventListener("storage", storageChanged);
    return () => {
      isCancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", storageChanged);
    };
  }, [moneyBusyRef, setCashMeta, setCashError]);

  useEffect(() => {
    const onPendingBusy = (event: Event) => {
      moneyBusyRef.current = Boolean((event as CustomEvent<boolean>).detail);
    };
    const onPendingResolved = (event: Event) => {
      const { action, id } = (event as CustomEvent<CashPendingResolvedDetail>).detail;
      if (action === "sale" && id === clientUuidRef.current) onSaleResolved();
      if (action === "covered_sale") setQueue(readQueue());
      onReloadCatalog();
      onReloadWallets();
    };
    window.addEventListener(CASH_PENDING_BUSY_EVENT, onPendingBusy);
    window.addEventListener(CASH_PENDING_RESOLVED_EVENT, onPendingResolved);
    return () => {
      window.removeEventListener(CASH_PENDING_BUSY_EVENT, onPendingBusy);
      window.removeEventListener(CASH_PENDING_RESOLVED_EVENT, onPendingResolved);
    };
  }, [clientUuidRef, moneyBusyRef, onReloadCatalog, onReloadWallets, onSaleResolved]);

  const syncQueue = useCallback(
    async (shouldRetryRejected = false) => {
      if (syncBusyRef.current || ackBusyRef.current || moneyBusyRef.current) return;
      const stored = readQueue();
      setQueue(stored);
      if (stored.length > 0) setQueueOpen(true);

      const pending = stored.filter((s) => shouldRetryRejected || !s.lastError);
      if (pending.length === 0) return;

      syncBusyRef.current = true;
      setCashMeta((prev) => (prev ? { ...prev, ackVersion: null } : prev));
      setIsSyncing(true);
      let latest = readQueue();

      for (const sale of pending) {
        const { error: rpcError } = await sendReceipt(sale.payload as Json);
        if (!rpcError) {
          latest = removeFromQueue(sale.clientUuid);
          notifyPosQueueChanged();
          continue;
        }
        if (isDefiniteCashError(rpcError)) {
          latest = markFailed(sale.clientUuid, toSafeUserError(rpcError));
          break;
        }
        break;
      }

      setQueue(latest);
      if (latest.length === 0) setQueueOpen(false);
      setIsSyncing(false);
      syncBusyRef.current = false;
      onReloadCatalog();
    },
    [moneyBusyRef, onReloadCatalog, setCashMeta],
  );

  useEffect(() => {
    const onOnline = () => void syncQueue();
    window.addEventListener("online", onOnline);
    Promise.resolve().then(() => void syncQueue());
    return () => window.removeEventListener("online", onOnline);
  }, [syncQueue]);

  async function changeReceiving(shouldPause: boolean) {
    if (ackBusyRef.current || syncBusyRef.current || moneyBusyRef.current) return;
    ackBusyRef.current = true;
    setIsChangingReceiving(true);
    setCashError(null);
    try {
      const nextStatus = await (shouldPause ? pauseReceivingPos() : resumeReceivingPos());
      setCashMeta(statusToMeta(nextStatus));
    } catch (failure) {
      setCashError(toSafeUserError(failure, "ยืนยันสถานะเครื่องรับเงินไม่ได้ กรุณาลองอีกครั้ง"));
      setCashMeta((prev) => (prev ? { ...prev } : prev));
    } finally {
      ackBusyRef.current = false;
      setIsChangingReceiving(false);
    }
  }

  async function confirmRemoveQueuedSale() {
    if (!pendingRemoveUuid) return;
    if (!isCashQueueReadable()) {
      onCheckoutError("อ่านคิวบิลเดิมไม่ได้ ยังลบบิลค้างไม่ได้");
      return;
    }
    let meta: CashMeta;
    try {
      meta = await fetchCashMeta();
    } catch {
      onCheckoutError("ตรวจสถานะเงินสดไม่ได้ ยังลบบิลค้างไม่ได้");
      return;
    }
    if (meta.epoch) {
      onCheckoutError("ต้องให้เจ้าของตรวจสอบบิลค้าง ห้ามลบบิลเพื่อยืนยันคิวรับเงิน");
      setPendingRemoveUuid(null);
      return;
    }
    const nextQueue = removeFromQueue(pendingRemoveUuid);
    notifyPosQueueChanged();
    setPendingRemoveUuid(null);
    setQueue(nextQueue);
    if (nextQueue.length === 0) setQueueOpen(false);
    onReloadCatalog();
  }

  function handleCoveredSale(id: string) {
    const nextQueue = removeFromQueue(id);
    setQueue(nextQueue);
    if (nextQueue.length === 0) setQueueOpen(false);
    clearReceipt(id);
    notifyPosQueueChanged();
    onReloadCatalog();
  }

  return {
    deviceId,
    cashMeta,
    setCashMeta,
    cashError,
    setCashError,
    isChangingReceiving,
    queue,
    queueOpen,
    setQueueOpen,
    isSyncing,
    pendingRemoveUuid,
    setPendingRemoveUuid,
    syncBusyRef,
    ackBusyRef,
    syncQueue,
    changeReceiving,
    confirmRemoveQueuedSale,
    handleCoveredSale,
  };
}
