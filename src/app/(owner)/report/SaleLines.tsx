"use client";

import { useEffect, useState } from "react";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { InlineAlert, formatBaht } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { pageRange } from "@/lib/supabase/pagination";

type SaleLine = {
  id: string;
  name_snapshot: string | null;
  qty: number | null;
  unit_price: number | null;
  item_discount: number | null;
};

// The line items of one bill. Only sale entries open — a repair job's money is its quote
// and its part cost, which the entry row already shows in full.
export function SaleLines({ saleId }: { saleId: string }) {
  const supabase = createClient();
  const [lines, setLines] = useState<SaleLine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isStale = false;
    const { from, to } = pageRange(page, pageSize);
    Promise.resolve().then(() => {
      if (isStale) return;
      setLines(null);
      setFailed(false);
      return supabase
        .from("sale_items")
        .select("id,name_snapshot,qty,unit_price,item_discount", { count: "exact" })
        .eq("sale_id", saleId)
        .order("id", { ascending: true })
        .range(from, to)
        .then(
          ({ data, count, error }) => {
            if (isStale) return;
            if (error) {
              setFailed(true);
            } else {
              const nextLines = data ?? [];
              const nextTotal = count ?? nextLines.length;
              if (nextLines.length === 0 && nextTotal > 0 && page > 1) {
                setPage((current) => Math.max(1, current - 1));
              } else {
                setLines(nextLines);
              }
              setTotal(nextTotal);
            }
          },
          () => {
            if (isStale) return;
            setFailed(true);
          },
        );
    });
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saleId, page, pageSize, retryKey]);

  if (failed) {
    return (
      <div className="px-4 py-2">
        <InlineAlert tone="danger" onRetry={() => setRetryKey((v) => v + 1)}>
          โหลดรายการสินค้าไม่สำเร็จ
        </InlineAlert>
      </div>
    );
  }
  if (!lines) {
    return (
      <div className="px-4 py-2">
        <SkeletonRows cols={5} rows={3} />
      </div>
    );
  }
  if (lines.length === 0) {
    return <p className="px-4 py-2 text-sm text-ink-muted">บิลนี้ไม่มีรายการสินค้า</p>;
  }

  return (
    <div className="mt-2 space-y-2">
      <table
        data-testid={`sale-lines-${saleId}`}
        className="w-full text-left text-sm whitespace-nowrap"
      >
        <tbody>
          {lines.map((line) => (
            <tr key={line.id} className="border-b border-border-subtle">
              <td className="px-4 py-1.5 text-ink">{line.name_snapshot}</td>
              <td className="num px-4 py-1.5 text-right text-ink-muted">× {line.qty ?? 0}</td>
              <td className="num px-4 py-1.5 text-right text-ink">
                {formatBaht(line.unit_price ?? 0)}
              </td>
              <td className="num px-4 py-1.5 text-right text-ink-muted">
                {(line.item_discount ?? 0) > 0 ? `ลด ${formatBaht(line.item_discount ?? 0)}` : ""}
              </td>
              <td className="num px-4 py-1.5 text-right font-semibold text-ink">
                {formatBaht((line.unit_price ?? 0) * (line.qty ?? 0) - (line.item_discount ?? 0))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        label="รายการในบิล"
        testIdPrefix={`sale-lines-${saleId}-pagination`}
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
      />
    </div>
  );
}
