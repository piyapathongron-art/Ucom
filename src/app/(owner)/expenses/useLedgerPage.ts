"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { LedgerValues } from "@/app/_components/LedgerAddDialog";
import { useSession } from "@/lib/auth/SessionProvider";
import { cashStatus, cashWrite } from "@/lib/cash/client";
import { useCashStatus } from "@/lib/cash/useCashStatus";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { escapedSearchTerm, fetchAllPages, pageRange } from "@/lib/supabase/pagination";
import { todayInBangkok } from "../report/types";
import { OWNER_CASH_RESOLVED_EVENT } from "./OwnerCashBanner";

export type LedgerTab = "expense" | "income";
export type LedgerRow = { id: string; name: string; amount: number; day: string; method: string | null };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const normalizeDay = (value: string) =>
  ISO_DATE_RE.test(value)
    ? value
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(value));

const sumAmounts = (rows: { amount: number | string }[]) =>
  rows.reduce((total, row) => total + (Number(row.amount) || 0), 0);

function isMissingTotalsRpc(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || /could not find the function|rpc_ledger_totals/i.test(error.message ?? "");
}

function parseLedgerTotals(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    expenseTotal: Number(r.expenseTotal) || 0,
    incomeTotal: Number(r.incomeTotal) || 0,
    expenseCount: Number(r.expenseCount) || 0,
    incomeCount: Number(r.incomeCount) || 0,
  };
}

