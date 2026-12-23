"use client";

import Link from "next/link";
import { Badge, Button, formatBaht } from "@/app/_components/ui";
import {
  REPAIR_STATUS_BADGE,
  REPAIR_STATUS_LABEL,
  type RepairRow,
  type RepairStatus,
} from "./types";
import { useRepairRowActions } from "./useRepairRowActions";
import { RepairRowCard } from "./RepairRowCard";

type RowActionProps = {
  cashActive: boolean;
  cashReady: boolean;
  onSetStatus: (id: string, status: string) => Promise<void>;
  onOpenPartCost: (row: RepairRow) => void;
  onOpenEdit: (row: RepairRow) => void;
  onOpenClose: (row: RepairRow) => void;
  onOpenAbandon: (row: RepairRow) => void;
};

function Row({
  row,
  cashActive,
  cashReady,
  onSetStatus,
  onOpenPartCost,
  onOpenEdit,
  onOpenClose,
  onOpenAbandon,
}: { row: RepairRow } & RowActionProps) {
  const {
    settingStatus,
    receivedAtStr,
    isInSteps,
    nextStep,
    prevStep,
    handleSetStatus,
  } = useRepairRowActions({ row, onSetStatus });

  const cleanTel = row.customer_phone?.replace(/[^\d+]/g, "") ?? "";

  return (
    <tr className="border-b border-border bg-surface" data-testid={`repair-row-${row.id}`}>
      <td className="text-sm text-ink-muted whitespace-nowrap">{receivedAtStr}</td>
      <td>
        <div data-testid={`repair-customer-${row.id}`}>
          <div className="text-sm font-medium text-ink">{row.customer_name}</div>
          {row.customer_phone && (
            <a
              href={`tel:${cleanTel}`}
              className="text-xs text-accent underline-offset-2 hover:underline"
            >
              {row.customer_phone}
            </a>
          )}
        </div>
      </td>
      <td>
        <div className="text-sm text-ink">{row.device_desc}</div>
        {row.symptom && <div className="text-xs text-ink-muted">{row.symptom}</div>}
      </td>
      <td className="num text-right text-sm font-semibold text-ink whitespace-nowrap">
        {row.quoted_price != null ? formatBaht(row.quoted_price) : "—"}
      </td>
      <td>
        <div className="flex flex-col items-start gap-1.5">
          <span data-testid={`repair-status-${row.id}`}>
            <Badge tone={REPAIR_STATUS_BADGE[row.status]} dot>
              {REPAIR_STATUS_LABEL[row.status]}
            </Badge>
          </span>
          {isInSteps && (
            <div className="flex flex-wrap gap-1">
              {prevStep && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleSetStatus(prevStep)}
                  disabled={settingStatus}
                  data-testid={`repair-status-back-${row.id}`}
                >
                  ย้อนกลับ
                </Button>
              )}
              {nextStep && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void handleSetStatus(nextStep)}
                  disabled={settingStatus}
                  data-testid={`repair-status-forward-${row.id}`}
                >
                  {REPAIR_STATUS_LABEL[nextStep as RepairStatus]}
                </Button>
              )}
            </div>
          )}
        </div>
      </td>
      <td>
        {row.status !== "collected" && (
          <div className="flex flex-col items-start gap-1">
            {row.part_paid_at ? (
              <div data-testid={`repair-part-paid-${row.id}`} className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <Badge tone="success">กรอกแล้ว</Badge>
                  <span className="text-xs text-ink-muted">
                    {new Date(row.part_paid_at).toLocaleDateString("th-TH", {
                      dateStyle: "short",
                    })}
                  </span>
                </div>
                {cashActive ? (
                  <Link
                    href={`/cash?correct=repair_jobs:${row.id}`}
                    className="inline-block text-xs font-medium text-accent underline"
                  >
                    ให้เจ้าของแก้ไขพร้อมเหตุผล
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onOpenPartCost(row)}
                    data-testid={`repair-part-cost-edit-${row.id}`}
                  >
                    แก้ไข
                  </Button>
                )}
              </div>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={!cashReady}
                onClick={() => onOpenPartCost(row)}
                data-testid={`repair-part-cost-open-${row.id}`}
              >
                + กรอกต้นทุน
              </Button>
            )}
          </div>
        )}
      </td>
      <td>
        {isInSteps && (
          <div className="flex flex-col items-start gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant={row.status === "ready" ? "primary" : "secondary"}
                onClick={() => onOpenClose(row)}
                data-testid={`repair-close-${row.id}`}
              >
                ปิดงาน/ออกบิล
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onOpenEdit(row)}
                data-testid={`repair-edit-${row.id}`}
              >
                แก้ไขข้อมูล
              </Button>
            </div>
            <Button
              size="sm"
              variant="ghost-danger"
              onClick={() => onOpenAbandon(row)}
              data-testid={`repair-abandon-${row.id}`}
            >
              ลูกค้าทิ้ง
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}

export function RepairTableHead() {
  return (
    <thead>
      <tr>
        <th>วันที่รับ</th>
        <th>ลูกค้า</th>
        <th>เครื่อง/อาการ</th>
        <th className="text-right">ราคาที่ตกลง</th>
        <th>สถานะ</th>
        <th>ต้นทุนอะไหล่</th>
        <th>จัดการ</th>
      </tr>
    </thead>
  );
}

export function RepairTable({
  rows,
  cashActive,
  cashReady,
  onSetStatus,
  onOpenPartCost,
  onOpenEdit,
  onOpenClose,
  onOpenAbandon,
}: { rows: RepairRow[] } & RowActionProps) {
  return (
    <>
      <div className="ucom-table-wrap hidden md:block">
        <table className="ucom-table">
          <RepairTableHead />
          <tbody>
            {rows.map((row) => (
              <Row
                key={row.id}
                row={row}
                cashActive={cashActive}
                cashReady={cashReady}
                onSetStatus={onSetStatus}
                onOpenPartCost={onOpenPartCost}
                onOpenEdit={onOpenEdit}
                onOpenClose={onOpenClose}
                onOpenAbandon={onOpenAbandon}
              />
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => (
          <RepairRowCard
            key={row.id}
            row={row}
            cashActive={cashActive}
            cashReady={cashReady}
            onSetStatus={onSetStatus}
            onOpenPartCost={onOpenPartCost}
            onOpenEdit={onOpenEdit}
            onOpenClose={onOpenClose}
            onOpenAbandon={onOpenAbandon}
          />
        ))}
      </div>
    </>
  );
}
