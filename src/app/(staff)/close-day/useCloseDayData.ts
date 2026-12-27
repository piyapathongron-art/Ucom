import { useEffect, useState } from "react";
import { toast } from "sonner";
import { toSafeUserError } from "@/lib/errors";
import type { LedgerValues } from "@/app/_components/LedgerAddDialog";
import { createClient } from "@/lib/supabase/client";
import { todayInBangkok } from "../../(owner)/report/types";
import { readQueue } from "../pos/queue";
import type { Tables } from "@/lib/types/database";
import { closeDay, sendCloseDayDigest } from "./actions";
import { cashToSend } from "./cashToSend";
import { EMPTY_SUMMARY, fetchCloseDaySummary, type CloseDaySummaryTotals } from "./closeDaySummary";
import { useCloseDayTables } from "./useCloseDayTables";
import { cashStatus, cashWrite } from "@/lib/cash/client";
import { useCashStatus } from "@/lib/cash/useCashStatus";

type PartRow = Tables<"v_close_day_parts">;
type ClosingRow = Tables<"day_closings">;

export function useCloseDayData() {
  const supabase = createClient();
  const cash = useCashStatus();

  const [date, setDate] = useState(() => todayInBangkok());
  const [isOwner, setIsOwner] = useState(false);
  const [roleResolved, setRoleResolved] = useState(false);

  const [summary, setSummary] = useState<CloseDaySummaryTotals>(EMPTY_SUMMARY);
  const [parts, setParts] = useState<PartRow[]>([]);
  const [closing, setClosing] = useState<ClosingRow | null>(null);
  const [summaryReloadKey, setSummaryReloadKey] = useState(0);

  const [queuedCount, setQueuedCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [incomeDeleteConfirmId, setIncomeDeleteConfirmId] = useState<string | null>(null);

  const [countedCash, setCountedCash] = useState("");
  const [closeNote, setCloseNote] = useState("");
  const [isClosingSuccess, setIsClosingSuccess] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const tables = useCloseDayTables(date, setError);

  useEffect(() => {
    const requestedDate = new URLSearchParams(window.location.search).get("date");
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      Promise.resolve().then(() => setDate(requestedDate));
    }
  }, []);

  const applyDate = (nextDate: string) => {
    setIsLoading(true);
    setError(null);
    setIsClosingSuccess(false);
    setDeleteConfirmId(null);
    setIncomeDeleteConfirmId(null);
    tables.resetPages();
    setDate(nextDate);
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        supabase.from("profiles").select("role").eq("id", user.id).single().then(({ data }) => {
          setIsOwner(data?.role === "owner");
          setRoleResolved(true);
        });
      } else {
        setRoleResolved(true);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Day-level summary, parts list, and closing status (independent of table pagination).
  useEffect(() => {
    let stale = false;
    Promise.all([
      fetchCloseDaySummary(supabase, date),
      supabase.from("v_close_day_parts").select("*").eq("day", date).order("amount", { ascending: false }),
      supabase.from("day_closings").select("*").eq("closing_date", date).maybeSingle(),
    ])
      .then(([nextSummary, rParts, rClosing]) => {
        if (stale) return;
        const firstError = [rParts, rClosing].find((r) => r.error)?.error;
        if (firstError) throw firstError;
        setSummary(nextSummary);
        setParts(rParts.data ?? []);
        setClosing(rClosing.data ?? null);
        setQueuedCount(date === todayInBangkok() ? readQueue().length : 0);
        setError(null);
      })
      .catch((err) => {
        if (stale) return;
        setError(toSafeUserError(err, "โหลดสรุปรายวันไม่สำเร็จ"));
      })
      .finally(() => {
        if (!stale) setIsLoading(false);
      });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, summaryReloadKey]);

  const refetchAll = () => {
    setSummaryReloadKey((k) => k + 1);
    tables.reloadAllTables();
  };

  async function write(call: PromiseLike<{ error: unknown }>, successMessage: string, onDone: () => void) {
    try {
      const { error: rpcErr } = await call;
      if (rpcErr) throw rpcErr;
    } catch (err) {
      toast.error(toSafeUserError(err), { duration: Infinity });
      return false;
    }
    toast.success(successMessage);
    onDone();
    return true;
  }

  const handleAddExpense = (v: LedgerValues) =>
    write(
      cashWrite("close-day:expense", "expense", { name: v.name, amount: v.amountText, fund: v.fund }, () => supabase.rpc("rpc_add_shop_expense", { p_name: v.name, p_amount: v.amount, p_paid_from: v.method }), v.operationId),
      "บันทึกรายจ่ายแล้ว",
      () => { tables.reloadExpenses(); setSummaryReloadKey((k) => k + 1); },
    );

  const handleAddIncome = (v: LedgerValues) =>
    write(
      cashWrite("close-day:income", "income", { name: v.name, amount: v.amountText, fund: v.fund }, () => supabase.rpc("rpc_add_shop_income", { p_name: v.name, p_amount: v.amount, p_received_to: v.method }), v.operationId),
      "บันทึกรายรับแล้ว",
      () => { tables.reloadIncome(); setSummaryReloadKey((k) => k + 1); },
    );

  const handleDeleteExpense = async (id: string) => {
    try { if ((await cashStatus()).epoch) { toast.error("ให้เจ้าของแก้ไขพร้อมเหตุผลในหน้าจัดการเงินสด"); return; } }
    catch { toast.error("ตรวจสถานะเงินสดไม่สำเร็จ ยังลบรายการไม่ได้"); return; }
    if (await write(supabase.rpc("rpc_delete_shop_expense", { p_id: id }), "ลบรายจ่ายแล้ว", () => { tables.reloadExpenses(); setSummaryReloadKey((k) => k + 1); })) {
      setDeleteConfirmId(null);
    }
  };

  const handleDeleteIncome = async (id: string) => {
    try { if ((await cashStatus()).epoch) { toast.error("ให้เจ้าของแก้ไขพร้อมเหตุผลในหน้าจัดการเงินสด"); return; } }
    catch { toast.error("ตรวจสถานะเงินสดไม่สำเร็จ ยังลบรายการไม่ได้"); return; }
    if (await write(supabase.rpc("rpc_delete_shop_income", { p_id: id }), "ลบรายรับแล้ว", () => { tables.reloadIncome(); setSummaryReloadKey((k) => k + 1); })) {
      setIncomeDeleteConfirmId(null);
    }
  };

  const handleCloseDay = async () => {
    const cashNum = parseFloat(countedCash);
    if (isNaN(cashNum) || cashNum < 0) return false;
    try {
      const result = await closeDay(cashNum, closeNote);
      if (!result.closed) {
        toast.error("ปิดร้านไม่สำเร็จ กรุณาลองใหม่", { duration: Infinity });
        return false;
      }
      setIsClosingSuccess(true);
      refetchAll();
      if (result.lineSent) toast.success("ปิดร้านและส่งสรุปเข้า LINE แล้ว");
      else toast.warning("ปิดร้านแล้ว แต่ส่งสรุปเข้า LINE ไม่สำเร็จ กรุณากดส่งซ้ำ");
      return true;
    } catch {
      toast.error("ตรวจสอบสถานะการปิดร้านไม่สำเร็จ กรุณาโหลดหน้านี้ใหม่", { duration: Infinity });
      return false;
    }
  };

  const handleResend = async () => {
    if (isSending || !closing) return;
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

  const fmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const toSend = cashToSend({
    cashBills: summary.cashTotal,
    cashIncome: summary.cashIncomeTotal,
    cashExpenses: summary.cashExpenseTotal,
    cashConsignmentPayouts: summary.cashConsignmentPayoutTotal,
    cashParts: summary.cashPartTotal,
    cashSupplierPayments: summary.cashSupplierTotal,
  });

  const isToday = date === todayInBangkok();

  return {
    date, applyDate, isOwner, roleResolved, cash,
    ...tables,
    parts, sfCount: summary.sfCount, closing,
    queuedCount, isLoading, error, setIsLoading,
    deleteConfirmId, setDeleteConfirmId, incomeDeleteConfirmId, setIncomeDeleteConfirmId,
    countedCash, setCountedCash, closeNote, setCloseNote, isClosingSuccess,
    handleAddExpense, handleDeleteExpense, handleAddIncome, handleDeleteIncome, handleCloseDay, handleResend, isSending,
    fmt,
    cashTotal: summary.cashTotal,
    transferTotal: summary.transferTotal,
    cashExpenseTotal: summary.cashExpenseTotal,
    cashIncomeTotal: summary.cashIncomeTotal,
    cashConsignmentPayoutTotal: summary.cashConsignmentPayoutTotal,
    cashPartTotal: summary.cashPartTotal,
    cashSupplierTotal: summary.cashSupplierTotal,
    toSend, isToday,
    refetch: refetchAll,
  };
}