// Off-bill ledger: shop expenses + shop income. Sales are never part of it (ADR 0024).
export function useLedgerPage() {
  const supabase = createClient();
  const session = useSession();
  const cash = useCashStatus();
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
  const [totals, setTotals] = useState({ expenseTotal: 0, incomeTotal: 0, expenseCount: 0, incomeCount: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const pageRequestRef = useRef(0);
  const totalsRequestRef = useRef(0);

  useEffect(() => {
    const onResolved = () => { setIsLoading(true); setReloadKey((v) => v + 1); };
    window.addEventListener(OWNER_CASH_RESOLVED_EVENT, onResolved);
    return () => window.removeEventListener(OWNER_CASH_RESOLVED_EVENT, onResolved);
  }, []);

  // Paginated rows effect — fetches only the active tab's current page.
  useEffect(() => {
    const requestId = ++pageRequestRef.current;
    const term = escapedSearchTerm(deferredSearch);
    const { from, to } = pageRange(page, pageSize);

    const query = () => {
      if (tab === "expense") {
        let q = supabase
          .from("expenses")
          .select("id, name, amount, spent_at, paid_from", { count: "exact" })
          .gte("spent_at", filterFrom)
          .lte("spent_at", filterTo);
        if (term) q = q.ilike("name", `%${term}%`);
        return q.order("spent_at", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to);
      }
      // shop_income.received_at is a `date` column — filter with YYYY-MM-DD strings.
      let q = supabase
        .from("shop_income")
        .select("id, name, amount, received_at, received_to", { count: "exact" })
        .gte("received_at", filterFrom)
        .lte("received_at", filterTo);
      if (term) q = q.ilike("name", `%${term}%`);
      return q.order("received_at", { ascending: false }).order("id", { ascending: false }).range(from, to);
    };

    Promise.resolve(query())
      .then((res) => {
        if (requestId !== pageRequestRef.current) return;
        if (res.error) throw res.error;
        const data = (res.data ?? []) as Record<string, string | number | null>[];
        const count = res.count ?? data.length;
        if (data.length === 0 && count > 0 && page > 1) {
          setPage((current) => Math.max(1, current - 1));
          return;
        }
        setRows(
          data.map((r) =>
            tab === "expense"
              ? { id: String(r.id), name: String(r.name), amount: Number(r.amount), day: normalizeDay(String(r.spent_at)), method: r.paid_from as string | null }
              : { id: String(r.id), name: String(r.name), amount: Number(r.amount), day: normalizeDay(String(r.received_at)), method: r.received_to as string | null },
          ),
        );
        setTotalCount(count);
        setError(null);
      })
      .catch((loadErr) => {
        if (requestId !== pageRequestRef.current) return;
        setRows([]);
        setTotalCount(0);
        setError(toSafeUserError(loadErr, "โหลดรายการไม่สำเร็จ"));
      })
      .finally(() => {
        if (requestId === pageRequestRef.current) setIsLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, page, pageSize, filterFrom, filterTo, deferredSearch, reloadKey]);

  // Separate totals effect — NOT triggered when only `page`, `pageSize`, or `tab` changes!
  useEffect(() => {
    const requestId = ++totalsRequestRef.current;
    const trimmedSearch = deferredSearch.trim();
    const term = escapedSearchTerm(deferredSearch);

    async function loadTotals() {
      const rpc = await supabase.rpc("rpc_ledger_totals", {
        p_from: filterFrom,
        p_to: filterTo,
        p_search: trimmedSearch || null,
      });
      if (!rpc.error) {
        const parsed = parseLedgerTotals(rpc.data);
        if (parsed) return parsed;
      } else if (!isMissingTotalsRpc(rpc.error)) {
        throw rpc.error;
      }

      const [expRows, incRows] = await Promise.all([
        fetchAllPages((a, b) => {
          let q = supabase.from("expenses").select("amount").gte("spent_at", filterFrom).lte("spent_at", filterTo);
          if (term) q = q.ilike("name", `%${term}%`);
          return q.order("id").range(a, b);
        }),
        fetchAllPages((a, b) => {
          let q = supabase.from("shop_income").select("amount").gte("received_at", filterFrom).lte("received_at", filterTo);
          if (term) q = q.ilike("name", `%${term}%`);
          return q.order("id").range(a, b);
        }),
      ]);
      return {
        expenseTotal: sumAmounts(expRows),
        incomeTotal: sumAmounts(incRows),
        expenseCount: expRows.length,
        incomeCount: incRows.length,
      };
    }

    loadTotals()
      .then((next) => {
        if (requestId === totalsRequestRef.current) setTotals(next);
      })
      .catch((totalsErr) => {
        if (requestId !== totalsRequestRef.current) return;
        setTotals({ expenseTotal: 0, incomeTotal: 0, expenseCount: 0, incomeCount: 0 });
        setError((prev) => prev ?? toSafeUserError(totalsErr, "โหลดยอดรวมไม่สำเร็จ"));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterFrom, filterTo, deferredSearch, reloadKey]);

  const reload = () => { setIsLoading(true); setReloadKey((v) => v + 1); };

  async function write(call: PromiseLike<{ error: unknown }>, successMessage: string) {
    const { error: err } = await call;
    if (err) {
      toast.error(toSafeUserError(err), { duration: Infinity });
      return false;
    }
    toast.success(successMessage);
    reload();
    return true;
  }

  async function addEntry(values: LedgerValues) {
    return write(
      cashWrite(
        `ledger:${tab}`,
        tab,
        { name: values.name, amount: values.amountText, fund: values.fund, ...(tab === "expense" ? { date: values.date } : {}) },
        async () => {
          if (tab === "expense") {
            return supabase.from("expenses").insert({
              name: values.name,
              amount: values.amount,
              spent_at: values.date,
              paid_from: values.method,
              created_by: session.userId,
            });
          }
          return supabase.rpc("rpc_add_shop_income", {
            p_name: values.name,
            p_amount: values.amount,
            p_received_to: values.method,
          });
        },
        values.operationId,
      ),
      tab === "expense" ? "บันทึกรายจ่ายแล้ว" : "บันทึกรายรับแล้ว",
    );
  }

  async function deleteEntry(id: string) {
    try {
      if ((await cashStatus()).epoch) {
        toast.error("ระบบเงินสดเปิดแล้ว ให้เจ้าของแก้ไขพร้อมเหตุผลในหน้าจัดการเงินสด");
        return;
      }
    } catch {
      toast.error("ตรวจสถานะเงินสดไม่สำเร็จ ยังลบรายการไม่ได้");
      return;
    }
    const ok = await write(
      tab === "expense"
        ? supabase.from("expenses").delete().eq("id", id)
        : supabase.rpc("rpc_delete_shop_income", { p_id: id }),
      "ลบรายการแล้ว",
    );
    if (ok) setDeleteConfirmId(null);
  }

  return {
    tab,
    setTab: (next: LedgerTab) => { setTab(next); setPage(1); setDeleteConfirmId(null); setIsLoading(true); },
    filterFrom, setFilterFrom, filterTo, setFilterTo, search, setSearch,
    page, setPage, pageSize, setPageSize,
    rows, totalCount,
    expenseTotal: totals.expenseTotal,
    incomeTotal: totals.incomeTotal,
    expenseCount: totals.expenseCount,
    incomeCount: totals.incomeCount,
    isLoading, error, reload,
    deleteConfirmId, setDeleteConfirmId, addEntry, deleteEntry, today, cash,
  };
}
