"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/app/_components/EmptyState";
import { LedgerAddDialog } from "@/app/_components/LedgerAddDialog";
import { PageFrame } from "@/app/_components/PageFrame";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { Button, InlineAlert, SegmentedTabs, StatCard, formatBaht } from "@/app/_components/ui";
import { LedgerRows, LedgerTableHead } from "./LedgerRows";
import { useLedgerPage, type LedgerTab } from "./useLedgerPage";

export default function LedgerPage() {
  const l = useLedgerPage();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const isExpense = l.tab === "expense";
  const methodLabel = isExpense ? "จ่ายจาก" : "รับเข้า";
  const total = isExpense ? l.expenseTotal : l.incomeTotal;
  const otherTotal = isExpense ? l.incomeTotal : l.expenseTotal;
  const net = l.incomeTotal - l.expenseTotal;
  const isFiltered = l.search !== "";
  const filterCls = "ucom-field px-3.5 py-2 text-sm";

  const tabs: readonly { value: LedgerTab; label: string; badge: number; testId: string }[] = [
    { value: "expense", label: "รายจ่าย", badge: l.expenseCount, testId: "ledger-tab-expense" },
    { value: "income", label: "รายรับนอกบิล", badge: l.incomeCount, testId: "ledger-tab-income" },
  ];

  return (
    <PageFrame
      page="expenses"
      title="รายรับ–รายจ่ายนอกบิล"
      description="เฉพาะรายการที่ไม่ผ่านบิลขาย — ยอดขายไม่รวมอยู่ในหน้านี้"
      dataLoading={l.isLoading}
      actions={
        <>
          <Link
            href="/close-day"
            className="ucom-secondary inline-flex min-h-10 items-center px-5 py-2.5"
          >
            ไปหน้าปิดร้าน
          </Link>
          <Button variant="primary" onClick={() => setIsAddOpen(true)} data-testid="open-ledger-add">
            + {isExpense ? "บันทึกรายจ่าย" : "บันทึกรายรับ"}
          </Button>
        </>
      }
    >
      {l.error && (
        <InlineAlert tone="danger" testId="expenses-error" onRetry={l.reload}>
          {l.error}
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          testId="expense-total"
          label={isExpense ? "รวมรายจ่าย" : "รวมรายรับนอกบิล"}
          value={formatBaht(total, { decimals: true })}
          subtext={`${(isExpense ? l.expenseCount : l.incomeCount).toLocaleString("th-TH")} รายการ`}
        />
        <StatCard
          label={isExpense ? "รวมรายรับนอกบิล" : "รวมรายจ่าย"}
          value={formatBaht(otherTotal, { decimals: true })}
          subtext={`${(isExpense ? l.incomeCount : l.expenseCount).toLocaleString("th-TH")} รายการ`}
        />
        <StatCard
          testId="ledger-net"
          label="สุทธิ (รับ − จ่าย)"
          value={formatBaht(net, { decimals: true })}
          valueClassName={net < 0 ? "text-danger" : "text-success"}
          subtext="ตามช่วงวันที่และคำค้นหาที่เลือก"
        />
      </div>

      <div className="ucom-toolbar">
        <SegmentedTabs
          ariaLabel="ประเภทรายการนอกบิล"
          items={tabs}
          value={l.tab}
          onChange={l.setTab}
        />
        <label className="flex items-center gap-2 text-xs text-ink-muted">
          ตั้งแต่
          <input
            type="date"
            value={l.filterFrom}
            onChange={(e) => {
              l.setFilterFrom(e.target.value);
              l.setPage(1);
            }}
            data-testid="expense-filter-from"
            className={filterCls}
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-ink-muted">
          ถึง
          <input
            type="date"
            value={l.filterTo}
            onChange={(e) => {
              l.setFilterTo(e.target.value);
              l.setPage(1);
            }}
            data-testid="expense-filter-to"
            className={filterCls}
          />
        </label>
        <input
          value={l.search}
          onChange={(e) => {
            l.setSearch(e.target.value);
            l.setPage(1);
          }}
          data-testid="expense-filter-search"
          placeholder="ค้นหาชื่อรายการ"
          className={`${filterCls} ml-auto w-full md:w-72`}
        />
      </div>

      {l.isLoading && l.rows.length === 0 ? (
        <SkeletonRows cols={5} head={<LedgerTableHead methodLabel={methodLabel} />} />
      ) : l.rows.length > 0 ? (
        <LedgerRows
          rows={l.rows}
          tab={l.tab}
          methodLabel={methodLabel}
          isCashActive={l.cash.isActive}
          isCashReady={l.cash.isReady}
          deleteConfirmId={l.deleteConfirmId}
          onRequestDelete={l.setDeleteConfirmId}
          onConfirmDelete={(id) => void l.deleteEntry(id)}
          onCancelDelete={() => l.setDeleteConfirmId(null)}
        />
      ) : (
        !l.error &&
        (isFiltered ? (
          <EmptyState
            title="ไม่พบรายการตามตัวกรอง"
            onClearFilter={() => {
              l.setSearch("");
              l.setPage(1);
            }}
          />
        ) : (
          <EmptyState
            title={isExpense ? "ไม่มีรายจ่ายในช่วงนี้" : "ไม่มีรายรับนอกบิลในช่วงนี้"}
            hint="กดปุ่มมุมขวาบนเพื่อบันทึกรายการ"
          />
        ))
      )}

      <PaginationControls
        page={l.page}
        pageSize={l.pageSize}
        total={l.totalCount}
        isLoading={l.isLoading}
        label={isExpense ? "รายจ่าย" : "รายรับ"}
        testIdPrefix="expense-pagination"
        onPageChange={l.setPage}
        onPageSizeChange={(v) => {
          l.setPageSize(v);
          l.setPage(1);
        }}
      />

      {isAddOpen && (
        <LedgerAddDialog
          kind={l.tab}
          withDate={isExpense}
          defaultDate={l.today}
          testIdPrefix={isExpense ? "expense" : "income"}
          onClose={() => setIsAddOpen(false)}
          onSubmit={l.addEntry}
        />
      )}
    </PageFrame>
  );
}
