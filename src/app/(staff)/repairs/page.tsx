"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { PageFrame } from "@/app/_components/PageFrame";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { toSafeUserError } from "@/lib/errors";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { IntakeForm, type RepairIntakeSave } from "./IntakeForm";
import { RepairTable, RepairTableHead } from "./RepairTable";
import type { CloseJobPayload } from "./CloseJobDialog";
import type { PartPaidFrom, RepairRow } from "./types";
import { cashWrite, withReceivingMeta } from "@/lib/cash/client";
import { useCashMeta } from "@/lib/cash/useCashStatus";
import { prepareReceipt, sendRepairReceipt } from "@/lib/cash/receipt";
import { parseMoney } from "@/lib/cash/money";

type StatusFilter = "open" | "ready" | "collected" | "abandoned" | "all";

const STATUS_FILTERS: [StatusFilter, string][] = [
  ["open", "เปิดอยู่"],
  ["ready", "รอรับเครื่อง"],
  ["collected", "รับแล้ว"],
  ["abandoned", "ลูกค้าทิ้ง"],
  ["all", "ทั้งหมด"],
];

const VALID_STATUS_FILTERS = new Set<string>(STATUS_FILTERS.map(([value]) => value));

export default function RepairsPage() {
  const supabase = createClient();
  const cash = useCashMeta();

  const [rows, setRows] = useState<RepairRow[]>([]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isIntakeOpen, setIsIntakeOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const requestRef = useRef(0);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("status");
    if (param && VALID_STATUS_FILTERS.has(param)) {
      Promise.resolve().then(() => {
        setStatusFilter(param as StatusFilter);
        setPage(1);
      });
    }
  }, []);

  async function loadRepairs() {
    const requestId = ++requestRef.current;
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
  }

  useEffect(() => {
    Promise.resolve().then(() => loadRepairs());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, statusFilter, deferredSearch, reloadKey]);

  // Runs one mutation RPC: toasts a Thai message on failure, reloads the list on success.
  async function run(call: PromiseLike<{ error: unknown }>, successMessage?: string) {
    const { error: rpcError } = await call;
    if (rpcError) {
      toast.error(toSafeUserError(rpcError), { duration: Infinity });
      return false;
    }
    if (successMessage) toast.success(successMessage);
    setReloadKey((value) => value + 1);
    return true;
  }

  const createJob = (input: RepairIntakeSave) =>
    run(supabase.rpc("rpc_create_repair_job", { payload: input }), "รับงานซ่อมแล้ว");

  const setStatus = async (id: string, status: string) => {
    await run(supabase.rpc("rpc_set_repair_status", { p_job_id: id, p_status: status }), status === "abandoned" ? "ตัดงานทิ้งแล้ว" : undefined);
  };

  const setPartCost = async (id: string, cost: string, paidFrom: PartPaidFrom) => {
    try {
      return await run(
        cashWrite(
          `part:${id}`,
          "part",
          { id, amount: parseMoney(cost), fund: paidFrom === "cash" ? "drawer" : paidFrom },
          () => supabase.rpc("rpc_set_part_cost", { p_job_id: id, p_cost: Number(cost), p_paid_from: paidFrom === "transfer" ? "transfer" : "cash" }),
        ),
        "บันทึกต้นทุนอะไหล่แล้ว",
      );
    } catch (err) {
      toast.error(toSafeUserError(err, "กรอกจำนวนเงินให้ถูกต้อง ทศนิยมไม่เกิน 2 ตำแหน่ง"));
      return false;
    }
  };

  const closeJob = async (id: string, draft: CloseJobPayload) => {
    try {
      return await withReceivingMeta(async (meta) => {
        const payload = prepareReceipt(draft, meta);
        return run(sendRepairReceipt(id, payload, meta), "ออกบิลและปิดงานแล้ว");
      });
    } catch (failure) {
      toast.error(toSafeUserError(failure, "ตรวจสถานะเงินสดไม่สำเร็จ"));
      return false;
    }
  };

  return (
    <PageFrame
      page="repairs"
      title="งานซ่อม"
      description={`${total.toLocaleString("th-TH")} งานตามตัวกรองปัจจุบัน`}
      actions={
        <button type="button" onClick={() => setIsIntakeOpen(true)} data-testid="open-intake-form" className="ucom-primary h-11 px-5">
          + รับงานซ่อมใหม่
        </button>
      }
    >
      {error && <ErrorPanel message={error} onRetry={() => setReloadKey((value) => value + 1)} />}

      <IntakeForm open={isIntakeOpen} onClose={() => setIsIntakeOpen(false)} onSave={createJob} />

      <div className="ucom-toolbar">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1 [scrollbar-width:none]">
          {STATUS_FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setStatusFilter(value);
                setPage(1);
              }}
              data-testid={`filter-${value}`}
              aria-pressed={statusFilter === value}
              className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap ${statusFilter === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="ml-auto flex w-full items-center gap-2 rounded-xl border border-input bg-card px-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25 md:w-80">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
          <span className="sr-only">ค้นหางานซ่อม</span>
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหาชื่อ/เครื่อง/เบอร์"
            data-testid="repair-search"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
      </div>

      {isLoading && rows.length === 0 ? (
        <SkeletonRows cols={7} head={<RepairTableHead />} />
      ) : rows.length > 0 ? (
        <RepairTable
          rows={rows}
          cashActive={cash.isActive}
          cashReady={cash.isReady}
          onSetStatus={setStatus}
          onSetPartCost={setPartCost}
          onCloseJob={closeJob}
          onReload={() => setReloadKey((value) => value + 1)}
        />
      ) : !error && (
        statusFilter === "open" && !search
          ? <EmptyState title="ยังไม่มีงานซ่อมที่เปิดอยู่" hint="กด “รับงานซ่อมใหม่” เพื่อเริ่มรับงาน" />
          : <EmptyState title="ไม่พบงานตามตัวกรอง" onClearFilter={() => { setSearch(""); setStatusFilter("open"); setPage(1); }} />
      )}
      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        label="งานซ่อม"
        testIdPrefix="repairs-pagination"
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
      />
      <p className="text-sm text-muted-foreground">
        “ลูกค้าทิ้ง” คือการตัดงานทิ้ง ไม่ใช่การยกเลิกงาน — แถวจะไม่ถูกลบและกดกลับไปสถานะอื่นไม่ได้
      </p>
    </PageFrame>
  );
}
