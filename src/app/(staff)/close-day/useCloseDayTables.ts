import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/types/database";
import { toSafeUserError } from "@/lib/errors";
import { pageRange } from "@/lib/supabase/pagination";

type BillRow = Tables<"v_close_day_bills">;
type ItemRow = Tables<"v_close_day_items">;
type ExpenseRow = Tables<"v_close_day_expenses">;
type IncomeRow = Tables<"v_close_day_income">;

// Independent paginated table effects so paginating one section never re-runs the other queries.
export function useCloseDayTables({
  supabase,
  date,
  summaryVersion,
  expenseVersion,
  incomeVersion,
  onError,
}: {
  supabase: SupabaseClient<Database>;
  date: string;
  summaryVersion: number;
  expenseVersion: number;
  incomeVersion: number;
  onError: (msg: string) => void;
}) {
  const [bills, setBills] = useState<BillRow[]>([]);
  const [billPage, setBillPage] = useState(1);
  const [billPageSize, setBillPageSize] = useState(25);
  const [billTotal, setBillTotal] = useState(0);
  const [billsLoading, setBillsLoading] = useState(true);

  const [items, setItems] = useState<ItemRow[]>([]);
  const [itemPage, setItemPage] = useState(1);
  const [itemPageSize, setItemPageSize] = useState(25);
  const [itemTotal, setItemTotal] = useState(0);
  const [itemsLoading, setItemsLoading] = useState(true);

  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [expensePage, setExpensePage] = useState(1);
  const [expensePageSize, setExpensePageSize] = useState(25);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [expensesLoading, setExpensesLoading] = useState(true);

  const [income, setIncome] = useState<IncomeRow[]>([]);
  const [incomePage, setIncomePage] = useState(1);
  const [incomePageSize, setIncomePageSize] = useState(25);
  const [incomeTotal, setIncomeTotal] = useState(0);
  const [incomeLoading, setIncomeLoading] = useState(true);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(billPage, billPageSize);
    Promise.resolve()
      .then(() => {
        if (!stale) setBillsLoading(true);
        return supabase
          .from("v_close_day_bills")
          .select("*", { count: "exact" })
          .eq("day", date)
          .order("sold_at", { ascending: false })
          .order("sale_id", { ascending: false })
          .range(from, to);
      })
      .then((res) => {
        if (stale) return;
        if (res.error) throw res.error;
        const rows = res.data ?? [];
        const total = res.count ?? rows.length;
        if (rows.length === 0 && total > 0 && billPage > 1) setBillPage((c) => Math.max(1, c - 1));
        else { setBills(rows); setBillTotal(total); }
      })
      .catch((err) => { if (!stale) onError(toSafeUserError(err)); })
      .finally(() => { if (!stale) setBillsLoading(false); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, billPage, billPageSize, summaryVersion]);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(itemPage, itemPageSize);
    Promise.resolve()
      .then(() => {
        if (!stale) setItemsLoading(true);
        return supabase
          .from("v_close_day_items")
          .select("*", { count: "exact" })
          .eq("day", date)
          .order("revenue", { ascending: false })
          .order("name_snapshot", { ascending: true })
          .order("kind", { ascending: true })
          .range(from, to);
      })
      .then((res) => {
        if (stale) return;
        if (res.error) throw res.error;
        const rows = res.data ?? [];
        const total = res.count ?? rows.length;
        if (rows.length === 0 && total > 0 && itemPage > 1) setItemPage((c) => Math.max(1, c - 1));
        else { setItems(rows); setItemTotal(total); }
      })
      .catch((err) => { if (!stale) onError(toSafeUserError(err)); })
      .finally(() => { if (!stale) setItemsLoading(false); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, itemPage, itemPageSize, summaryVersion]);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(expensePage, expensePageSize);
    Promise.resolve()
      .then(() => {
        if (!stale) setExpensesLoading(true);
        return supabase
          .from("v_close_day_expenses")
          .select("*", { count: "exact" })
          .eq("day", date)
          .order("id", { ascending: false })
          .range(from, to);
      })
      .then((res) => {
        if (stale) return;
        if (res.error) throw res.error;
        const rows = res.data ?? [];
        const total = res.count ?? rows.length;
        if (rows.length === 0 && total > 0 && expensePage > 1) setExpensePage((c) => Math.max(1, c - 1));
        else { setExpenses(rows); setExpenseTotal(total); }
      })
      .catch((err) => { if (!stale) onError(toSafeUserError(err)); })
      .finally(() => { if (!stale) setExpensesLoading(false); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, expensePage, expensePageSize, expenseVersion]);

  useEffect(() => {
    let stale = false;
    const { from, to } = pageRange(incomePage, incomePageSize);
    Promise.resolve()
      .then(() => {
        if (!stale) setIncomeLoading(true);
        return supabase
          .from("v_close_day_income")
          .select("*", { count: "exact" })
          .eq("day", date)
          .order("id", { ascending: false })
          .range(from, to);
      })
      .then((res) => {
        if (stale) return;
        if (res.error) throw res.error;
        const rows = res.data ?? [];
        const total = res.count ?? rows.length;
        if (rows.length === 0 && total > 0 && incomePage > 1) setIncomePage((c) => Math.max(1, c - 1));
        else { setIncome(rows); setIncomeTotal(total); }
      })
      .catch((err) => { if (!stale) onError(toSafeUserError(err)); })
      .finally(() => { if (!stale) setIncomeLoading(false); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, incomePage, incomePageSize, incomeVersion]);

  function resetPages() {
    setBillPage(1);
    setItemPage(1);
    setExpensePage(1);
    setIncomePage(1);
  }

  return {
    bills, billPage, billPageSize, billTotal, billsLoading, setBillPage,
    setBillPageSize: (v: number) => { setBillPageSize(v); setBillPage(1); },
    items, itemPage, itemPageSize, itemTotal, itemsLoading, setItemPage,
    setItemPageSize: (v: number) => { setItemPageSize(v); setItemPage(1); },
    expenses, expensePage, expensePageSize, expenseTotal, expensesLoading, setExpensePage,
    setExpensePageSize: (v: number) => { setExpensePageSize(v); setExpensePage(1); },
    income, incomePage, incomePageSize, incomeTotal, incomeLoading, setIncomePage,
    setIncomePageSize: (v: number) => { setIncomePageSize(v); setIncomePage(1); },
    resetPages,
  };
}
