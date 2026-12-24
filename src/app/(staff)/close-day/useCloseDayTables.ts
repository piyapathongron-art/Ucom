import { useEffect, useState } from "react";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { pageRange } from "@/lib/supabase/pagination";
import type { Tables } from "@/lib/types/database";

type BillRow = Tables<"v_close_day_bills">;
type ItemRow = Tables<"v_close_day_items">;
type ExpenseRow = Tables<"v_close_day_expenses">;
type IncomeRow = Tables<"v_close_day_income">;

// Independent paginated table queries so paginating one table never re-runs all close-day queries.
export function useCloseDayTables(date: string, onError: (message: string) => void) {
  const supabase = createClient();

  const [bills, setBills] = useState<BillRow[]>([]);
  const [billPage, setBillPage] = useState(1);
  const [billPageSize, setBillPageSize] = useState(25);
  const [billTotal, setBillTotal] = useState(0);
  const [billsLoading, setBillsLoading] = useState(true);
  const [billsReloadKey, setBillsReloadKey] = useState(0);

  const [items, setItems] = useState<ItemRow[]>([]);
  const [itemPage, setItemPage] = useState(1);
  const [itemPageSize, setItemPageSize] = useState(25);
  const [itemTotal, setItemTotal] = useState(0);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemsReloadKey, setItemsReloadKey] = useState(0);

  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [expensePage, setExpensePage] = useState(1);
  const [expensePageSize, setExpensePageSize] = useState(25);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [expensesReloadKey, setExpensesReloadKey] = useState(0);

  const [income, setIncome] = useState<IncomeRow[]>([]);
  const [incomePage, setIncomePage] = useState(1);
  const [incomePageSize, setIncomePageSize] = useState(25);
  const [incomeTotal, setIncomeTotal] = useState(0);
  const [incomeLoading, setIncomeLoading] = useState(true);
  const [incomeReloadKey, setIncomeReloadKey] = useState(0);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(billPage, billPageSize);
    Promise.resolve().then(async () => {
      if (stale) return;
      setBillsLoading(true);
      const res = await supabase
        .from("v_close_day_bills")
        .select("*", { count: "exact" })
        .eq("day", date)
        .order("sold_at", { ascending: false })
        .order("sale_id", { ascending: false })
        .range(from, to);
      if (stale) return;
      if (res.error) {
        onError(toSafeUserError(res.error, "โหลดบิลขายไม่สำเร็จ"));
      } else {
        const next = res.data ?? [];
        const nextTotal = res.count ?? next.length;
        if (next.length === 0 && nextTotal > 0 && billPage > 1) setBillPage((c) => Math.max(1, c - 1));
        else setBills(next);
        setBillTotal(nextTotal);
      }
      setBillsLoading(false);
    });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, billPage, billPageSize, billsReloadKey]);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(itemPage, itemPageSize);
    Promise.resolve().then(async () => {
      if (stale) return;
      setItemsLoading(true);
      const res = await supabase
        .from("v_close_day_items")
        .select("*", { count: "exact" })
        .eq("day", date)
        .order("revenue", { ascending: false })
        .order("name_snapshot", { ascending: true })
        .order("kind", { ascending: true })
        .range(from, to);
      if (stale) return;
      if (res.error) {
        onError(toSafeUserError(res.error, "โหลดรายการสินค้าไม่สำเร็จ"));
      } else {
        const next = res.data ?? [];
        const nextTotal = res.count ?? next.length;
        if (next.length === 0 && nextTotal > 0 && itemPage > 1) setItemPage((c) => Math.max(1, c - 1));
        else setItems(next);
        setItemTotal(nextTotal);
      }
      setItemsLoading(false);
    });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, itemPage, itemPageSize, itemsReloadKey]);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(expensePage, expensePageSize);
    Promise.resolve().then(async () => {
      if (stale) return;
      setExpensesLoading(true);
      const res = await supabase
        .from("v_close_day_expenses")
        .select("*", { count: "exact" })
        .eq("day", date)
        .order("id", { ascending: false })
        .range(from, to);
      if (stale) return;
      if (res.error) {
        onError(toSafeUserError(res.error, "โหลดรายจ่ายไม่สำเร็จ"));
      } else {
        const next = res.data ?? [];
        const nextTotal = res.count ?? next.length;
        if (next.length === 0 && nextTotal > 0 && expensePage > 1) setExpensePage((c) => Math.max(1, c - 1));
        else setExpenses(next);
        setExpenseTotal(nextTotal);
      }
      setExpensesLoading(false);
    });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, expensePage, expensePageSize, expensesReloadKey]);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(incomePage, incomePageSize);
    Promise.resolve().then(async () => {
      if (stale) return;
      setIncomeLoading(true);
      const res = await supabase
        .from("v_close_day_income")
        .select("*", { count: "exact" })
        .eq("day", date)
        .order("id", { ascending: false })
        .range(from, to);
      if (stale) return;
      if (res.error) {
        onError(toSafeUserError(res.error, "โหลดรายรับนอกบิลไม่สำเร็จ"));
      } else {
        const next = res.data ?? [];
        const nextTotal = res.count ?? next.length;
        if (next.length === 0 && nextTotal > 0 && incomePage > 1) setIncomePage((c) => Math.max(1, c - 1));
        else setIncome(next);
        setIncomeTotal(nextTotal);
      }
      setIncomeLoading(false);
    });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, incomePage, incomePageSize, incomeReloadKey]);

  const resetPages = () => {
    setBillPage(1);
    setItemPage(1);
    setExpensePage(1);
    setIncomePage(1);
  };

  const reloadAllTables = () => {
    setBillsReloadKey((k) => k + 1);
    setItemsReloadKey((k) => k + 1);
    setExpensesReloadKey((k) => k + 1);
    setIncomeReloadKey((k) => k + 1);
  };

  return {
    bills, billPage, billPageSize, billTotal, billsLoading, setBillPage,
    setBillPageSize: (v: number) => { setBillPageSize(v); setBillPage(1); },
    items, itemPage, itemPageSize, itemTotal, itemsLoading, setItemPage,
    setItemPageSize: (v: number) => { setItemPageSize(v); setItemPage(1); },
    expenses, expensePage, expensePageSize, expenseTotal, expensesLoading, setExpensePage,
    setExpensePageSize: (v: number) => { setExpensePageSize(v); setExpensePage(1); },
    income, incomePage, incomePageSize, incomeTotal, incomeLoading, setIncomePage,
    setIncomePageSize: (v: number) => { setIncomePageSize(v); setIncomePage(1); },
    reloadExpenses: () => setExpensesReloadKey((k) => k + 1),
    reloadIncome: () => setIncomeReloadKey((k) => k + 1),
    resetPages,
    reloadAllTables,
  };
}
