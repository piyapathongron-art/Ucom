import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { fetchAllPages } from "@/lib/supabase/pagination";
import { CHANNELS, salesByChannel, topProducts, type Channel } from "./summary";
import { bangkokBounds } from "./types";

export type SfRow = { ref_id: string | null; detail: string | null; sf_commission: number | null; day: string | null };
export type SfPending = { device_unit_id: string | null; model_name: string | null; imei: string | null };
export type RepairRow = {
  ref_id: string | null;
  label: string | null;
  detail: string | null;
  repair_revenue: number | null;
  repair_profit: number | null;
};

export type ReportSummaryData = {
  channels: { channel: Channel; amount: number }[];
  top: { name: string; qty: number }[];
  sf: SfRow[];
  pending: SfPending[];
  pendingCount: number;
  repairs: RepairRow[];
  repairCount: number;
};

export const SUMMARY_LIST_LIMIT = 6;

function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || /could not find the function|rpc_report_summary/i.test(error.message ?? "");
}

function parseRpcSummary(
  raw: unknown,
): { channels: { channel: Channel; amount: number }[]; top: { name: string; qty: number }[] } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const ch = record.channels;
  if (!ch || typeof ch !== "object" || Array.isArray(ch)) return null;
  const chMap = ch as Record<string, unknown>;
  const channels: { channel: Channel; amount: number }[] = [
    { channel: CHANNELS[0], amount: Number(chMap.cash) || 0 },
    { channel: CHANNELS[1], amount: Number(chMap.transfer) || 0 },
    { channel: CHANNELS[2], amount: Number(chMap.thai_choy_thai) || 0 },
  ];
  const rawTop = Array.isArray(record.topItems) ? record.topItems : [];
  const top = rawTop
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
    .map((item) => ({
      name: typeof item.name === "string" && item.name.length > 0 ? item.name : "-",
      qty: Number(item.qty) || 0,
    }));
  return { channels, top };
}

export async function loadReportSummary(
  supabase: SupabaseClient<Database>,
  from: string,
  to: string,
): Promise<ReportSummaryData> {
  const { start, end } = bangkokBounds(from, to);
  const entries = () => supabase.from("v_report_entries").select("*").gte("day", from).lte("day", to);

  const loadChannelsAndTop = async () => {
    const rpc = await supabase.rpc("rpc_report_summary", { p_from: from, p_to: to });
    if (!rpc.error) {
      const parsed = parseRpcSummary(rpc.data);
      if (parsed) return parsed;
    } else if (!isMissingRpcError(rpc.error)) {
      throw rpc.error;
    }

    const [sales, headers, items] = await Promise.all([
      fetchAllPages((a, b) => entries().eq("kind", "sale").order("occurred_at").order("ref_id").range(a, b)),
      fetchAllPages((a, b) =>
        supabase
          .from("sales")
          .select("id, receiving_account")
          .not("receiving_account", "is", null)
          .gte("sold_at", start)
          .lte("sold_at", end)
          .order("id")
          .range(a, b),
      ),
      fetchAllPages((a, b) =>
        supabase
          .from("sale_items")
          .select("product_id, name_snapshot, qty, sales!inner(sold_at)")
          .eq("kind", "product")
          .gte("sales.sold_at", start)
          .lte("sales.sold_at", end)
          .order("id")
          .range(a, b),
      ),
    ]);
    return { channels: salesByChannel(sales, headers), top: topProducts(items) };
  };

  const [agg, sf, pending, repairs] = await Promise.all([
    loadChannelsAndTop(),
    entries().eq("kind", "sf").order("occurred_at", { ascending: false }).limit(SUMMARY_LIST_LIMIT),
    supabase
      .from("v_sf_pending")
      .select("device_unit_id, model_name, imei", { count: "exact" })
      .order("financed_at", { ascending: false })
      .limit(3),
    supabase
      .from("v_report_entries")
      .select("ref_id, label, detail, repair_revenue, repair_profit", { count: "exact" })
      .gte("day", from)
      .lte("day", to)
      .eq("kind", "repair")
      .order("occurred_at", { ascending: false })
      .limit(SUMMARY_LIST_LIMIT),
  ]);

  if (sf.error || pending.error || repairs.error) throw new Error("summary lists failed");

  return {
    channels: agg.channels,
    top: agg.top,
    sf: sf.data ?? [],
    pending: pending.data ?? [],
    pendingCount: pending.count ?? 0,
    repairs: repairs.data ?? [],
    repairCount: repairs.count ?? 0,
  };
}
