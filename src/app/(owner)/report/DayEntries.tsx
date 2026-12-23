"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { Badge, Button, InlineAlert, Input, Select, formatBaht } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { SaleLines } from "./SaleLines";
import { KIND_LABEL, entryProfit, entryRevenue, type ReportEntry } from "./types";

export { SaleLines };

function timeInBangkok(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function DayEntries({ day }: { day: string }) {
  const supabase = createClient();
  const [entries, setEntries] = useState<ReportEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openSale, setOpenSale] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [kindFilter, setKindFilter] = useState("all");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [isLoading, setIsLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isStale = false;
    const { from, to } = pageRange(page, pageSize);
    Promise.resolve().then(() => {
      if (isStale) return;
      setIsLoading(true);
      setFailed(false);
      let query = supabase
        .from("v_report_entries")
        .select("*", { count: "exact" })
        .eq("day", day);
      if (kindFilter !== "all") query = query.eq("kind", kindFilter);
      const searchFilter = orIlike(["label", "detail"], deferredSearch);
      if (searchFilter) query = query.or(searchFilter);
      return query
        .order("occurred_at", { ascending: true })
        .order("ref_id", { ascending: true })
        .order("kind", { ascending: true })
        .order("label", { ascending: true })
        .order("detail", { ascending: true })
        .range(from, to)
        .then(
          ({ data, count, error }) => {
            if (isStale) return;
            if (error) {
              setFailed(true);
              setEntries([]);
            } else {
              setFailed(false);
              setEntries(data ?? []);
              setTotal(count ?? data?.length ?? 0);
            }
            setIsLoading(false);
          },
          () => {
            if (isStale) return;
            setFailed(true);
            setEntries([]);
            setIsLoading(false);
          },
        );
    });
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, page, pageSize, kindFilter, deferredSearch, retryKey]);

  if (failed) {
    return (
      <div className="px-4 py-3">
        <InlineAlert
          tone="danger"
          testId="entries-error"
          onRetry={() => setRetryKey((value) => value + 1)}
        >
          โหลดรายละเอียดไม่สำเร็จ
        </InlineAlert>
      </div>
    );
  }
  if (isLoading || !entries) {
    return (
      <div className="px-4 py-3">
        <SkeletonRows cols={4} rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-3 px-4 py-3">
      <DetailFilters
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        kindFilter={kindFilter}
        onKindChange={(value) => {
          setKindFilter(value);
          setPage(1);
        }}
      />

      {entries.length === 0 ? (
        <p className="text-sm text-ink-muted">ไม่มีรายการในวันนี้</p>
      ) : (
        <table
          data-testid={`day-entries-${day}`}
          className="w-full text-left text-sm whitespace-nowrap"
        >
          <tbody>
            {entries.map((entry) => {
              const isSale = entry.kind === "sale" && Boolean(entry.ref_id);
              const isOpen = isSale && openSale === entry.ref_id;
              const profit = entryProfit(entry);
              return (
                <tr
                  key={`${entry.kind}-${entry.ref_id}-${entry.occurred_at}`}
                  className="border-b border-border-subtle"
                >
                  <td className="px-4 py-2 align-top" colSpan={7}>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="num text-ink-muted">
                        {timeInBangkok(entry.occurred_at)}
                      </span>
                      <Badge tone="neutral">
                        {KIND_LABEL[entry.kind ?? ""] ?? entry.kind}
                      </Badge>
                      <span className="font-medium text-ink">{entry.label}</span>
                      <span className="text-ink-muted">{entry.detail}</span>
                      <span className="num ml-auto text-right text-ink">
                        รายได้ {formatBaht(entryRevenue(entry))}
                      </span>
                      <span
                        data-testid="entry-profit"
                        className={`num w-32 text-right font-semibold ${
                          profit < 0 ? "text-danger" : "text-ink"
                        }`}
                      >
                        กำไร {formatBaht(profit)}
                      </span>
                      {isSale && entry.ref_id && (
                        <Button
                          variant="secondary"
                          size="sm"
                          data-testid={`open-sale-${entry.ref_id}`}
                          onClick={() => setOpenSale(isOpen ? null : entry.ref_id)}
                        >
                          {isOpen ? "ปิดรายการ" : "ดูรายการ"}
                        </Button>
                      )}
                    </div>
                    {isOpen && entry.ref_id && <SaleLines saleId={entry.ref_id} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        label="รายการรายวัน"
        testIdPrefix={`report-detail-${day}-pagination`}
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
      />
    </div>
  );
}

function DetailFilters({
  search,
  onSearchChange,
  kindFilter,
  onKindChange,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  kindFilter: string;
  onKindChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        data-testid="report-detail-search"
        placeholder="ค้นหารายการ"
        className="w-full md:w-64"
      />
      <Select
        value={kindFilter}
        onChange={(event) => onKindChange(event.target.value)}
        data-testid="report-detail-kind"
        className="w-auto"
      >
        <option value="all">ทุกประเภท</option>
        <option value="sale">ขาย</option>
        <option value="repair">ซ่อม</option>
        <option value="sf">SF+</option>
        <option value="expense">รายจ่าย</option>
      </Select>
    </div>
  );
}
