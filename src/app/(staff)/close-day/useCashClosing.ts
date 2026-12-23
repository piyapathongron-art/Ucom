import { useEffect, useState } from "react";
import { toast } from "sonner";
import { cashExecute, cashStatus, isDefiniteCashError } from "@/lib/cash/client";
import { moneyCents, parseMoney } from "@/lib/cash/money";
import type { CashStatus, CashSnapshot } from "@/lib/cash/types";
import { createClient } from "@/lib/supabase/client";
import { UserFacingError, toSafeUserError } from "@/lib/errors";
import { sendCashClosing } from "./actions";
import { refreshCashOperations, withCashOperationLock } from "@/lib/cash/operations";

export type CloseRequest = {
  id: string;
  epoch: string;
  submitted?: boolean;
  payload: { version: number; drawerCount: string; pendingCount: string; note: string };
};

export function useCashClosing({
  date,
  queuedCount,
}: {
  date: string;
  queuedCount: number;
}) {
  const [status, setStatus] = useState<CashStatus | null>(null);
  const [drawerCount, setDrawerCount] = useState("");
  const [pendingCount, setPendingCount] = useState("");
  const [countVersion, setCountVersion] = useState<number | null>(null);
  const [snapshots, setSnapshots] = useState<CashSnapshot[]>([]);
  const [note, setNote] = useState("");
  const [request, setRequest] = useState<CloseRequest | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = "ucom-cash-close-v1:" + date;

  useEffect(() => {
    let isCancelled = false;
    Promise.resolve()
      .then(async () => {
        const saved = localStorage.getItem(key);
        const pending = saved ? (JSON.parse(saved) as CloseRequest) : null;
        const next = await cashStatus();
        const history = await createClient().rpc("rpc_cash_closing", { p_date: date });
        if (history.error || !Array.isArray(history.data)) {
          throw new UserFacingError("โหลดประวัติการปิดร้านไม่สำเร็จ");
        }
        if (isCancelled) return;
        setStatus(next);
        setSnapshots(history.data as CashSnapshot[]);
        setError(null);
        if (pending) {
          setRequest(pending);
          setDrawerCount(pending.payload.drawerCount);
          setPendingCount(pending.payload.pendingCount);
          setNote(pending.payload.note);
          setCountVersion(pending.payload.version);
        }
      })
      .catch(() => {
        if (!isCancelled) setError("ตรวจยอดล่าสุดไม่ได้ กรุณาเชื่อมต่อและลองใหม่");
      });
    return () => { isCancelled = true; };
  }, [key, date]);

  useEffect(() => {
    const recheck = () => {
      if (document.visibilityState === "visible") {
        cashStatus().then((next) => setStatus(next), () => undefined);
      }
    };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, []);

  async function refresh() {
    try {
      setStatus(await cashStatus());
      const history = await createClient().rpc("rpc_cash_closing", { p_date: date });
      if (history.error || !Array.isArray(history.data)) throw new Error("history unavailable");
      setSnapshots(history.data as CashSnapshot[]);
      setError(null);
    } catch {
      setError("ตรวจยอดล่าสุดไม่ได้ กรุณาเชื่อมต่อและลองใหม่");
    }
  }

  async function review() {
    setIsBusy(true);
    setError(null);
    try {
      await withCashOperationLock(request?.id ?? null, async () => {
        if (refreshCashOperations().length) {
          throw new UserFacingError("มีรายการเงินสดเดิมรอยืนยันผล กรุณาตรวจรายการเดิมก่อนปิดร้าน");
        }
        if (request) {
          setIsConfirmOpen(true);
          return;
        }
        const next = await cashStatus();
        setStatus(next);
        if (!next.epoch) throw new UserFacingError("ระบบเงินสดยังไม่เปิดใช้งาน กรุณาโหลดหน้าใหม่");
        if (countVersion !== next.version) {
          setDrawerCount("");
          setPendingCount("");
          setCountVersion(null);
          throw new UserFacingError("ยอดระบบเปลี่ยนแล้ว กรุณานับเงินทั้งสองกองใหม่จากยอดล่าสุด");
        }
        if (!next.isReceivingPaused || next.ackVersion !== next.version || queuedCount > 0) {
          throw new UserFacingError(
            "ให้เครื่อง POS หลักส่งบิลค้างทั้งหมด แล้วกดหยุดรับเงินและยืนยันยอดล่าสุดก่อนปิดร้าน",
          );
        }
        const pending: CloseRequest = {
          id: crypto.randomUUID(),
          epoch: next.epoch,
          payload: {
            version: next.version,
            drawerCount: parseMoney(drawerCount),
            pendingCount: parseMoney(pendingCount),
            note: note.trim(),
          },
        };
        localStorage.setItem(key, JSON.stringify(pending));
        setRequest(pending);
        setIsConfirmOpen(true);
      });
    } catch (failure) {
      setError(toSafeUserError(failure, "ตรวจยอดไม่สำเร็จ"));
    } finally {
      setIsBusy(false);
    }
  }

  async function confirm() {
    if (!request) return;
    setIsBusy(true);
    setError(null);
    try {
      await withCashOperationLock(request.id, async () => {
        if (refreshCashOperations().length) {
          throw new UserFacingError("มีรายการเงินสดเดิมรอยืนยันผล กรุณาตรวจรายการเดิมก่อนปิดร้าน");
        }
        const payload = request.submitted ? request.payload : { ...request.payload, note: note.trim() };
        const submitted = { ...request, payload, submitted: true };
        localStorage.setItem(key, JSON.stringify(submitted));
        setRequest(submitted);
        const result = await cashExecute(request.id, request.epoch, "close", payload);
        if (result.error) {
          if (isDefiniteCashError(result.error)) {
            localStorage.removeItem(key);
            setRequest(null);
            if (result.error.code === "40001") {
              setDrawerCount("");
              setPendingCount("");
              setCountVersion(null);
            }
            await refresh();
          }
          setError(toSafeUserError(result.error));
          return;
        }
        localStorage.removeItem(key);
        setRequest(null);
        setIsConfirmOpen(false);
        setDrawerCount("");
        setPendingCount("");
        setCountVersion(null);
        setNote("");
        toast.success("บันทึกยอดนับสองกองแล้ว");
        await refresh();
        const sent = result.data?.snapshot
          ? await sendCashClosing(result.data.snapshot.id, request.id, result.data.snapshot.date ?? date)
          : false;
        if (!sent) {
          toast.error("ปิดร้านแล้ว แต่ส่ง LINE ไม่สำเร็จ กดส่งสรุปอีกครั้งได้", { duration: Infinity });
        }
      });
    } catch (failure) {
      setError(toSafeUserError(failure, "ยังตรวจผลรายการเดิมไม่ได้"));
    } finally {
      setIsBusy(false);
    }
  }

  function cancelReview() {
    setIsConfirmOpen(false);
    if (!request?.submitted) {
      localStorage.removeItem(key);
      setRequest(null);
    }
  }

  async function resendLatest(snapshotId: string) {
    setIsBusy(true);
    try {
      const sent = await sendCashClosing(snapshotId, undefined, date);
      if (sent) toast.success("ส่งสรุปเข้า LINE แล้ว");
      else toast.error("ส่ง LINE ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setIsBusy(false);
    }
  }

  const latest = snapshots[0];
  const isOwner = Boolean(status?.isOwner);
  const isReady = Boolean(status?.isReceivingPaused && status.ackVersion === status.version) && queuedCount === 0;
  const diff =
    request && status && status.version === request.payload.version
      ? {
          drawer: moneyCents(request.payload.drawerCount) - moneyCents(status.drawer),
          pending: moneyCents(request.payload.pendingCount) - moneyCents(status.available),
        }
      : null;
  const hasDiff = Boolean(diff && (diff.drawer !== BigInt(0) || diff.pending !== BigInt(0)));
  const canReview = isReady && Boolean(status) && drawerCount !== "" && pendingCount !== "";

  return {
    status,
    drawerCount,
    setDrawerCount,
    pendingCount,
    setPendingCount,
    countVersion,
    setCountVersion,
    note,
    setNote,
    request,
    isConfirmOpen,
    isBusy,
    error,
    latest,
    isOwner,
    isReady,
    diff,
    hasDiff,
    canReview,
    refresh,
    review,
    confirm,
    cancelReview,
    resendLatest,
  };
}
