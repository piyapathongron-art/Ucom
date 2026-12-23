"use client";

import { useEffect, useState } from "react";
import { PageFrame } from "@/app/_components/PageFrame";
import { SkeletonKpiStrip, SkeletonRows } from "@/app/_components/Skeleton";
import {
  InlineAlert,
  SegmentedTabs,
  StatCard,
  formatBaht,
} from "@/app/_components/ui";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { DailyProfit } from "./DailyProfit";
import { OwnerActionStrip } from "./OwnerActionStrip";
import { ReportBills } from "./ReportBills";
import { ReportSummary } from "./ReportSummary";
import { ReportTable } from "./ReportTable";
import { changeText } from "./summary";
import {
  GROUPING_LABEL,
  previousRange,
  sumRows,
  todayInBangkok,
  weekStartOf,
  type Grouping,
  type ReportRow,
} from "./types";

export type ReportView = "summary" | "bills" | "drill";

const VIEW_TABS: readonly { value: ReportView; label: string; testId: string }[] = [
  { value: "summary", label: "สรุป", testId: "report-tab-summary" },
  { value: "bills", label: "รายการบิลทั้งหมด", testId: "report-tab-bills" },
  { value: "drill", label: "เจาะลึกรายวัน/เดือน/ปี", testId: "report-tab-drill" },
];

const toggleSegment = (isActive: boolean) =>
  `min-h-9 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
    isActive
      ? "bg-surface-elevated text-ink shadow-sm"
      : "text-ink-muted hover:text-ink"
  }`;

