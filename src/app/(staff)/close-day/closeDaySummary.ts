import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { fetchAllPages } from "@/lib/supabase/pagination";

export type CloseDaySummaryTotals = {
  cashTotal: number;
  transferTotal: number;
  cashExpenseTotal: number;
  cashIncomeTotal: number;
  cashConsignmentPayoutTotal: number;
  cashPartTotal: number;
  cashSupplierTotal: number;
  sfCount: number;
};

export const EMPTY_SUMMARY: CloseDaySummaryTotals = {
  cashTotal: 0,
  transferTotal: 0,
  cashExpenseTotal: 0,
  cashIncomeTotal: 0,
  cashConsignmentPayoutTotal: 0,
  cashPartTotal: 0,
  cashSupplierTotal: 0,
  sfCount: 0,
};

type RpcCloseDaySummary = {
  cashBills?: number | string | null;
  transferBills?: number | string | null;
  cashExpenses?: number | string | null;
  cashIncome?: number | string | null;
  cashConsignmentPayouts?: number | string | null;
  cashParts?: number | string | null;
  cashSupplierPayments?: number | string | null;
  sfCount?: number | string | null;
};

export async function fetchCloseDaySummary(
  supabase: SupabaseClient<Database>,
  targetDate: string,
): Promise<CloseDaySummaryTotals> {
  const rpcRes = await supabase.rpc("rpc_close_day_summary", { p_date: targetDate });
  if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === "object" && !Array.isArray(rpcRes.data)) {
    const raw = rpcRes.data as RpcCloseDaySummary;
    return {
      cashTotal: Number(raw.cashBills ?? 0) || 0,
      transferTotal: Number(raw.transferBills ?? 0) || 0,
      cashExpenseTotal: Number(raw.cashExpenses ?? 0) || 0,
      cashIncomeTotal: Number(raw.cashIncome ?? 0) || 0,
      cashConsignmentPayoutTotal: Number(raw.cashConsignmentPayouts ?? 0) || 0,
      cashPartTotal: Number(raw.cashParts ?? 0) || 0,
      cashSupplierTotal: Number(raw.cashSupplierPayments ?? 0) || 0,
      sfCount: Number(raw.sfCount ?? 0) || 0,
    };
  }
  if (rpcRes.error && rpcRes.error.code !== "PGRST202") {
    throw rpcRes.error;
  }

  // Graceful fallback before DB migration (PGRST202).
  const [bills, expenses, income, payouts, parts, sf] = await Promise.all([
    fetchAllPages((a, b) =>
      supabase.from("v_close_day_bills").select("bill_total, payment_method").eq("day", targetDate).order("sale_id").range(a, b),
    ),
    fetchAllPages((a, b) =>
      supabase.from("v_close_day_expenses").select("amount, paid_from").eq("day", targetDate).order("id").range(a, b),
    ),
    fetchAllPages((a, b) =>
      supabase.from("v_close_day_income").select("amount, received_to").eq("day", targetDate).order("id").range(a, b),
    ),
    fetchAllPages((a, b) =>
      supabase.from("v_close_day_consignment_payouts").select("amount, paid_from").eq("day", targetDate).order("id").range(a, b),
    ),
    fetchAllPages((a, b) =>
      supabase.from("v_close_day_parts").select("amount").eq("day", targetDate).order("id").range(a, b),
    ),
    supabase.from("v_close_day_sf").select("imei", { count: "exact", head: true }).eq("day", targetDate),
  ]);
  if (sf.error) throw sf.error;

  return {
    cashTotal: bills.filter((b) => b.payment_method === "cash").reduce((s, b) => s + Number(b.bill_total ?? 0), 0),
    transferTotal: bills.filter((b) => b.payment_method === "transfer").reduce((s, b) => s + Number(b.bill_total ?? 0), 0),
    cashExpenseTotal: expenses.filter((e) => e.paid_from === "cash").reduce((s, e) => s + Number(e.amount ?? 0), 0),
    cashIncomeTotal: income.filter((i) => i.received_to === "cash").reduce((s, i) => s + Number(i.amount ?? 0), 0),
    cashConsignmentPayoutTotal: payouts.filter((p) => p.paid_from === "cash").reduce((s, p) => s + Number(p.amount ?? 0), 0),
    cashPartTotal: parts.reduce((s, p) => s + Number(p.amount ?? 0), 0),
    cashSupplierTotal: 0,
    sfCount: sf.count ?? 0,
  };
}
