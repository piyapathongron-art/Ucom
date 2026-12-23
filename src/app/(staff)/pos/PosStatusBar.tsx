"use client";

import Link from "next/link";
import { Badge, Button } from "@/app/_components/ui";
import { isReceivingLocallyPaused } from "@/lib/cash/client";
import type { CashMeta } from "@/lib/cash/types";
import type { QueuedSale } from "./queue";

function formatDeviceShortLabel(deviceId: string): string {
  if (!deviceId) return "กำลังตรวจสอบ";
  return `POS-${deviceId.slice(0, 6).toUpperCase()}`;
}

export function PosStatusBar({
  cashMeta,
  deviceId,
  queue,
  isSyncing,
  isChangingReceiving,
  submitting,
  queueOpen,
  onToggleQueue,
  onChangeReceiving,
}: {
  cashMeta: CashMeta | null;
  deviceId: string;
  queue: QueuedSale[];
  isSyncing: boolean;
  isChangingReceiving: boolean;
  submitting: boolean;
  queueOpen: boolean;
  onToggleQueue: () => void;
  onChangeReceiving: (shouldPause: boolean) => void;
}) {
  const shortLabel = formatDeviceShortLabel(deviceId);
  const isMainDevice = Boolean(cashMeta?.epoch && cashMeta.receivingDevice === deviceId);
  const isPaused = Boolean(cashMeta && isReceivingLocallyPaused(cashMeta));
  const isPauseAcked = Boolean(
    cashMeta?.isReceivingPaused && cashMeta.ackVersion === cashMeta.version,
  );
  const rejectedCount = queue.filter((sale) => sale.lastError).length;

  return (
    <div
      data-testid="cash-pos-device"
      className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-4 text-xs"
    >
      <div className="flex min-w-0 items-center gap-2 overflow-hidden">
        <span className="num shrink-0 font-semibold text-ink">{shortLabel}</span>
        {cashMeta?.epoch ? (
          isMainDevice ? (
            <Badge
              tone={isPaused ? (isPauseAcked ? "warning" : "danger") : "success"}
              dot
            >
              {isPaused
                ? isPauseAcked
                  ? "หยุดรับเงินแล้ว"
                  : "หยุดชั่วคราว (รอยืนยัน)"
                : "กำลังรับเงิน"}
            </Badge>
          ) : (
            <Badge tone="warning" dot>
              ไม่ใช่เครื่องรับเงินหลัก
            </Badge>
          )
        ) : (
          <span className="hidden truncate text-ink-muted sm:inline">
            ออกบิลเมื่อเชื่อมต่อระบบ
          </span>
        )}

        {isMainDevice && (
          <div className="hidden items-center gap-1.5 lg:flex">
            <Button
              variant="secondary"
              size="sm"
              data-testid="cash-pos-pause"
              disabled={isChangingReceiving || submitting || isSyncing}
              onClick={() => onChangeReceiving(true)}
              className="!min-h-8 !px-3 !py-1"
            >
              {isPaused ? "ยืนยันหยุดและยอดล่าสุด" : "หยุดรับเงิน"}
            </Button>
            {isPaused && (
              <Button
                variant="primary"
                size="sm"
                data-testid="cash-pos-resume"
                disabled={isChangingReceiving || submitting || isSyncing}
                onClick={() => onChangeReceiving(false)}
                className="!min-h-8 !px-3 !py-1"
              >
                กลับมารับเงิน
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/consignments?tab=in"
          className="hidden items-center gap-1 rounded-full border border-border-control bg-sunken px-3 py-1 text-xs font-semibold text-ink-muted transition-colors hover:border-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus sm:inline-flex"
        >
          เครื่องฝากเข้า →
        </Link>

        <button
          type="button"
          onClick={onToggleQueue}
          aria-expanded={queueOpen}
          data-testid="pos-queue-toggle"
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
            rejectedCount > 0
              ? "border-danger/45 bg-danger-bg text-danger"
              : queue.length > 0
                ? "border-warning/40 bg-warning-bg text-warning"
                : "border-border-subtle bg-sunken text-ink-muted hover:text-ink"
          }`}
        >
          <span>คิวค้าง</span>
          <span className="num font-bold">{queue.length}</span>
          {isSyncing && <span className="text-[11px]">(กำลังส่ง)</span>}
        </button>
      </div>
    </div>
  );
}
