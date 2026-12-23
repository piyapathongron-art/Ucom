"use client";

import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { Badge, InlineAlert, formatBaht } from "@/app/_components/ui";
import type { Tables } from "@/lib/types/database";

type TopupSale = Tables<"v_pos_topup_history">;

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
}

export function TopupHistorySection({
  history,
  isOwner,
  isLoading,
  error,
  page,
  pageSize,
  total,
  onRetry,
  onPageChange,
  onPageSizeChange,
}: {
  history: TopupSale[];
  isOwner: boolean;
  isLoading: boolean;
  error: string | null;
  page: number;
  pageSize: number;
  total: number;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const head = (
    <thead>
      <tr>
        <th>วันเวลา</th>
        <th>ค่าย</th>
        <th className="text-right">ยอดลูกค้า</th>
        {isOwner && <th className="text-right">ค่าคอม</th>}
        <th>พนักงาน</th>
      </tr>
    </thead>
  );

  return (
    <div className="space-y-3">
      {error && (
        <InlineAlert tone="danger" onRetry={onRetry}>
          {error}
        </InlineAlert>
      )}

      {isLoading && history.length === 0 ? (
        <SkeletonRows cols={isOwner ? 5 : 4} rows={5} head={head} />
      ) : history.length === 0 ? (
        <div className="ucom-surface rounded-card border border-dashed border-border-control p-8 text-center text-sm text-ink-muted">
          ยังไม่มีรายการเติมเงิน
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <div className="ucom-table-wrap">
              <table className="ucom-table">
                {head}
                <tbody>
                  {history.map((row) => (
                    <tr key={row.sale_item_id}>
                      <td className="num text-ink-muted">{formatDateTime(row.sold_at)}</td>
                      <td>
                        <span className="font-semibold text-ink">{row.carrier_name}</span>
                        {row.is_imported && (
                          <Badge tone="neutral" className="ml-2">
                            นำเข้า
                          </Badge>
                        )}
                      </td>
                      <td className="num text-right font-semibold text-ink">
                        {formatBaht(row.amount ?? 0)}
                      </td>
                      {isOwner && (
                        <td className="num text-right font-semibold text-success">
                          {formatBaht(row.commission ?? 0)}
                        </td>
                      )}
                      <td className="text-ink-muted">{row.cashier_name ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2.5 md:hidden">
            {history.map((row) => (
              <div
                key={row.sale_item_id}
                className="ucom-surface space-y-2 rounded-card border border-border-subtle p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-ink">{row.carrier_name}</span>
                    {row.is_imported && <Badge tone="neutral">นำเข้า</Badge>}
                  </div>
                  <span className="num text-base font-bold text-ink">
                    {formatBaht(row.amount ?? 0)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className="num">{formatDateTime(row.sold_at)}</span>
                  <div className="flex items-center gap-2">
                    {isOwner && (
                      <span className="num font-semibold text-success">
                        คอม {formatBaht(row.commission ?? 0)}
                      </span>
                    )}
                    <span>{row.cashier_name ?? "—"}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        pageSizeOptions={[20, 50, 100]}
        label="รายการเติมเงิน"
        testIdPrefix="topup-pagination"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
