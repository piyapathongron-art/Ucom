"use client";

import Link from "next/link";
import { LEDGER_METHOD_LABEL } from "@/app/_components/LedgerAddDialog";
import { Badge, Button, formatBaht } from "@/app/_components/ui";
import type { LedgerRow, LedgerTab } from "./useLedgerPage";

export function LedgerTableHead({ methodLabel }: { methodLabel: string }) {
  return (
    <thead>
      <tr>
        <th>วันที่</th>
        <th>รายการ</th>
        <th>{methodLabel}</th>
        <th className="text-right">จำนวนเงิน</th>
        <th />
      </tr>
    </thead>
  );
}

function methodText(tab: LedgerTab, isCashActive: boolean, method: string | null): string {
  if (isCashActive && method === "cash") {
    return tab === "income" ? "เงินรอฝาก" : "เงินสด";
  }
  return method ? (LEDGER_METHOD_LABEL[tab][method] ?? method) : "-";
}

function RowActions({
  row,
  tab,
  isCashActive,
  isCashReady,
  isConfirming,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  testIdPrefix,
}: {
  row: LedgerRow;
  tab: LedgerTab;
  isCashActive: boolean;
  isCashReady: boolean;
  isConfirming: boolean;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  testIdPrefix: string;
}) {
  if (isCashActive) {
    const sourceTable = tab === "expense" ? "expenses" : "shop_income";
    return (
      <Link
        href={`/cash?correct=${sourceTable}:${row.id}`}
        data-testid={`${testIdPrefix}-correct-${row.id}`}
        className="text-xs font-semibold text-accent underline underline-offset-4 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
      >
        แก้ไขพร้อมเหตุผล
      </Link>
    );
  }
  if (!isCashReady) {
    return <span className="text-xs text-ink-muted">กำลังตรวจสถานะเงินสด</span>;
  }
  if (isConfirming) {
    return (
      <>
        <Button
          variant="danger"
          size="sm"
          onClick={onConfirmDelete}
          data-testid={`${testIdPrefix}-delete-confirm-${row.id}`}
        >
          ยืนยันลบ
        </Button>
        <Button variant="secondary" size="sm" onClick={onCancelDelete}>
          ยกเลิก
        </Button>
      </>
    );
  }
  return (
    <Button
      variant="danger"
      size="sm"
      onClick={onRequestDelete}
      data-testid={`${testIdPrefix}-delete-${row.id}`}
    >
      ลบ
    </Button>
  );
}

export function LedgerRows({
  rows,
  tab,
  methodLabel,
  isCashActive,
  isCashReady,
  deleteConfirmId,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  rows: LedgerRow[];
  tab: LedgerTab;
  methodLabel: string;
  isCashActive: boolean;
  isCashReady: boolean;
  deleteConfirmId: string | null;
  onRequestDelete: (id: string) => void;
  onConfirmDelete: (id: string) => void;
  onCancelDelete: () => void;
}) {
  return (
    <>
      {/* Mobile card layout (< md, ADR 0015) */}
      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <article
            key={row.id}
            data-testid={`expense-card-${row.id}`}
            className="ucom-surface space-y-3 border border-border-subtle p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">{row.name}</p>
                <p className="num mt-0.5 text-xs text-ink-muted">{row.day}</p>
              </div>
              <p className="num shrink-0 text-right text-base font-bold text-ink">
                {formatBaht(row.amount, { decimals: true })}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <Badge tone="neutral">
                {methodLabel}: {methodText(tab, isCashActive, row.method)}
              </Badge>
              <div className="flex items-center gap-2">
                <RowActions
                  row={row}
                  tab={tab}
                  isCashActive={isCashActive}
                  isCashReady={isCashReady}
                  isConfirming={deleteConfirmId === row.id}
                  onRequestDelete={() => onRequestDelete(row.id)}
                  onConfirmDelete={() => onConfirmDelete(row.id)}
                  onCancelDelete={onCancelDelete}
                  testIdPrefix="expense-card"
                />
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Desktop table (>= md) */}
      <div className="ucom-table-wrap hidden md:block">
        <table className="ucom-table">
          <LedgerTableHead methodLabel={methodLabel} />
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} data-testid={`expense-row-${row.id}`}>
                <td className="num text-[13px] text-ink-muted">{row.day}</td>
                <td className="text-[13.5px] font-semibold text-ink">{row.name}</td>
                <td className="text-[13px] text-ink-muted">
                  {methodText(tab, isCashActive, row.method)}
                </td>
                <td className="num text-right text-[13.5px] font-semibold text-ink">
                  {formatBaht(row.amount, { decimals: true })}
                </td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    <RowActions
                      row={row}
                      tab={tab}
                      isCashActive={isCashActive}
                      isCashReady={isCashReady}
                      isConfirming={deleteConfirmId === row.id}
                      onRequestDelete={() => onRequestDelete(row.id)}
                      onConfirmDelete={() => onConfirmDelete(row.id)}
                      onCancelDelete={onCancelDelete}
                      testIdPrefix="expense"
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
