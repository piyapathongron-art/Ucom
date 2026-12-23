"use client";

import { useCallback, useEffect, useState } from "react";
import { cashMeta, cashStatus } from "./client";
import type { CashMeta, CashStatus } from "./types";

let pendingStatus: Promise<CashStatus> | null = null;
let pendingMeta: Promise<CashMeta> | null = null;

export function useCashStatus() {
  const [status, setStatus] = useState<CashStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    pendingStatus ??= cashStatus().finally(() => { pendingStatus = null; });
    pendingStatus.then((value) => { if (isCurrent) { setStatus(value); setError(null); } })
      .catch(() => { if (isCurrent) setError("ตรวจสถานะเงินสดไม่สำเร็จ กรุณาเชื่อมต่อและโหลดหน้าใหม่"); });
    return () => { isCurrent = false; };
  }, []);
  return { status, error, isReady: status !== null, isActive: Boolean(status?.epoch) };
}

export function useCashMeta() {
  const [meta, setMeta] = useState<CashMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((bypassDedupe = false) => {
    const request = bypassDedupe
      ? cashMeta()
      : (pendingMeta ??= cashMeta().finally(() => { pendingMeta = null; }));
    return request;
  }, []);

  useEffect(() => {
    let isCurrent = true;
    load(false)
      .then((value) => { if (isCurrent) { setMeta(value); setError(null); } })
      .catch(() => { if (isCurrent) setError("ตรวจสถานะเงินสดไม่สำเร็จ กรุณาเชื่อมต่อและโหลดหน้าใหม่"); });
    return () => { isCurrent = false; };
  }, [load]);

  const refresh = useCallback(async () => {
    try {
      const value = await load(true);
      setMeta(value);
      setError(null);
      return value;
    } catch {
      setError("ตรวจสถานะเงินสดไม่สำเร็จ กรุณาเชื่อมต่อและโหลดหน้าใหม่");
      return null;
    }
  }, [load]);

  return { meta, error, isReady: meta !== null, isActive: Boolean(meta?.enabled), refresh };
}
