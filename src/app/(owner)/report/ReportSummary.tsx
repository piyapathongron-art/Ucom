"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { SkeletonPanel } from "@/app/_components/Skeleton";
import { InlineAlert, formatBaht } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import {
  SUMMARY_LIST_LIMIT,
  loadReportSummary,
  type ReportSummaryData,
} from "./summaryLoader";

const shortDate = (day: string | null) =>
  day ? new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short" }).format(new Date(`${day}T00:00:00`)) : "";

function Panel({
  title,
  aside,
  children,
  grow = false,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  grow?: boolean;
}) {
  return (
    <section className={`ucom-surface flex flex-col gap-4 border border-border-subtle p-5 ${grow ? "flex-1" : ""}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {aside && <div className="text-xs text-ink-muted">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function Bar({ share, isLead }: { share: number; isLead: boolean }) {
  return (
    <div className="h-2 w-full rounded-full bg-sunken">
      <div
        className={`h-full rounded-full ${isLead ? "bg-accent" : "bg-ink-faint"}`}
        style={{ width: `${Math.max(0, Math.min(100, share))}%` }}
      />
    </div>
  );
}

export function ReportSummary({ from, to }: { from: string; to: string }) {
  const supabase = createClient();
  const [summary, setSummary] = useState<ReportSummaryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isStale = false;
    loadReportSummary(supabase, from, to)
      .then((data) => {
        if (isStale) return;
        setSummary(data);
        setFailed(false);
      })
      .catch(() => {
        if (!isStale) setFailed(true);
      });
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, retryKey]);

  if (failed) {
    return (
      <InlineAlert
        tone="danger"
        testId="report-summary-error"
        onRetry={() => {
          setFailed(false);
          setSummary(null);
          setRetryKey((k) => k + 1);
        }}
      >
        โหลดสรุปไม่สำเร็จ
      </InlineAlert>
    );
  }
  if (!summary) {
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_400px]">
        <div className="flex flex-col gap-4">
          <SkeletonPanel lines={3} />
          <SkeletonPanel lines={5} />
        </div>
        <div className="flex flex-col gap-4">
          <SkeletonPanel lines={4} />
          <SkeletonPanel lines={4} />
        </div>
      </div>
    );
  }

  const channelTotal = summary.channels.reduce((s, c) => s + c.amount, 0);
  const maxQty = summary.top[0]?.qty ?? 0;

  return (
    <div data-testid="report-summary" className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_400px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="ยอดขายตามช่องทางรับเงิน">
          <div className="flex flex-col gap-2.5">
            {summary.channels.map((c, i) => {
              const share = channelTotal > 0 ? Math.round((c.amount / channelTotal) * 100) : 0;
              return (
                <div key={c.channel} data-testid={`report-channel-${c.channel}`} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[13px] font-semibold text-ink">
                    <span>{c.channel}</span>
                    <span className="num text-right">
                      {formatBaht(c.amount)} · {share}%
                    </span>
                  </div>
                  <Bar share={share} isLead={i === 0} />
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="สินค้าขายดี" grow>
          {summary.top.length === 0 ? (
            <p className="text-sm text-ink-muted">ยังไม่มีสินค้าขายในช่วงนี้</p>
          ) : (
            <div className="flex flex-col gap-3">
              {summary.top.map((p, i) => (
                <div key={p.name} className="flex items-center gap-3">
                  <span className="w-44 truncate text-[13px] font-medium text-ink" title={p.name}>
                    {p.name}
                  </span>
                  <Bar share={maxQty > 0 ? (p.qty / maxQty) * 100 : 0} isLead={i === 0} />
                  <span className="num w-16 shrink-0 text-right text-[13px] font-semibold text-ink">
                    {p.qty} ชิ้น
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Panel
          title="ค่าคอม SF+"
          aside={
            summary.pendingCount > 0 ? (
              <Link
                href="/consignments?tab=sf"
                data-testid="report-sf-pending-link"
                className="font-semibold text-accent underline underline-offset-4 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
              >
                {summary.pendingCount} เครื่องรอค่าคอม
              </Link>
            ) : undefined
          }
        >
          <div className="flex flex-col divide-y divide-border-subtle">
            {summary.sf.map((r) => (
              <div key={`${r.ref_id}-${r.day}`} className="flex items-center justify-between py-2.5 first:pt-0">
                <div className="flex flex-col">
                  <span className="text-[13px] font-semibold text-ink">
                    IMEI ···{(r.detail ?? "").slice(-4)}
                  </span>
                  <span className="text-[11.5px] text-ink-muted">รับเงินเข้า {shortDate(r.day)}</span>
                </div>
                <span className="num text-right text-[13.5px] font-bold text-success">
                  {formatBaht(r.sf_commission ?? 0)}
                </span>
              </div>
            ))}
            {summary.pending.map((p) => (
              <Link
                key={p.device_unit_id}
                href="/consignments?tab=sf"
                className="flex items-center justify-between rounded-control px-1.5 py-2.5 transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus first:pt-0"
              >
                <div className="flex flex-col">
                  <span className="text-[13px] font-semibold text-ink">
                    {p.model_name} · {(p.imei ?? "").slice(-4)}
                  </span>
                  <span className="text-[11.5px] text-ink-faint">ยังไม่ได้รับ · กดเพื่อลงค่าคอม</span>
                </div>
                <span className="text-[13.5px] font-bold text-warning">รอทราบ</span>
              </Link>
            ))}
            {summary.sf.length === 0 && summary.pending.length === 0 && (
              <p className="text-sm text-ink-muted">ไม่มีค่าคอมในช่วงนี้</p>
            )}
          </div>
        </Panel>

        <Panel
          title="งานซ่อมที่ปิดช่วงนี้"
          aside={summary.repairCount > SUMMARY_LIST_LIMIT ? `${summary.repairCount} งาน` : undefined}
          grow
        >
          <div className="flex flex-col divide-y divide-border-subtle">
            {summary.repairs.map((r) => {
              const profit = r.repair_profit ?? 0;
              return (
                <div key={r.ref_id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                  <span className="min-w-0 truncate text-[13px] text-ink">
                    {r.detail || r.label} — {(r.repair_revenue ?? 0) > 0 ? "ลูกค้ารับแล้ว" : "ลูกค้าทิ้ง"}
                  </span>
                  <span
                    className={`num shrink-0 text-right text-[13.5px] font-bold ${
                      profit < 0 ? "text-warning" : "text-success"
                    }`}
                  >
                    {formatBaht(profit, { signed: true })}
                  </span>
                </div>
              );
            })}
            {summary.repairs.length === 0 && (
              <p className="text-sm text-ink-muted">ไม่มีงานซ่อมที่ปิดในช่วงนี้</p>
            )}
          </div>
          <p className="mt-auto border-t border-dashed border-border-subtle pt-3 text-[11.5px] leading-4 text-ink-muted">
            กำไรงานซ่อมติดลบได้ — งานที่ลูกค้าทิ้งนับเป็นงานปิดแต่ไม่มีรายได้คู่กัน ไม่ใช่ข้อผิดพลาด
          </p>
        </Panel>
      </div>
    </div>
  );
}