export function ReportClient({ initialView }: { initialView: ReportView }) {
  const supabase = createClient();
  const today = todayInBangkok();

  const [view, setView] = useState<ReportView>(initialView);
  const [from, setFrom] = useState(() => today);
  const [to, setTo] = useState(() => today);
  const [grouping, setGrouping] = useState<Grouping>("day");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [billCount, setBillCount] = useState(0);
  // sales revenue of the period just before the selected one, same length; null while unknown
  const [previousRevenue, setPreviousRevenue] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isStale = false;
    const previous = previousRange(from, to);
    Promise.all([
      supabase.from("v_daily_report").select("*").gte("day", from).lte("day", to),
      supabase
        .from("v_report_entries")
        .select("ref_id", { count: "exact", head: true })
        .eq("kind", "sale")
        .gte("day", from)
        .lte("day", to),
      supabase
        .from("v_daily_report")
        .select("sale_revenue")
        .gte("day", previous.from)
        .lte("day", previous.to),
    ]).then(
      ([report, bills, before]) => {
        if (isStale) return;
        if (report.error) {
          setError(toSafeUserError(report.error, "โหลดรายงานไม่สำเร็จ"));
          setRows([]);
        } else {
          setError(null);
          setRows((report.data as ReportRow[]) ?? []);
        }
        setBillCount(bills.count ?? 0);
        setPreviousRevenue(
          before.error ? null : sumRows((before.data ?? []) as ReportRow[]).sale_revenue,
        );
        setIsLoading(false);
      },
      () => {
        if (isStale) return;
        setError("โหลดรายงานไม่สำเร็จ");
        setRows([]);
        setIsLoading(false);
      },
    );
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, reloadKey]);

  const applyRange = (nextFrom: string, nextTo: string, nextGrouping?: Grouping) => {
    setIsLoading(true);
    setFrom(nextFrom);
    setTo(nextTo);
    if (nextGrouping) setGrouping(nextGrouping);
  };

  const pickView = (next: ReportView) => {
    setView(next);
    window.history.replaceState(null, "", next === "summary" ? "/report" : `/report?view=${next}`);
  };

  const quick: [string, string, string, string, Grouping][] = [
    ["today", "วันนี้", today, today, "day"],
    ["week", "สัปดาห์นี้", weekStartOf(today), today, "day"],
    ["month", "เดือนนี้", today.slice(0, 7) + "-01", today, "day"],
    ["year", "ปีนี้", today.slice(0, 4) + "-01-01", today, "month"],
  ];

  const s = sumRows(rows);
  const cards = [
    {
      key: "sale_revenue",
      label: "ยอดขาย",
      value: s.sale_revenue,
      sub: `${billCount.toLocaleString("th-TH")} บิล${billCount ? ` · เฉลี่ย ${formatBaht(Math.round(s.sale_revenue / billCount))} / บิล` : ""}`,
      change: changeText(s.sale_revenue, previousRevenue, from === to),
    },
    {
      key: "sale_profit",
      label: "กำไรขายเครื่อง + สินค้า",
      value: s.sale_profit + s.sf_commission,
      sub: `รวมค่าคอม SF+ ที่รับแล้ว ${formatBaht(s.sf_commission)}`,
    },
    {
      key: "repair_profit",
      label: "กำไรงานซ่อม",
      value: s.repair_profit,
      sub: `รายได้ซ่อม ${formatBaht(s.repair_revenue)}`,
    },
    {
      key: "net_profit",
      label: "กำไรสุทธิ",
      value: s.net_profit,
      sub: `หักค่าใช้จ่าย ${formatBaht(s.expense)}`,
    },
  ];

  return (
    <PageFrame
      page="report"
      title="รายงาน"
      description={new Intl.DateTimeFormat("th-TH", {
        dateStyle: "full",
        timeZone: "Asia/Bangkok",
      }).format(new Date())}
      dataLoading={isLoading}
      actions={
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border-subtle bg-sunken p-1">
          {quick.map(([key, label, qFrom, qTo, g]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyRange(qFrom, qTo, g)}
              data-testid={`quick-${key}`}
              aria-pressed={from === qFrom && to === qTo}
              className={toggleSegment(from === qFrom && to === qTo)}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <OwnerActionStrip />

      {error && (
        <InlineAlert
          tone="danger"
          onRetry={() => {
            setIsLoading(true);
            setReloadKey((value) => value + 1);
          }}
        >
          {error}
        </InlineAlert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          ariaLabel="มุมมองรายงาน"
          items={VIEW_TABS}
          value={view}
          onChange={pickView}
        />
        <label className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span>กำหนดช่วงวันที่เอง</span>
          <input
            type="date"
            value={from}
            onChange={(e) => applyRange(e.target.value, to)}
            data-testid="report-from"
            aria-label="ตั้งแต่วันที่"
            className="ucom-field px-3.5 py-1.5 text-sm"
          />
          <span aria-hidden="true">–</span>
          <input
            type="date"
            value={to}
            onChange={(e) => applyRange(from, e.target.value)}
            data-testid="report-to"
            aria-label="ถึงวันที่"
            className="ucom-field px-3.5 py-1.5 text-sm"
          />
        </label>
      </div>

      {isLoading ? (
        <SkeletonKpiStrip count={4} />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {cards.map((card) => (
            <StatCard
              key={card.key}
              testId={`card-${card.key}`}
              label={card.label}
              highlight={card.key === "net_profit"}
              value={formatBaht(card.value)}
              valueClassName={card.value < 0 ? "text-danger" : undefined}
              subtext={card.sub}
              badge={
                card.change ? (
                  <span
                    data-testid="card-sale_revenue-change"
                    className={`num shrink-0 text-xs font-semibold ${
                      card.change.isUp ? "text-success" : "text-danger"
                    }`}
                  >
                    {card.change.text}
                  </span>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      {isLoading ? (
        <SkeletonRows cols={6} rows={5} />
      ) : rows.length === 0 ? (
        <p data-testid="report-empty" className="ucom-info">
          ไม่มีข้อมูลในช่วงที่เลือก
        </p>
      ) : view === "summary" ? (
        <ReportSummary from={from} to={to} />
      ) : view === "bills" ? (
        <div className="space-y-4">
          <DailyProfit rows={rows} />
          <ReportBills from={from} to={to} />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="inline-flex w-fit flex-wrap items-center gap-1 rounded-full border border-border-subtle bg-sunken p-1">
            {(Object.entries(GROUPING_LABEL) as [Grouping, string][]).map(([g, label]) => (
              <button
                key={g}
                type="button"
                onClick={() => setGrouping(g)}
                data-testid={`group-${g}`}
                aria-pressed={grouping === g}
                className={toggleSegment(grouping === g)}
              >
                {label}
              </button>
            ))}
          </div>
          <ReportTable rows={rows} grouping={grouping} />
        </div>
      )}
    </PageFrame>
  );
}
