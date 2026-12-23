import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/types/database";
import { cashToSend } from "./cashToSend";

export type CloseDaySummaryData = {
  cashTotal: number;
  transferTotal: number;
  cashExpenseTotal: number;
  cashIncomeTotal: number;
  cashConsignmentPayoutTotal: number;
  cashPartTotal: number;
  toSend: number;
  sfCount: number;
  parts: Tables<"v_close_day_parts">[];
  closing: Tables<"day_closings"> | null;
};

type RpcSummaryPayload = {
  cashBills?: number | string;
  transferBills?: number | string;
  cashExpenses?: number | string;
  cashIncome?: number | string;
  cashConsignmentPayouts?: number | string;
  cashParts?: number | string;
  sfCount?: number | string;
  toSend?: number | string;
};

export async function fetchCloseDaySummary(
  supabase: SupabaseClient<Database>,
  targetDate: string,
): Promise<CloseDaySummaryData> {
  const [rSummary, rParts, rClosing] = await Promise.all([
    supabase.rpc("rpc_close_day_summary", { p_date: targetDate }),
    supabase
      .from("v_close_day_parts")
      .select("*")
      .eq("day", targetDate)
      .order("amount", { ascending: false }),
    supabase.from("day_closings").select("*").eq("closing_date", targetDate).maybeSingle(),
  ]);

  if (rParts.error) throw rParts.error;
  if (rClosing.error) throw rClosing.error;

  const parts = rParts.data ?? [];
  const closing = rClosing.data ?? null;

  if (!rSummary.error && rSummary.data && typeof rSummary.data === "object" && !Array.isArray(rSummary.data)) {
    const raw = rSummary.data as RpcSummaryPayload;
    const cashTotal = Number(raw.cashBills ?? 0);
    const transferTotal = Number(raw.transferBills ?? 0);
    const cashExpenseTotal = Number(raw.cashExpenses ?? 0);
    const cashIncomeTotal = Number(raw.cashIncome ?? 0);
    const cashConsignmentPayoutTotal = Number(raw.cashConsignmentPayouts ?? 0);
    const cashPartTotal = Number(raw.cashParts ?? 0);
    const toSend =
      raw.toSend !== undefined
        ? Number(raw.toSend)
        : cashToSend({
            cashBills: cashTotal,
            cashIncome: cashIncomeTotal,
            cashExpenses: cashExpenseTotal,
            cashConsignmentPayouts: cashConsignmentPayoutTotal,
            cashParts: cashPartTotal,
          });
    return {
      cashTotal,
      transferTotal,
      cashExpenseTotal,
      cashIncomeTotal,
      cashConsignmentPayoutTotal,
      cashPartTotal,
      toSend,
      sfCount: Number(raw.sfCount ?? 0),
      parts,
      closing,
    };
  }

  // Graceful fallback if rpc_close_day_summary is not yet deployed.
  const [rBills, rExpenses, rIncome, rPayouts, rSf] = await Promise.all([
    supabase.from("v_close_day_bills").select("bill_total, payment_method").eq("day", targetDate),
    supabase.from("v_close_day_expenses").select("amount, paid_from").eq("day", targetDate),
    supabase.from("v_close_day_income").select("amount, received_to").eq("day", targetDate),
    supabase.from("v_close_day_consignment_payouts").select("amount, paid_from").eq("day", targetDate),
    supabase.from("v_close_day_sf").select("imei", { count: "exact", head: true }).eq("day", targetDate),
  ]);
  const fallbackErr = [rBills, rExpenses, rIncome, rPayouts, rSf].find((r) => r.error)?.error;
  if (fallbackErr) throw fallbackErr;

  const cashTotal = (rBills.data ?? [])
    .filter((b) => b.payment_method === "cash")
    .reduce((sum, b) => sum + Number(b.bill_total), 0);
  const transferTotal = (rBills.data ?? [])
    .filter((b) => b.payment_method === "transfer")
    .reduce((sum, b) => sum + Number(b.bill_total), 0);
  const cashExpenseTotal = (rExpenses.data ?? [])
    .filter((e) => e.paid_from === "cash")
    .reduce((sum, e) => sum + Number(e.amount), 0);
  const cashIncomeTotal = (rIncome.data ?? [])
    .filter((i) => i.received_to === "cash")
    .reduce((sum, i) => sum + Number(i.amount), 0);
  const cashConsignmentPayoutTotal = (rPayouts.data ?? [])
    .filter((p) => p.paid_from === "cash")
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const cashPartTotal = parts.reduce((sum, p) => sum + Number(p.amount), 0);

  return {
    cashTotal,
    transferTotal,
    cashExpenseTotal,
    cashIncomeTotal,
    cashConsignmentPayoutTotal,
    cashPartTotal,
    toSend: cashToSend({
      cashBills: cashTotal,
      cashIncome: cashIncomeTotal,
      cashExpenses: cashExpenseTotal,
      cashConsignmentPayouts: cashConsignmentPayoutTotal,
      cashParts: cashPartTotal,
    }),
    sfCount: rSf.count ?? 0,
    parts,
    closing,
  };
}
