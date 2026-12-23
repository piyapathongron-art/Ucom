"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { toSafeUserError } from "@/lib/errors";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { cashWrite, withReceivingMeta } from "@/lib/cash/client";
import { useCashMeta } from "@/lib/cash/useCashStatus";
import { prepareReceipt, sendRepairReceipt } from "@/lib/cash/receipt";
import { parseMoney } from "@/lib/cash/money";
import type { RepairIntakeSave } from "./IntakeForm";
import type { CloseJobPayload } from "./CloseJobDialog";
import type { PartPaidFrom, RepairEditValues, RepairFilter, RepairRow } from "./types";

const VALID_FILTERS = new Set<RepairFilter>(["open", "ready", "collected", "abandoned", "all"]);
export type FilterCounts = Record<RepairFilter, number | undefined>;

export function useRepairsData() {
  const supabase = createClient();
  const cash = useCashMeta();

  const [rows, setRows] = useState<RepairRow[]>([]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<RepairFilter>("open");
  const [counts, setCounts] = useState<FilterCounts>({
    open: undefined,
    ready: undefined,
    collected: undefined,
    abandoned: undefined,
    all: undefined,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const requestRef = useRef(0);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("status") as RepairFilter | null;
    if (requested && VALID_FILTERS.has(requested)) {
      Promise.resolve().then(() => setStatusFilter(requested));
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("v_pos_repairs").select("id", { count: "exact", head: true }).in("status", ["pending", "in_progress", "ready"]),
      supabase.from("v_pos_repairs").select("id", { count: "exact", head: true }).eq("status", "ready"),
      supabase.from("v_pos_repairs").select("id", { count: "exact", head: true }).eq("status", "collected"),
      supabase.from("v_pos_repairs").select("id", { count: "exact", head: true }).eq("status", "abandoned"),
      supabase.from("v_pos_repairs").select("id", { count: "exact", head: true }),
    ]).then(([rOpen, rReady, rCollected, rAbandoned, rAll]) => {
      if (!active) return;
      setCounts({
        open: rOpen.count ?? undefined,
        ready: rReady.count ?? undefined,
        collected: rCollected.count ?? undefined,
        abandoned: rAbandoned.count ?? undefined,
        all: rAll.count ?? undefined,
      });
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    const requestId = ++requestRef.current;
    const load = async () => {
      setIsLoading(true);
      try {
        const { from, to } = pageRange(page, pageSize);
        let query = supabase.from("v_pos_repairs").select("*", { count: "exact" });
        const searchFilter = orIlike(["customer_name", "device_desc", "customer_phone"], deferredSearch);
        if (searchFilter) query = query.or(searchFilter);
        if (statusFilter === "open") {
          query = query.in("status", ["pending", "in_progress", "ready"]);
        } else if (statusFilter !== "all") {
          query = query.eq("status", statusFilter);
        }
        const result = await query
          .order("received_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to);
        if (result.error) throw result.error;
        if (requestId !== requestRef.current) return;
        const nextRows = (result.data as RepairRow[]) ?? [];
        const nextTotal = result.count ?? nextRows.length;
        if (nextRows.length === 0 && nextTotal > 0 && page > 1) {
          setPage((current) => Math.max(1, current - 1));
          return;
        }
        setRows(nextRows);
        setTotal(nextTotal);
        setError(null);
      } catch (loadError) {
        if (requestId !== requestRef.current) return;
        setRows([]);
        setTotal(0);
        setError(toSafeUserError(loadError));
      } finally {
        if (requestId === requestRef.current) setIsLoading(false);
      }
    };
    Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, statusFilter, deferredSearch, reloadKey]);

  const reload = () => setReloadKey((value) => value + 1);

  async function run(call: PromiseLike<{ error: unknown }>, successMessage?: string) {
    const { error: rpcErr } = await call;
    if (rpcErr) {
      toast.error(toSafeUserError(rpcErr), { duration: Infinity });
      return false;
    }
    if (successMessage) toast.success(successMessage);
    reload();
    return true;
  }

  const createJob = (input: RepairIntakeSave) =>
    run(supabase.rpc("rpc_create_repair_job", { payload: input }), "รับงานซ่อมแล้ว");

  const setStatus = async (id: string, status: string) => {
    await run(
      supabase.rpc("rpc_set_repair_status", { p_job_id: id, p_status: status }),
      status === "abandoned" ? "ตัดงานทิ้งแล้ว" : undefined,
    );
  };

  const setPartCost = async (id: string, cost: string, paidFrom: PartPaidFrom) => {
    try {
      return await run(
        cashWrite(
          `part:${id}`,
          "part",
          { id, amount: parseMoney(cost), fund: paidFrom === "cash" ? "drawer" : paidFrom },
          () =>
            supabase.rpc("rpc_set_part_cost", {
              p_job_id: id,
              p_cost: Number(cost),
              p_paid_from: paidFrom === "transfer" ? "transfer" : "cash",
            }),
        ),
        "บันทึกต้นทุนอะไหล่แล้ว",
      );
    } catch (failure) {
      toast.error(toSafeUserError(failure, "กรอกจำนวนเงินให้ถูกต้อง ทศนิยมไม่เกิน 2 ตำแหน่ง"));
      return false;
    }
  };

  const updateJob = async (id: string, values: RepairEditValues) => {
    const rpcRes = await supabase.rpc("rpc_update_repair_details", {
      p_job_id: id,
      p_quoted_price: values.quoted_price,
      p_symptom: values.symptom,
      p_customer_phone: values.customer_phone,
    });
    if (!rpcRes.error) {
      toast.success("แก้ไขข้อมูลงานแล้ว");
      reload();
      return true;
    }
    const errCode = (rpcRes.error as { code?: string }).code;
    if (errCode !== "PGRST202") {
      toast.error(toSafeUserError(rpcRes.error, "แก้ไขข้อมูลงานไม่สำเร็จ"), { duration: Infinity });
      return false;
    }
    // Fallback if forward migration has not been applied yet.
    const { data, error: updateErr } = await supabase
      .from("repair_jobs")
      .update({
        quoted_price: values.quoted_price,
        symptom: values.symptom,
        customer_phone: values.customer_phone,
      })
      .eq("id", id)
      .select("id");
    if (updateErr) {
      toast.error(toSafeUserError(updateErr, "แก้ไขข้อมูลงานไม่สำเร็จ"), { duration: Infinity });
      return false;
    }
    if (!data || data.length === 0) {
      toast.error("ไม่มีสิทธิ์แก้ไขข้อมูลงานนี้ กรุณาติดต่อเจ้าของร้าน", { duration: Infinity });
      return false;
    }
    toast.success("แก้ไขข้อมูลงานแล้ว");
    reload();
    return true;
  };

  const closeJob = async (id: string, draft: CloseJobPayload) => {
    try {
      return await withReceivingMeta(async (meta) => {
        const payload = prepareReceipt(draft, meta);
        return run(sendRepairReceipt(id, payload, meta), "ออกบิลและปิดงานแล้ว");
      });
    } catch (failure) {
      toast.error(toSafeUserError(failure, "ตรวจสถานะเงินสดไม่สำเร็จ"), { duration: Infinity });
      return false;
    }
  };

  return {
    cash,
    rows,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    counts,
    page,
    setPage,
    pageSize,
    setPageSize,
    total,
    isLoading,
    error,
    reload,
    createJob,
    setStatus,
    setPartCost,
    updateJob,
    closeJob,
  };
}
