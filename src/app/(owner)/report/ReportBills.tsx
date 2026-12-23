"use client";

import { Fragment, useEffect, useState, type KeyboardEvent } from "react";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { InlineAlert, formatBaht } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { pageRange } from "@/lib/supabase/pagination";
import { BillDetail } from "./BillDetail";
import { billLabel, channelOf } from "./summary";

type BillRow = {
  id: string;
  billNo: number | null;
  occurredAt: string | null;
  channel: string;
  staff: string;
  revenue: number;
  profit: number;
};

const when = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso))
    : "";

function BillsHead() {
  return (
    <thead>
      <tr>
        <th>เลขที่บิล</th>
        <th>เวลา</th>
        <th>ช่องทาง</th>
        <th>พนักงาน</th>
        <th className="text-right">ยอดรวม</th>
        <th className="text-right">กำไร</th>
      </tr>
    </thead>
  );
}

// Every sale bill in the range, newest first. A row opens its line items in place.
export function ReportBills({ from, to }: { from: string; to: string }) {
  const supabase = createClient();
  const [bills, setBills] = useState<BillRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isStale = false;
    const { from: a, to: b } = pageRange(page, pageSize);
    Promise.resolve().then(async () => {
      if (isStale) return;
      setBills(null);
      setFailed(false);
      try {
        const entries = await supabase
          .from("v_report_entries")
          .select("ref_id, occurred_at, detail, sale_revenue, sale_profit", { count: "exact" })
          .eq("kind", "sale")
          .gte("day", from)
          .lte("day", to)
          .order("occurred_at", { ascending: false })
          .order("ref_id")
          .range(a, b);
        if (entries.error) throw entries.error;
        const ids = (entries.data ?? []).map((e) => e.ref_id!).filter(Boolean);
        const headers = ids.length
          ? await supabase
              .from("sales")
              .select("id, bill_no, receiving_account, created_by")
              .in("id", ids)
          : { data: [], error: null };
        if (headers.error) throw headers.error;
        // Staff names are a nicety: if profiles are not readable the column shows "-".
        const staffIds = [
          ...new Set((headers.data ?? []).map((h) => h.created_by).filter(Boolean)),
        ] as string[];
        const people = staffIds.length
          ? await supabase.from("profiles").select("id, display_name").in("id", staffIds)
          : { data: [] };
        if (isStale) return;
        const header = new Map((headers.data ?? []).map((h) => [h.id, h]));
        const name = new Map((people.data ?? []).map((p) => [p.id, p.display_name]));
        setBills(
          (entries.data ?? []).map((e) => {
            const h = header.get(e.ref_id ?? "");
            return {
              id: e.ref_id ?? "",
              billNo: h?.bill_no ?? null,
              occurredAt: e.occurred_at,
              channel: channelOf(e.detail, h?.receiving_account ?? null),
              staff: name.get(h?.created_by ?? "") ?? "-",
              revenue: e.sale_revenue ?? 0,
              profit: e.sale_profit ?? 0,
            };
          }),
        );
        setTotal(entries.count ?? 0);
      } catch {
        if (!isStale) setFailed(true);
      }
    });
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, page, pageSize, retryKey]);

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, billId: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setOpenId((current) => (current === billId ? null : billId));
    }
  }

  if (failed) {
    return (
      <InlineAlert
        tone="danger"
        testId="report-bills-error"
        onRetry={() => setRetryKey((k) => k + 1)}
      >
        โหลดรายการบิลไม่สำเร็จ
      </InlineAlert>
    );
  }
  if (!bills) return <SkeletonRows cols={6} rows={5} head={<BillsHead />} />;
  if (bills.length === 0) {
    return (
      <p data-testid="report-bills-empty" className="ucom-info">
        ไม่มีบิลขายในช่วงที่เลือก
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="ucom-table-wrap">
        <table data-testid="report-bills" className="ucom-table whitespace-nowrap">
          <BillsHead />
          <tbody>
            {bills.map((bill) => {
              const isOpen = openId === bill.id;
              return (
                <Fragment key={bill.id}>
                  <tr
                    data-testid={`report-bill-${bill.id}`}
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : bill.id)}
                    onKeyDown={(event) => handleRowKeyDown(event, bill.id)}
                    className="cursor-pointer transition-colors hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-border-focus"
                  >
                    <td className="num font-semibold text-ink">
                      <span aria-hidden="true" className="mr-2 inline-block w-3 text-ink-muted">
                        {isOpen ? "▾" : "▸"}
                      </span>
                      <span data-testid="bill-no">{billLabel(bill.billNo)}</span>
                    </td>
                    <td className="num text-ink-muted">{when(bill.occurredAt)}</td>
                    <td>{bill.channel}</td>
                    <td className="text-ink-muted">{bill.staff}</td>
                    <td className="num text-right font-semibold text-ink">
                      {formatBaht(bill.revenue)}
                    </td>
                    <td
                      className={`num text-right font-semibold ${
                        bill.profit < 0 ? "text-danger" : "text-success"
                      }`}
                    >
                      {formatBaht(bill.profit)}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={6} className="bg-sunken !p-0">
                        <BillDetail saleId={bill.id} netProfit={bill.profit} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-muted">คลิกหรือกด Enter ที่แถวเพื่อดูรายการสินค้าในบิล</p>
      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        label="บิล"
        testIdPrefix="report-bills-pagination"
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
      />
    </div>
  );
}
