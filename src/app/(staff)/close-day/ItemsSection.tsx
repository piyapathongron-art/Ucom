import type { Tables } from "@/lib/types/database";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Badge, formatBaht, itemKindLabel } from "@/app/_components/ui";

export type ItemRow = Tables<"v_close_day_items">;

interface Props {
  items: ItemRow[];
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export default function ItemsSection({
  items,
  page,
  pageSize,
  total,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: Props) {
  const sorted = [...items].sort((a, b) => Number(b.revenue) - Number(a.revenue));

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-ink">สินค้าที่ขายได้</h2>

      {/* ตาราง — md ขึ้นไป */}
      <div className="ucom-table-wrap hidden md:block">
        <table className="ucom-table">
          <thead>
            <tr>
              <th>สินค้า</th>
              <th>ประเภท</th>
              <th className="text-right">จำนวน</th>
              <th className="text-right">ยอดขาย</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-sm text-ink-muted">
                  ไม่มีรายการสินค้า
                </td>
              </tr>
            )}
            {sorted.map((item, i) => (
              <tr key={`${item.name_snapshot}-${item.kind}-${i}`}>
                <td className="text-sm text-ink">{item.name_snapshot}</td>
                <td>
                  <Badge tone="neutral">{itemKindLabel(item.kind ?? "")}</Badge>
                </td>
                <td className="num text-right text-sm text-ink">{item.qty}</td>
                <td className="num text-right text-sm font-semibold text-ink">
                  {formatBaht(Number(item.revenue ?? 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* การ์ด — ต่ำกว่า md */}
      <div className="space-y-2 md:hidden">
        {sorted.length === 0 && (
          <p className="py-4 text-center text-sm text-ink-muted">ไม่มีรายการสินค้า</p>
        )}
        {sorted.map((item, i) => (
          <div
            key={`${item.name_snapshot}-${item.kind}-${i}`}
            className="ucom-surface p-3.5 text-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium text-ink">{item.name_snapshot}</span>
              <span className="num font-semibold text-ink">
                {formatBaht(Number(item.revenue ?? 0))}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <Badge tone="neutral">{itemKindLabel(item.kind ?? "")}</Badge>
              <span className="num text-xs text-ink-muted">{item.qty} ชิ้น</span>
            </div>
          </div>
        ))}
      </div>

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        label="สินค้า"
        testIdPrefix="close-day-items-pagination"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </section>
  );
}
