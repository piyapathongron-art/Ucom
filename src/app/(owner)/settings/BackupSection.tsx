"use client";

import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { PageSection } from "@/app/_components/PageFrame";
import { Badge, Button, InlineAlert } from "@/app/_components/ui";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { todayInBangkok } from "../report/types";

const LAST_BACKUP_STORAGE_KEY = "ucom-last-backup-at";

// Ordered fallback table list when rpc_export_backup() is not yet deployed.
const FALLBACK_EXPORT_TABLES = [
  { table: "categories", orderBy: "id" },
  { table: "products", orderBy: "id" },
  { table: "device_units", orderBy: "id" },
  { table: "sf_orders", orderBy: "id" },
  { table: "sales", orderBy: "id" },
  { table: "sale_items", orderBy: "id" },
  { table: "repair_jobs", orderBy: "id" },
  { table: "expenses", orderBy: "id" },
  { table: "shop_income", orderBy: "id" },
  { table: "day_closings", orderBy: "id" },
  { table: "sf_commission_receipts", orderBy: "id" },
  { table: "consignments", orderBy: "id" },
  { table: "topup_carriers", orderBy: "id" },
  { table: "topup_wallet_entries", orderBy: "id" },
  { table: "topup_wallet_openings", orderBy: "carrier_id" },
  { table: "profiles", orderBy: "id" },
] as const;

interface TableSummary {
  table: string;
  count: number;
}

const backupListeners = new Set<() => void>();

function subscribeLastBackup(listener: () => void): () => void {
  backupListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    backupListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getLastBackupSnapshot(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeLastBackup(iso: string) {
  try {
    window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // Ignore storage write errors in restricted browsers.
  }
  backupListeners.forEach((listener) => listener());
}

function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || /could not find the function|rpc_export_backup/i.test(error.message ?? "");
}

function formatBackupTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function parseRpcBackup(
  raw: unknown,
): { exportedAt: string; version: number; tables: Record<string, unknown[]> } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const tablesRaw = record.tables;
  if (!tablesRaw || typeof tablesRaw !== "object" || Array.isArray(tablesRaw)) return null;
  const tables: Record<string, unknown[]> = {};
  for (const [key, value] of Object.entries(tablesRaw as Record<string, unknown>)) {
    tables[key] = Array.isArray(value) ? value : [];
  }
  return {
    exportedAt: typeof record.exportedAt === "string" ? record.exportedAt : new Date().toISOString(),
    version: typeof record.version === "number" ? record.version : 2,
    tables,
  };
}

export function BackupSection({ onBusyChange }: { onBusyChange?: (busy: boolean) => void }) {
  const supabase = createClient();
  const [isExporting, setIsExporting] = useState(false);
  const [summary, setSummary] = useState<TableSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastBackupAt = useSyncExternalStore(
    subscribeLastBackup,
    getLastBackupSnapshot,
    () => null,
  );

  const handleExport = async () => {
    setIsExporting(true);
    onBusyChange?.(true);
    setError(null);
    setSummary(null);

    try {
      let exportedAt = new Date().toISOString();
      let version = 2;
      let tablesData: Record<string, unknown[]> = {};

      const rpc = await supabase.rpc("rpc_export_backup");
      if (!rpc.error) {
        const parsed = parseRpcBackup(rpc.data);
        if (!parsed) throw new Error("invalid backup payload");
        exportedAt = parsed.exportedAt;
        version = parsed.version;
        tablesData = parsed.tables;
      } else if (isMissingRpcError(rpc.error)) {
        version = 1;
        const PAGE = 1000;
        for (const { table, orderBy } of FALLBACK_EXPORT_TABLES) {
          const rows: unknown[] = [];
          for (let from = 0; ; from += PAGE) {
            const { data, error: fetchError } = await supabase
              .from(table)
              .select("*")
              .order(orderBy, { ascending: true })
              .range(from, from + PAGE - 1);
            if (fetchError) throw fetchError;
            rows.push(...(data ?? []));
            if ((data?.length ?? 0) < PAGE) break;
          }
          tablesData[table] = rows;
        }
      } else {
        throw rpc.error;
      }

      const summaryList: TableSummary[] = Object.entries(tablesData).map(([table, rows]) => ({
        table,
        count: rows.length,
      }));

      const payload = { exported_at: exportedAt, exportedAt, version, tables: tablesData };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ucom-backup-${todayInBangkok()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      writeLastBackup(exportedAt);
      setSummary(summaryList);
      toast.success("ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว");
    } catch (err) {
      setError(toSafeUserError(err, "เกิดข้อผิดพลาดในการส่งออกข้อมูลสำรอง"));
    } finally {
      setIsExporting(false);
      onBusyChange?.(false);
    }
  };

  return (
    <PageSection
      title="สำรองข้อมูล"
      description="ส่งออกข้อมูลการขาย สต๊อก รายงาน และบัญชีเงินสดทั้งหมดเป็นไฟล์เดียว ควรกดทุกครั้งหลังปิดร้าน"
      className="max-w-2xl"
    >
      <div className="ucom-surface space-y-4 border border-border-subtle p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variant="primary"
            data-testid="export-button"
            isLoading={isExporting}
            loadingLabel="กำลังรวบรวมข้อมูล..."
            onClick={() => void handleExport()}
          >
            ดาวน์โหลดไฟล์สำรอง
          </Button>
          <Badge
            tone={lastBackupAt ? "success" : "neutral"}
            dot={Boolean(lastBackupAt)}
            className="num"
          >
            {lastBackupAt
              ? `สำรองล่าสุด: ${formatBackupTime(lastBackupAt)}`
              : "ยังไม่เคยสำรองจากเครื่องนี้"}
          </Badge>
        </div>

        {error && (
          <InlineAlert tone="danger" testId="export-error" onRetry={() => void handleExport()}>
            {error}
          </InlineAlert>
        )}

        {summary && (
          <div
            data-testid="export-summary"
            className="space-y-2 rounded-control border border-border-subtle bg-sunken p-4 text-sm"
          >
            <p className="border-b border-border-subtle pb-2 font-semibold text-ink">
              สรุปจำนวนข้อมูลที่ส่งออก ({summary.length} ตาราง):
            </p>
            {summary.map((item) => (
              <div key={item.table} className="flex justify-between gap-4 text-ink-muted">
                <span className="font-mono text-xs">{item.table}</span>
                <span className="num text-right font-mono text-ink">
                  {item.count.toLocaleString("th-TH")} แถว
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </PageSection>
  );
}
