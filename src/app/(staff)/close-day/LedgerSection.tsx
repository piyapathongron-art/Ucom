"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/app/_components/EmptyState";
import {
  LEDGER_METHOD_LABEL,
  LedgerAddDialog,
  type LedgerKind,
  type LedgerValues,
} from "@/app/_components/LedgerAddDialog";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Button, formatBaht } from "@/app/_components/ui";
import { useCashMeta } from "@/lib/cash/useCashStatus";

export type CloseDayLedgerRow = {
  id: string;
  name: string;
  amount: number;
  method: string | null;
};

// Off-bill expense / income card of the close-day page. Add dialog is the shared one (no date: always today).
export default function LedgerSection({
  kind,
  rows,
  isToday,
  isOwner,
  deleteConfirmId,
  onSetDeleteConfirmId,
  onAdd,
  onDelete,
  page,
  pageSize,
  total,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: {
  kind: LedgerKind;
  rows: CloseDayLedgerRow[];
  isToday: boolean;
  isOwner: boolean;
  deleteConfirmId: string | null;
  onSetDeleteConfirmId: (id: string | null) => void;
  onAdd: (values: LedgerValues) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const cash = useCashMeta();
  const isExpense = kind === "expense";
  const prefix = `close-day-${kind}`;
  const sourceTable = isExpense ? "expenses" : "shop_income";

  function methodLabel(method: string | null) {
    if (cash.isActive && method === "cash") {
      return kind === "income" ? "เงินรอฝาก" : "เงินสด";
    }
    return method ? LEDGER_METHOD_LABEL[kind][method] ?? method : "—";
  }

  function renderAction(row: CloseDayLedgerRow) {
    if (cash.isActive) {
      return isOwner ? (
        <Link
          href={`/cash?correct=${sourceTable}:${row.id}`}
          data-testid={`${prefix}-correct-${row.id}`}
          className="text-xs font-semibold text-accent underline"
        >
          แก้ไขพร้อมเหตุผล
        </Link>
      ) : (
        <span className="text-xs text-ink-muted">ให้เจ้าของแก้ไข</span>
      );
    }
    if (!cash.isReady) {
      return <span className="text-xs text-ink-muted">ตรวจสถานะเงินสด</span>;
    }
    if (deleteConfirmId === row.id) {
      return (
        <>
          <Button
            size="sm"
            variant="danger"
            onClick={() => void onDelete(row.id)}
            data-testid={`${prefix}-delete-confirm-${row.id}`}
          >
            ยืนยันลบ
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onSetDeleteConfirmId(null)}>
            ยกเลิก
          </Button>
        </>
      );
    }
    return (
      <Button
        size="sm"
        variant="ghost-danger"
        onClick={() => onSetDeleteConfirmId(row.id)}
        data-testid={`${prefix}-delete-${row.id}`}
      >
        ลบ
      </Button>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-ink">
          {isExpense ? "รายจ่ายร้าน" : "รายรับนอกบิล"}
        </h2>
        <div className="flex items-center gap-2">
          {isOwner && (
            <Link
              href="/expenses"
              data-testid={`${prefix}-ledger-link`}
              className="text-xs font-semibold text-accent underline"
            >
              ดูทั้งหมดในหน้ารายรับ–รายจ่าย
            </Link>
          )}
          {isToday && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setIsAddOpen(true)}
              data-testid={`open-${prefix}-add`}
            >
              + {isExpense ? "บันทึกรายจ่าย" : "บันทึกรายรับ"}
            </Button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={isExpense ? "ไม่มีรายการรายจ่าย" : "ไม่มีรายการรายรับนอกบิล"} />
      ) : (
        <>
          <div className="ucom-table-wrap hidden md:block">
            <table className="ucom-table">
              <thead>
                <tr>
                  <th>รายการ</th>
                  <th className="text-right">จำนวนเงิน</th>
                  <th>{isExpense ? "จ่ายจาก" : "รับเข้า"}</th>
                  {isToday && <th className="text-right">จัดการ</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} data-testid={`${prefix}-row-${row.id}`}>
                    <td className="text-[13.5px] font-semibold text-ink">{row.name}</td>
                    <td className="num text-right text-[13.5px] font-semibold text-ink">
                      {formatBaht(row.amount)}
                    </td>
                    <td className="text-[13px] text-ink-muted">{methodLabel(row.method)}</td>
                    {isToday && (
                      <td>
                        <div className="flex items-center justify-end gap-2">
                          {renderAction(row)}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 md:hidden">
            {rows.map((row) => (
              <div key={row.id} className="ucom-surface space-y-2 p-3.5 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-ink">{row.name}</span>
                  <span className="num font-semibold text-ink">{formatBaht(row.amount)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-ink-muted">{methodLabel(row.method)}</span>
                  {isToday && (
                    <div className="flex items-center gap-2">{renderAction(row)}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        label={isExpense ? "รายจ่าย" : "รายรับนอกบิล"}
        testIdPrefix={`close-day-${isExpense ? "expenses" : "income"}-pagination`}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
      {isAddOpen && (
        <LedgerAddDialog
          kind={kind}
          withDate={false}
          defaultDate=""
          testIdPrefix={prefix}
          onClose={() => setIsAddOpen(false)}
          onSubmit={onAdd}
        />
      )}
    </section>
  );
}
