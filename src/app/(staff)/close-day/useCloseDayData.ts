import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { toSafeUserError } from "@/lib/errors";
import { useSession } from "@/lib/auth/SessionProvider";
import type { LedgerValues } from "@/app/_components/LedgerAddDialog";
import { createClient } from "@/lib/supabase/client";
import { todayInBangkok } from "../../(owner)/report/types";
import { readQueue } from "../pos/queue";
import { closeDay, sendCloseDayDigest } from "./actions";
import { cashMeta, cashWrite } from "@/lib/cash/client";
import { useCashStatus } from "@/lib/cash/useCashStatus";
import { fetchCloseDaySummary, type CloseDaySummaryData } from "./closeDaySummary";
import { useCloseDayTables } from "./useCloseDayTables";

const EMPTY_SUMMARY: CloseDaySummaryData = {
  cashTotal: 0,
  transferTotal: 0,
  cashExpenseTotal: 0,
  cashIncomeTotal: 0,
  cashConsignmentPayoutTotal: 0,
  cashPartTotal: 0,
  toSend: 0,
  sfCount: 0,
  parts: [],
  closing: null,
};

export function useCloseDayData() {
  const supabase = createClient();
  const { role } = useSession();
  const isOwner = role === "owner";
  const cash = useCashStatus();

  const [date, setDate] = useState(() => todayInBangkok());
  const [summary, setSummary] = useState<CloseDaySummaryData>(EMPTY_SUMMARY);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryVersion, setSummaryVersion] = useState(0);
  const [expenseVersion, setExpenseVersion] = useState(0);
  const [incomeVersion, setIncomeVersion] = useState(0);

  const [queuedCount, setQueuedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [incomeDeleteConfirmId, setIncomeDeleteConfirmId] = useState<string | null>(null);
  const [countedCash, setCountedCash] = useState("");
  const [closeNote, setCloseNote] = useState("");
  const [isSending, setIsSending] = useState(false);

  const tables = useCloseDayTables({
    supabase,
    date,
    summaryVersion,
    expenseVersion,
    incomeVersion,
    onError: setError,
  });

  useEffect(() => {
    const requestedDate = new URLSearchParams(window.location.search).get("date");
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      Promise.resolve().then(() => setDate(requestedDate));
    }
  }, []);

  const applyDate = (nextDate: string) => {
    setError(null);
    setDeleteConfirmId(null);
    setIncomeDeleteConfirmId(null);
    tables.resetPages();
    setDate(nextDate);
  };

  useEffect(() => {
    let stale = false;
    Promise.resolve()
      .then(() => {
        if (!stale) setSummaryLoading(true);
        return fetchCloseDaySummary(supabase, date);
      })
      .then((next) => {
        if (stale) return;
        setSummary(next);
        setError(null);
        setQueuedCount(date === todayInBangkok() ? readQueue().length : 0);
      })
      .catch((err) => {
        if (!stale) setError(toSafeUserError(err));
      })
      .finally(() => {
        if (!stale) setSummaryLoading(false);
      });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, summaryVersion]);

  const refetchAll = useCallback(() => {
    setSummaryVersion((v) => v + 1);
    setExpenseVersion((v) => v + 1);
    setIncomeVersion((v) => v + 1);
  }, []);

  async function write(call: PromiseLike<{ error: unknown }>, successMessage: string, after: () => void) {
    try {
      const { error: rpcErr } = await call;
      if (rpcErr) throw rpcErr;
    } catch (err) {
      toast.error(toSafeUserError(err), { duration: Infinity });
      return false;
    }
    toast.success(successMessage);
    after();
    return true;
  }

  const handleAddExpense = (v: LedgerValues) =>
    write(
      cashWrite("close-day:expense", "expense", { name: v.name, amount: v.amountText, fund: v.fund }, () =>
        supabase.rpc("rpc_add_shop_expense", { p_name: v.name, p_amount: v.amount, p_paid_from: v.method }),
      v.operationId),
      "บันทึกรายจ่ายแล้ว",
      () => { setExpenseVersion((c) => c + 1); setSummaryVersion((c) => c + 1); },
    );

  const handleAddIncome = (v: LedgerValues) =>
    write(
      cashWrite("close-day:income", "income", { name: v.name, amount: v.amountText, fund: v.fund }, () =>
        supabase.rpc("rpc_add_shop_income", { p_name: v.name, p_amount: v.amount, p_received_to: v.method }),
      v.operationId),
      "บันทึกรายรับแล้ว",
      () => { setIncomeVersion((c) => c + 1); setSummaryVersion((c) => c + 1); },
    );

  const handleDeleteExpense = async (id: string) => {
    try {
      if ((await cashMeta()).epoch) {
        toast.error("ให้เจ้าของแก้ไขพร้อมเหตุผลในหน้าจัดการเงินสด");
        return;
      }
    } catch {
      toast.error("ตรวจสถานะเงินสดไม่สำเร็จ ยังลบรายการไม่ได้");
      return;
    }
    if (
      await write(supabase.rpc("rpc_delete_shop_expense", { p_id: id }), "ลบรายจ่ายแล้ว", () => {
        setExpenseVersion((c) => c + 1);
        setSummaryVersion((c) => c + 1);
      })
    ) setDeleteConfirmId(null);
  };

  const handleDeleteIncome = async (id: string) => {
    try {
      if ((await cashMeta()).epoch) {
        toast.error("ให้เจ้าของแก้ไขพร้อมเหตุผลในหน้าจัดการเงินสด");
        return;
      }
    } catch {
      toast.error("ตรวจสถานะเงินสดไม่สำเร็จ ยังลบรายการไม่ได้");
      return;
    }
    if (
      await write(supabase.rpc("rpc_delete_shop_income", { p_id: id }), "ลบรายรับแล้ว", () => {
        setIncomeVersion((c) => c + 1);
        setSummaryVersion((c) => c + 1);
      })
    ) setIncomeDeleteConfirmId(null);
  };

  const handleCloseDay = async () => {
    const cashNum = parseFloat(countedCash);
    if (Number.isNaN(cashNum) || cashNum < 0) return false;
    try {
      const result = await closeDay(cashNum, closeNote);
      if (!result.closed) {
        toast.error("ปิดร้านไม่สำเร็จ กรุณาลองใหม่", { duration: Infinity });
        return false;
      }
      setSummaryVersion((c) => c + 1);
      if (result.lineSent) toast.success("ปิดร้านและส่งสรุปเข้า LINE แล้ว");
      else toast.warning("ปิดร้านแล้ว แต่ส่งสรุปเข้า LINE ไม่สำเร็จ กรุณากดส่งซ้ำ");
      return true;
    } catch {
      toast.error("ตรวจสอบสถานะการปิดร้านไม่สำเร็จ กรุณาโหลดหน้านี้ใหม่", { duration: Infinity });
      return false;
    }
  };

  const handleResend = async () => {
    if (isSending || !summary.closing) return;
    setIsSending(true);
    try {
      if (await sendCloseDayDigest(date)) toast.success("ส่งสรุปเข้า LINE แล้ว");
      else toast.error("ส่งสรุปเข้า LINE ไม่สำเร็จ กรุณาลองใหม่", { duration: Infinity });
    } catch {
      toast.error("ส่งสรุปเข้า LINE ไม่สำเร็จ กรุณาลองใหม่", { duration: Infinity });
    } finally {
      setIsSending(false);
    }
  };

  const fmt = (n: number) =>
    n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return {
    date, applyDate, isOwner, cash,
    ...tables,
    parts: summary.parts,
    sfCount: summary.sfCount,
    closing: summary.closing,
    queuedCount,
    isLoading: summaryLoading,
    error,
    deleteConfirmId, setDeleteConfirmId, incomeDeleteConfirmId, setIncomeDeleteConfirmId,
    countedCash, setCountedCash, closeNote, setCloseNote,
    handleAddExpense, handleDeleteExpense, handleAddIncome, handleDeleteIncome, handleCloseDay, handleResend, isSending,
    fmt,
    cashTotal: summary.cashTotal,
    transferTotal: summary.transferTotal,
    cashExpenseTotal: summary.cashExpenseTotal,
    cashIncomeTotal: summary.cashIncomeTotal,
    cashConsignmentPayoutTotal: summary.cashConsignmentPayoutTotal,
    cashPartTotal: summary.cashPartTotal,
    toSend: summary.toSend,
    isToday: date === todayInBangkok(),
    refetch: refetchAll,
  };
}
