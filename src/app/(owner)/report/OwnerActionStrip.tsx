"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, type BadgeTone } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";

type OwnerAttention = {
  pendingHandoverReviews: number;
  disputedHandovers: number;
  sfPendingCount: number;
  repairsReadyCount: number;
  lowStockCount: number;
  consignmentsPendingCount: number;
  isClosedToday: boolean;
};

type ActionItem = {
  key: string;
  label: string;
  href: string;
  badgeText: string;
  tone: BadgeTone;
};

function asCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

function parseAttention(raw: unknown): OwnerAttention | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  return {
    pendingHandoverReviews: asCount(record.pendingHandoverReviews),
    disputedHandovers: asCount(record.disputedHandovers),
    sfPendingCount: asCount(record.sfPendingCount),
    repairsReadyCount: asCount(record.repairsReadyCount),
    lowStockCount: asCount(record.lowStockCount),
    consignmentsPendingCount: asCount(record.consignmentsPendingCount),
    isClosedToday: record.isClosedToday === true,
  };
}

const PILL_TONE: Record<BadgeTone, string> = {
  danger: "border-danger/40 bg-danger-bg/60 hover:border-danger",
  warning: "border-warning/35 bg-warning-bg/60 hover:border-warning",
  info: "border-info/35 bg-info-bg/60 hover:border-info",
  success: "border-success/35 bg-success-bg/60 hover:border-success",
  accent: "border-accent/45 bg-surface-elevated hover:border-accent",
  neutral: "border-border-control bg-surface-elevated hover:border-ink-muted",
};

export function OwnerActionStrip() {
  const supabase = createClient();
  const [attention, setAttention] = useState<OwnerAttention | null>(null);

  useEffect(() => {
    let isStale = false;
    supabase
      .rpc("rpc_owner_attention")
      .then(
        ({ data, error }) => {
          if (isStale || error) return;
          const parsed = parseAttention(data);
          if (parsed) setAttention(parsed);
        },
        () => {
          // Gracefully hide the strip if the RPC is not yet deployed or unreachable.
        },
      );
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!attention) return null;

  const items: ActionItem[] = [];
  if (attention.disputedHandovers > 0) {
    items.push({
      key: "disputed-handovers",
      label: "ยอดมีข้อโต้แย้ง",
      href: "/cash",
      badgeText: `${attention.disputedHandovers}`,
      tone: "danger",
    });
  }
  if (attention.pendingHandoverReviews > 0) {
    items.push({
      key: "pending-handovers",
      label: "สลิปรอตรวจ",
      href: "/cash",
      badgeText: `${attention.pendingHandoverReviews}`,
      tone: "warning",
    });
  }
  if (attention.sfPendingCount > 0) {
    items.push({
      key: "sf-pending",
      label: "รอลงค่าคอม SF+",
      href: "/consignments?tab=sf",
      badgeText: `${attention.sfPendingCount}`,
      tone: "info",
    });
  }
  if (attention.consignmentsPendingCount > 0) {
    items.push({
      key: "consignments-pending",
      label: "ฝากขายค้างชำระ",
      href: "/consignments",
      badgeText: `${attention.consignmentsPendingCount}`,
      tone: "warning",
    });
  }
  if (attention.repairsReadyCount > 0) {
    items.push({
      key: "repairs-ready",
      label: "งานซ่อมรอรับ",
      href: "/repairs?status=ready",
      badgeText: `${attention.repairsReadyCount}`,
      tone: "info",
    });
  }
  if (attention.lowStockCount > 0) {
    items.push({
      key: "low-stock",
      label: "สต็อกใกล้หมด",
      href: "/stock?filter=low",
      badgeText: `${attention.lowStockCount}`,
      tone: "warning",
    });
  }
  if (!attention.isClosedToday) {
    items.push({
      key: "close-day",
      label: "ปิดร้านวันนี้",
      href: "/close-day",
      badgeText: "ยังไม่ปิด",
      tone: "accent",
    });
  }

  if (items.length === 0) {
    return (
      <div
        data-testid="owner-action-strip"
        className="flex items-center justify-between gap-3 rounded-card border border-success/30 bg-success-bg/50 px-4 py-2.5"
      >
        <Badge tone="success" dot>
          งานค้างวันนี้เรียบร้อย
        </Badge>
        <span className="text-xs text-ink-muted">ปิดร้านและตรวจรายการประจำวันครบแล้ว</span>
      </div>
    );
  }

  return (
    <section
      aria-label="งานประจำวันที่ต้องติดตาม"
      data-testid="owner-action-strip"
      className="ucom-surface border border-border-subtle p-3.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="px-1.5 text-xs font-semibold text-ink-muted">ต้องติดตามวันนี้</span>
        {items.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            data-testid={`owner-action-${item.key}`}
            className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${PILL_TONE[item.tone]}`}
          >
            <span>{item.label}</span>
            <Badge tone={item.tone} className="num px-2 py-0 text-[11px]">
              {item.badgeText}
            </Badge>
          </Link>
        ))}
      </div>
    </section>
  );
}
