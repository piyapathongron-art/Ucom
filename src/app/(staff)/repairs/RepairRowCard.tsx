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

export function RepairRowCard({
  row,
  cashActive,
  cashReady,
  onSetStatus,
  onOpenPartCost,
  onOpenEdit,
  onOpenClose,
  onOpenAbandon,
}: {
  row: RepairRow;
  cashActive: boolean;
  cashReady: boolean;
  onSetStatus: (id: string, status: string) => Promise<void>;
  onOpenPartCost: (row: RepairRow) => void;
  onOpenEdit: (row: RepairRow) => void;
  onOpenClose: (row: RepairRow) => void;
  onOpenAbandon: (row: RepairRow) => void;
}) {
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
    <div className="ucom-surface space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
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
        <div className="text-xs text-ink-muted">{receivedAtStr}</div>
      </div>

      <div>
        <div className="text-sm text-ink">{row.device_desc}</div>
        {row.symptom && <div className="text-xs text-ink-muted">{row.symptom}</div>}
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-ink-muted">ราคาที่ตกลง</span>
        <span className="num font-semibold text-ink">
          {row.quoted_price != null ? formatBaht(row.quoted_price) : "—"}
        </span>
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone={REPAIR_STATUS_BADGE[row.status]} dot>
            {REPAIR_STATUS_LABEL[row.status]}
          </Badge>
          {isInSteps && (
            <div className="flex gap-1.5">
              {prevStep && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleSetStatus(prevStep)}
                  disabled={settingStatus}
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
                >
                  {REPAIR_STATUS_LABEL[nextStep as RepairStatus]}
                </Button>
              )}
            </div>
          )}
        </div>

        {row.status !== "collected" && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-semibold text-ink-muted">ต้นทุนอะไหล่</span>
            {row.part_paid_at ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success">กรอกแล้ว</Badge>
                <span className="text-xs text-ink-muted">
                  {new Date(row.part_paid_at).toLocaleDateString("th-TH", {
                    dateStyle: "short",
                  })}
                </span>
                {cashActive ? (
                  <Link
                    href={`/cash?correct=repair_jobs:${row.id}`}
                    className="text-xs font-medium text-accent underline"
                  >
                    แก้ไขพร้อมเหตุผล
                  </Link>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onOpenPartCost(row)}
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
              >
                + กรอกต้นทุน
              </Button>
            )}
          </div>
        )}
      </div>

      {isInSteps && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={row.status === "ready" ? "primary" : "secondary"}
              onClick={() => onOpenClose(row)}
            >
              ปิดงาน/ออกบิล
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOpenEdit(row)}
            >
              แก้ไขข้อมูล
            </Button>
          </div>
          <Button
            size="sm"
            variant="ghost-danger"
            onClick={() => onOpenAbandon(row)}
          >
            ลูกค้าทิ้ง
          </Button>
        </div>
      )}
    </div>
  );
}
