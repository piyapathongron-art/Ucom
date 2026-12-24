"use client";

import { useCallback, useEffect, useState } from "react";
import { toSafeUserError } from "@/lib/errors";
import { cashMeta, cashStatus } from "./client";
import type { CashMeta, CashStatus } from "./types";

let pendingStatus: Promise<CashStatus> | null = null;
let pendingMeta: Promise<CashMeta> | null = null;
const LOAD_ERROR = "ตรวจสถานะเงินสดไม่สำเร็จ กรุณาเชื่อมต่อและโหลดหน้าใหม่";

export function useCashStatus() {
  const [status, setStatus] = useState<CashStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    pendingStatus ??= cashStatus().finally(() => { pendingStatus = null; });
    pendingStatus.then((value) => { if (isCurrent) { setStatus(value); setError(null); } })
      .catch((err) => { if (isCurrent) setError(toSafeUserError(err, LOAD_ERROR)); });
    return () => { isCurrent = false; };
  }, []);
  return { status, error, isReady: status !== null, isActive: Boolean(status?.epoch) };
}

export function useCashMeta() {
  const [meta, setMeta] = useState<CashMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const value = await cashMeta();
      setMeta(value);
      setError(null);
    } catch (err) {
      setError(toSafeUserError(err, LOAD_ERROR));
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    pendingMeta ??= cashMeta().finally(() => { pendingMeta = null; });
    pendingMeta.then((value) => { if (isCurrent) { setMeta(value); setError(null); } })
      .catch((err) => { if (isCurrent) setError(toSafeUserError(err, LOAD_ERROR)); });
    return () => { isCurrent = false; };
  }, []);

  return {
    meta,
    error,
    isReady: meta !== null,
    isActive: Boolean(meta?.enabled && meta.epoch),
    refresh,
  };
}
