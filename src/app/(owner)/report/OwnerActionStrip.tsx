"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";

type OwnerAttention = {
  pendingHandoverReviews: number;
  disputedHandovers: number;
  sfPendingCount: number;
  repairsReadyCount: number;
  lowStockCount: number;
  consignmentsPendingCount: number;
  supplierDueCount: number;
  supplierOverdueCount: number;
  isClosedToday: boolean;
};

type PillTone = "danger" | "warning" | "info";

type AttentionChip = {
  key: string;
  label: string;
  count?: number;
  href: string;
  tone: PillTone;
};

const PILL_CLASS: Record<PillTone, string> = {
  danger: "bg-danger-bg text-danger hover:bg-danger-bg/80",
  warning: "bg-warning-bg text-warning hover:bg-warning-bg/80",
  info: "bg-accent text-accent-foreground hover:bg-accent/80",
};

function parseAttention(raw: unknown): OwnerAttention | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    pendingHandoverReviews: Number(r.pendingHandoverReviews ?? 0) || 0,
    disputedHandovers: Number(r.disputedHandovers ?? 0) || 0,
    sfPendingCount: Number(r.sfPendingCount ?? 0) || 0,
    repairsReadyCount: Number(r.repairsReadyCount ?? 0) || 0,
    lowStockCount: Number(r.lowStockCount ?? 0) || 0,
    consignmentsPendingCount: Number(r.consignmentsPendingCount ?? 0) || 0,
    supplierDueCount: Number(r.supplierDueCount ?? 0) || 0,
    supplierOverdueCount: Number(r.supplierOverdueCount ?? 0) || 0,
    isClosedToday: Boolean(r.isClosedToday),
  };
}

export function OwnerActionStrip() {
  const [attention, setAttention] = useState<OwnerAttention | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const supabase = createClient();
    Promise.resolve(supabase.rpc("rpc_owner_attention"))
      .then(({ data, error }) => {
        if (!isCurrent || error) return;
        const parsed = parseAttention(data);
        if (parsed) setAttention(parsed);
      })
      .catch(() => {
        // Silently hide before DB migration (PGRST202) or transient failure.
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  if (!attention) return null;

  const chips: AttentionChip[] = [];
  if (attention.disputedHandovers > 0) {
    chips.push({ key: "disputed", label: "ยอดมีข้อโต้แย้ง", count: attention.disputedHandovers, href: "/cash", tone: "danger" });
  }
  if (attention.pendingHandoverReviews > 0) {
    chips.push({ key: "slips", label: "สลิปรอตรวจ", count: attention.pendingHandoverReviews, href: "/cash", tone: "warning" });
  }
  if (attention.supplierOverdueCount > 0) {
    chips.push({ key: "supplier-overdue", label: "บิลร้านเกินกำหนดจ่าย", count: attention.supplierOverdueCount, href: "/purchases?tab=accounts", tone: "danger" });
  }
  if (attention.supplierDueCount > 0) {
    chips.push({ key: "supplier-due", label: "บิลร้านครบกำหนดใน 3 วัน", count: attention.supplierDueCount, href: "/purchases?tab=accounts", tone: "warning" });
  }
  if (attention.sfPendingCount > 0) {
    chips.push({ key: "sf", label: "รอลงค่าคอม SF+", count: attention.sfPendingCount, href: "/consignments?tab=sf", tone: "info" });
  }
  if (attention.consignmentsPendingCount > 0) {
    chips.push({ key: "consignments", label: "ฝากขายค้างชำระ", count: attention.consignmentsPendingCount, href: "/consignments", tone: "warning" });
  }
  if (attention.repairsReadyCount > 0) {
    chips.push({ key: "repairs", label: "งานซ่อมรอรับ", count: attention.repairsReadyCount, href: "/repairs?status=ready", tone: "info" });
  }
  if (attention.lowStockCount > 0) {
    chips.push({ key: "low-stock", label: "สต็อกใกล้หมด", count: attention.lowStockCount, href: "/stock?filter=low", tone: "warning" });
  }
  if (!attention.isClosedToday) {
    chips.push({ key: "close-day", label: "ยังไม่ปิดร้านวันนี้", href: "/close-day", tone: "info" });
  }

  return (
    <Card size="sm" data-testid="owner-action-strip" aria-label="งานที่ต้องติดตามวันนี้">
      <CardContent className="flex flex-wrap items-center gap-2 py-0.5">
        <span className="mr-1 text-xs font-semibold text-muted-foreground">งานวันนี้</span>
        {chips.length === 0 ? (
          <Badge variant="success" data-testid="owner-action-all-clear" className="h-7 px-3 text-xs">
            งานค้างวันนี้เรียบร้อย
          </Badge>
        ) : (
          chips.map((chip) => (
            <Link
              key={chip.key}
              href={chip.href}
              data-testid={`owner-attention-${chip.key}`}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${PILL_CLASS[chip.tone]}`}
            >
              <span>{chip.label}</span>
              {chip.count !== undefined && (
                <span className="rounded-full bg-card/75 px-1.5 py-0.25 text-xs font-bold tabular-nums">
                  {chip.count.toLocaleString("th-TH")}
                </span>
              )}
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  );
}
