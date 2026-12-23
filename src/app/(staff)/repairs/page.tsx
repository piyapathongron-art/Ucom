"use client";

import { useState } from "react";
import { PageFrame } from "@/app/_components/PageFrame";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Button, Input, SegmentedTabs, type SegmentedTabItem } from "@/app/_components/ui";
import { IntakeForm } from "./IntakeForm";
import { RepairTable, RepairTableHead } from "./RepairTable";
import { RepairDialogs } from "./RepairDialogs";
import { useRepairsData } from "./useRepairsData";
import type { RepairFilter, RepairRow } from "./types";

export default function RepairsPage() {
  const d = useRepairsData();
  const [isIntakeOpen, setIsIntakeOpen] = useState(false);
  const [activePartJob, setActivePartJob] = useState<RepairRow | null>(null);
  const [activeEditJob, setActiveEditJob] = useState<RepairRow | null>(null);
  const [activeCloseJob, setActiveCloseJob] = useState<RepairRow | null>(null);
  const [activeAbandonJob, setActiveAbandonJob] = useState<RepairRow | null>(null);

  const filterTabs: SegmentedTabItem<RepairFilter>[] = [
    { value: "open", label: "เปิดอยู่", badge: d.counts.open, testId: "filter-open" },
    { value: "ready", label: "รอรับเครื่อง", badge: d.counts.ready, testId: "filter-ready" },
    { value: "collected", label: "รับแล้ว", badge: d.counts.collected, testId: "filter-collected" },
    { value: "abandoned", label: "ลูกค้าทิ้ง", badge: d.counts.abandoned, testId: "filter-abandoned" },
    { value: "all", label: "ทั้งหมด", badge: d.counts.all, testId: "filter-all" },
  ];

  return (
    <PageFrame
      page="repairs"
      title="งานซ่อม"
      description={`${d.total.toLocaleString("th-TH")} งานตามตัวกรองปัจจุบัน`}
      actions={
        <Button
          variant="primary"
          onClick={() => setIsIntakeOpen(true)}
          data-testid="open-intake-form"
        >
          + รับงานซ่อมใหม่
        </Button>
      }
    >
      {d.error && <ErrorPanel message={d.error} onRetry={d.reload} />}

      <IntakeForm open={isIntakeOpen} onClose={() => setIsIntakeOpen(false)} onSave={d.createJob} />

      <div className="ucom-toolbar">
        <SegmentedTabs
          items={filterTabs}
          value={d.statusFilter}
          onChange={(next) => {
            d.setStatusFilter(next);
            d.setPage(1);
          }}
          ariaLabel="ตัวกรองสถานะงานซ่อม"
        />
        <div className="relative ml-auto w-full md:w-80">
          <Input
            value={d.search}
            onChange={(e) => {
              d.setSearch(e.target.value);
              d.setPage(1);
            }}
            placeholder="ค้นหาชื่อ/เครื่อง/เบอร์"
            data-testid="repair-search"
            className="!rounded-full pr-9"
          />
          {d.search && (
            <button
              type="button"
              onClick={() => {
                d.setSearch("");
                d.setPage(1);
              }}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {d.isLoading && d.rows.length === 0 ? (
        <SkeletonRows cols={7} head={<RepairTableHead />} />
      ) : d.rows.length > 0 ? (
        <RepairTable
          rows={d.rows}
          cashActive={d.cash.isActive}
          cashReady={d.cash.isReady}
          onSetStatus={d.setStatus}
          onOpenPartCost={setActivePartJob}
          onOpenEdit={setActiveEditJob}
          onOpenClose={setActiveCloseJob}
          onOpenAbandon={setActiveAbandonJob}
        />
      ) : (
        !d.error &&
        (d.statusFilter === "open" && !d.search ? (
          <EmptyState
            title="ยังไม่มีงานซ่อมที่เปิดอยู่"
            hint="กด “รับงานซ่อมใหม่” เพื่อเริ่มรับงาน"
          />
        ) : (
          <EmptyState
            title="ไม่พบงานตามตัวกรอง"
            onClearFilter={() => {
              d.setSearch("");
              d.setStatusFilter("open");
              d.setPage(1);
            }}
          />
        ))
      )}

      <PaginationControls
        page={d.page}
        pageSize={d.pageSize}
        total={d.total}
        isLoading={d.isLoading}
        label="งานซ่อม"
        testIdPrefix="repairs-pagination"
        onPageChange={d.setPage}
        onPageSizeChange={(value) => {
          d.setPageSize(value);
          d.setPage(1);
        }}
      />

      <p className="ucom-info">
        “ลูกค้าทิ้ง” คือการตัดงานทิ้ง ไม่ใช่การยกเลิกงาน — แถวจะไม่ถูกลบและกดกลับไปสถานะอื่นไม่ได้
      </p>

      <RepairDialogs
        activeCloseJob={activeCloseJob}
        activeAbandonJob={activeAbandonJob}
        activePartJob={activePartJob}
        activeEditJob={activeEditJob}
        cashActive={d.cash.isActive}
        cashReady={d.cash.isReady}
        onCloseClose={() => setActiveCloseJob(null)}
        onCloseAbandon={() => setActiveAbandonJob(null)}
        onClosePart={() => setActivePartJob(null)}
        onCloseEdit={() => setActiveEditJob(null)}
        onCloseJob={d.closeJob}
        onAbandon={(id) => d.setStatus(id, "abandoned")}
        onSetPartCost={d.setPartCost}
        onUpdateJob={d.updateJob}
      />
    </PageFrame>
  );
}
