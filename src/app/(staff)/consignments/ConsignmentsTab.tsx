"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { Input, SegmentedTabs, type SegmentedTabItem } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { toSafeUserError } from "@/lib/errors";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { ConsignActionDialog, ConsignOpenDialog } from "./ConsignDialogs";
import { ConsignTableHead, ConsignmentsList } from "./ConsignmentsList";
import { runConsignmentAction, runOpenConsignment } from "./consignMutations";
import type { Action, ActionValues, CaseRow, Direction, OpenValues } from "./consignTypes";

type StatusScope = "all" | "pending";

// One direction of the merged page (ฝากออก / ฝากเข้า). Parent keys it by direction so state resets on switch.
export function ConsignmentsTab({
  direction,
  isOpenDialog,
  initialImei,
  onOpenDialogClose,
  onCountsChanged,
}: {
  direction: Direction;
  isOpenDialog: boolean;
  initialImei?: string;
  onOpenDialogClose: () => void;
  onCountsChanged?: () => Promise<void>;
}) {
  const supabase = createClient();
  const loadRequest = useRef(0);
  const [rows, setRows] = useState<CaseRow[]>([]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusScope, setStatusScope] = useState<StatusScope>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ row: CaseRow; action: Action } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useBarcodeScanner((code) => {
    if (isOpenDialog || selected) return;
    setSearch(code);
    setPage(1);
  });

  useEffect(() => {
    let isCurrent = true;
    const requestId = ++loadRequest.current;
    const { from, to } = pageRange(page, pageSize);
    let query = supabase
      .from("v_pos_consignments")
      .select("*", { count: "exact" })
      .eq("direction", direction);
    if (statusScope === "pending") {
      query = query.in(
        "status",
        direction === "out" ? ["placed", "reported_sold"] : ["placed", "sold_unpaid"],
      );
    }
    const searchFilter = orIlike(["imei", "model_name", "counterparty_name"], deferredSearch);
    if (searchFilter) query = query.or(searchFilter);

    Promise.resolve(
      query
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to),
    )
      .then((result) => {
        if (!isCurrent || requestId !== loadRequest.current) return;
        if (result.error) throw result.error;
        const nextRows = result.data ?? [];
        const nextTotal = result.count ?? 0;
        if (nextRows.length === 0 && nextTotal > 0 && page > 1) {
          setPage((current) => Math.max(1, current - 1));
          return;
        }
        setRows(nextRows);
        setTotal(nextTotal);
        setLoadError(null);
      })
      .catch((err) => {
        if (!isCurrent || requestId !== loadRequest.current) return;
        setRows([]);
        setTotal(0);
        setLoadError(
          toSafeUserError(
            err,
            "โหลดข้อมูลฝากขายไม่สำเร็จ กรุณาลองใหม่หลังเปิดใช้งานฐานข้อมูลรุ่นล่าสุด",
          ),
        );
      })
      .finally(() => {
        if (isCurrent && requestId === loadRequest.current) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direction, statusScope, deferredSearch, page, pageSize, reloadKey]);

  const refresh = () => {
    setIsLoading(true);
    setReloadKey((value) => value + 1);
    void onCountsChanged?.();
  };

  async function openCase(values: OpenValues) {
    try {
      await runOpenConsignment(supabase, direction, values);
    } catch (err) {
      toast.error(
        toSafeUserError(
          err,
          direction === "out"
            ? "ยังยืนยันผลฝากออกไม่ได้ กรุณารีเฟรชหน้าและตรวจว่า IMEI เป็นเครื่องซื้อขาดที่มีต้นทุน"
            : "ยังยืนยันผลรับฝากไม่ได้ กรุณารีเฟรชหน้าและตรวจ IMEI ที่อาจซ้ำกัน",
        ),
        { duration: Infinity },
      );
      return false;
    }
    toast.success("บันทึกการฝากเครื่องแล้ว");
    setPage(1);
    refresh();
    return true;
  }

  async function completeAction(values: ActionValues) {
    const caseId = selected?.row.id;
    if (!selected || !caseId) return false;
    try {
      await runConsignmentAction(supabase, caseId, selected.action, values);
    } catch (err) {
      toast.error(
        toSafeUserError(err, "ยังยืนยันผลไม่ได้ กรุณารีเฟรชสถานะก่อนลองอีกครั้ง"),
        { duration: Infinity },
      );
      return false;
    }
    toast.success("บันทึกรายการฝากขายแล้ว");
    refresh();
    return true;
  }

  const scopeTabs: SegmentedTabItem<StatusScope>[] = [
    { value: "all", label: "ทั้งหมด", testId: `consign-scope-all-${direction}` },
    { value: "pending", label: "ค้างอยู่", testId: `consign-scope-pending-${direction}` },
  ];

  return (
    <>
      <div className="ucom-toolbar">
        <SegmentedTabs
          items={scopeTabs}
          value={statusScope}
          onChange={(next) => {
            setStatusScope(next);
            setPage(1);
            setIsLoading(true);
          }}
          size="sm"
          ariaLabel="ตัวกรองสถานะฝากขาย"
        />
        <div className="relative ml-auto w-full md:w-80">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหา IMEI / รุ่น / คู่ค้า (ยิงบาร์โค้ดได้)"
            data-testid={`consign-search-${direction}`}
            className="!rounded-full pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {loadError && <ErrorPanel message={loadError} onRetry={refresh} />}

      {isLoading ? (
        <SkeletonRows cols={6} head={<ConsignTableHead />} />
      ) : rows.length > 0 ? (
        <ConsignmentsList
          rows={rows}
          onSelect={(row, action) => setSelected({ row, action })}
        />
      ) : (
        !loadError &&
        (search || statusScope === "pending" ? (
          <EmptyState
            title="ไม่พบรายการตามตัวกรอง"
            onClearFilter={() => {
              setSearch("");
              setStatusScope("all");
              setPage(1);
            }}
          />
        ) : (
          <EmptyState
            title={direction === "out" ? "ยังไม่มีเครื่องฝากออก" : "ยังไม่มีเครื่องฝากเข้า"}
            hint="กดปุ่มมุมขวาบนเพื่อเริ่มรายการแรก"
          />
        ))
      )}

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        label="รายการฝากขาย"
        testIdPrefix={`consign-pagination-${direction}`}
        onPageChange={(next) => {
          setPage(next);
          setIsLoading(true);
        }}
        onPageSizeChange={(nextSize) => {
          setPageSize(nextSize);
          setPage(1);
          setIsLoading(true);
        }}
      />

      {isOpenDialog && (
        <ConsignOpenDialog
          direction={direction}
          initialImei={initialImei}
          onClose={onOpenDialogClose}
          onSubmit={openCase}
        />
      )}
      {selected && (
        <ConsignActionDialog
          key={selected.row.id + selected.action}
          row={selected.row}
          action={selected.action}
          onClose={() => setSelected(null)}
          onSubmit={completeAction}
        />
      )}
    </>
  );
}
