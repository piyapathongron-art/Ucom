"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { escapedSearchTerm, fetchAllPages, pageRange } from "@/lib/supabase/pagination";
import { toSafeUserError } from "@/lib/errors";
import type { LedgerValues } from "@/app/_components/LedgerAddDialog";
import { todayInBangkok } from "../report/types";
import { cashStatus, cashWrite } from "@/lib/cash/client";
import { useCashMeta } from "@/lib/cash/useCashStatus";

export type LedgerTab = "expense" | "income";
export type LedgerRow = { id: string; name: string; amount: number; day: string; method: string | null };

type RpcLedgerTotals = {
  expenseTotal?: number | string | null;
  incomeTotal?: number | string | null;
  expenseCount?: number | string | null;
  incomeCount?: number | string | null;
};

const bangkokDay = (raw: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? raw
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(raw));
const sum = (rows: { amount: number | string }[] | null) =>
  (rows ?? []).reduce((total, row) => total + (Number(row.amount) || 0), 0);

// Off-bill ledger: shop expenses + shop income. Sales are never part of it (ADR 0024).
export function useLedgerPage() {
  const supabase = createClient();
  const cash = useCashMeta();
  const today = todayInBangkok();
  const [tab, setTab] = useState<LedgerTab>("expense");
  const [filterFrom, setFilterFrom] = useState(today.slice(0, 7) + "-01");
  const [filterTo, setFilterTo] = useState(today);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [incomeTotal, setIncomeTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const pageRequestRef = useRef(0);
  const totalsRequestRef = useRef(0);

  // Totals aggregation runs only when date range / search / mutations change — never on pagination.
  useEffect(() => {
    const requestId = ++totalsRequestRef.current;
    const rawSearch = deferredSearch.trim();
    const term = escapedSearchTerm(deferredSearch);

    const loadTotals = async () => {
      const rpcRes = await supabase.rpc("rpc_ledger_totals", {
        p_from: filterFrom,
        p_to: filterTo,
        p_search: rawSearch || null,
      });
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === "object" && !Array.isArray(rpcRes.data)) {
        const totals = rpcRes.data as RpcLedgerTotals;
        return {
          expenseTotal: Number(totals.expenseTotal ?? 0) || 0,
          incomeTotal: Number(totals.incomeTotal ?? 0) || 0,
        };
      }
      if (rpcRes.error && rpcRes.error.code !== "PGRST202") {
        throw rpcRes.error;
      }
      // Graceful fallback before DB migration (PGRST202): paginated full fetch with stable ordering.
      const [allExpenses, allIncome] = await Promise.all([
        fetchAllPages((a, b) => {
          let q = supabase.from("expenses").select("amount").gte("spent_at", filterFrom).lte("spent_at", filterTo).order("id").range(a, b);
          if (term) q = q.ilike("name", `%${term}%`);
          return q;
        }),
        fetchAllPages((a, b) => {
          let q = supabase.from("shop_income").select("amount").gte("received_at", filterFrom).lte("received_at", filterTo).order("id").range(a, b);
          if (term) q = q.ilike("name", `%${term}%`);
          return q;
        }),
      ]);
      return {
        expenseTotal: sum(allExpenses as { amount: number | string }[]),
        incomeTotal: sum(allIncome as { amount: number | string }[]),
      };
    };

    loadTotals()
      .then((totals) => {
        if (requestId !== totalsRequestRef.current) return;
        setExpenseTotal(totals.expenseTotal);
        setIncomeTotal(totals.incomeTotal);
      })
      .catch(() => {
        if (requestId !== totalsRequestRef.current) return;
        setExpenseTotal(0);
        setIncomeTotal(0);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterFrom, filterTo, deferredSearch, reloadKey]);

  // Paginated table rows query only the active tab.
  useEffect(() => {
    const requestId = ++pageRequestRef.current;
    const term = escapedSearchTerm(deferredSearch);
    const { from, to } = pageRange(page, pageSize);

    let expenseQuery = supabase
      .from("expenses")
      .select("id, name, amount, spent_at, paid_from", { count: "exact" })
      .gte("spent_at", filterFrom)
      .lte("spent_at", filterTo);
    if (term) expenseQuery = expenseQuery.ilike("name", `%${term}%`);

    let incomeQuery = supabase
      .from("shop_income")
      .select("id, name, amount, received_at, received_to", { count: "exact" })
      .gte("received_at", filterFrom)
      .lte("received_at", filterTo);
    if (term) incomeQuery = incomeQuery.ilike("name", `%${term}%`);

    const pageQuery = tab === "expense"
      ? expenseQuery.order("spent_at", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to)
      : incomeQuery.order("received_at", { ascending: false }).order("id", { ascending: false }).range(from, to);

    Promise.resolve(pageQuery)
      .then((pageResult) => {
        if (requestId !== pageRequestRef.current) return;
        if (pageResult.error) throw pageResult.error;
        const data = (pageResult.data ?? []) as Record<string, string | number | null>[];
        const count = pageResult.count ?? data.length;
        if (data.length === 0 && count > 0 && page > 1) {
          setPage((current) => Math.max(1, current - 1));
          return;
        }
        setRows(data.map((r) => tab === "expense"
          ? { id: String(r.id), name: String(r.name), amount: Number(r.amount), day: String(r.spent_at), method: r.paid_from as string | null }
          : { id: String(r.id), name: String(r.name), amount: Number(r.amount), day: bangkokDay(String(r.received_at)), method: r.received_to as string | null }));
        setTotalCount(count);
        setError(null);
      })
      .catch((err) => {
        if (requestId !== pageRequestRef.current) return;
        setRows([]);
        setTotalCount(0);
        setError(toSafeUserError(err, "โหลดรายการไม่สำเร็จ"));
      })
      .finally(() => { if (requestId === pageRequestRef.current) setIsLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, pageSize, filterFrom, filterTo, deferredSearch, reloadKey]);

  const reload = () => { setIsLoading(true); setReloadKey((v) => v + 1); };

  // Runs a write: toasts a Thai message and resolves false on failure; reloads on success.
  async function write(call: PromiseLike<{ error: unknown }>, successMessage: string) {
    try {
      const { error: err } = await call;
      if (err) {
        toast.error(toSafeUserError(err), { duration: Infinity });
        return false;
      }
    } catch (err) {
      toast.error(toSafeUserError(err), { duration: Infinity });
      return false;
    }
    toast.success(successMessage);
    reload();
    return true;
  }

  async function addEntry(values: LedgerValues) {
    return write(cashWrite(`ledger:${tab}`, tab, { name: values.name, amount: values.amountText, fund: values.fund, ...(tab === "expense" ? { date: values.date } : {}) }, async () => {
      if (tab === "expense") {
        const { data: { user } } = await supabase.auth.getUser();
        return supabase.from("expenses").insert({ name: values.name, amount: values.amount, spent_at: values.date, paid_from: values.method, created_by: user?.id });
      }
      return supabase.rpc("rpc_add_shop_income", { p_name: values.name, p_amount: values.amount, p_received_to: values.method });
    }, values.operationId), tab === "expense" ? "บันทึกรายจ่ายแล้ว" : "บันทึกรายรับแล้ว");
  }

  async function deleteEntry(id: string) {
    try {
      if ((await cashStatus()).epoch) { toast.error("ระบบเงินสดเปิดแล้ว ให้เจ้าของแก้ไขพร้อมเหตุผลในหน้าจัดการเงินสด"); return; }
    } catch { toast.error("ตรวจสถานะเงินสดไม่สำเร็จ ยังลบรายการไม่ได้"); return; }
    const ok = await write(
      tab === "expense" ? supabase.from("expenses").delete().eq("id", id) : supabase.rpc("rpc_delete_shop_income", { p_id: id }),
      "ลบรายการแล้ว",
    );
    if (ok) setDeleteConfirmId(null);
  }

  return {
    tab, setTab: (next: LedgerTab) => { setTab(next); setPage(1); setDeleteConfirmId(null); setIsLoading(true); },
    filterFrom, setFilterFrom, filterTo, setFilterTo, search, setSearch,
    page, setPage, pageSize, setPageSize,
    rows, totalCount, expenseTotal, incomeTotal, isLoading, error, reload,
    deleteConfirmId, setDeleteConfirmId, addEntry, deleteEntry, today, cash,
  };
}
