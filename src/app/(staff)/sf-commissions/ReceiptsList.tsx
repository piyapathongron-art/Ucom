import type { Tables } from "@/lib/types/database";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Button, InlineAlert, Input, formatBaht } from "@/app/_components/ui";

type ReceiptRow = Tables<"v_sf_receipts">;

export function ReceiptsList({
  receipts,
  isOwner,
  correctingId,
  correctAmount,
  correctDate,
  correctReason,
  correctSubmitting,
  correctError,
  onOpen,
  onCancel,
  onAmountChange,
  onDateChange,
  onReasonChange,
  onSubmit,
  formatDate,
  todayInBangkok,
  search,
  onSearchChange,
  page,
  pageSize,
  total,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: {
  receipts: ReceiptRow[];
  isOwner: boolean;
  correctingId: string | null;
  correctAmount: string;
  correctDate: string;
  correctReason: string;
  correctSubmitting: boolean;
  correctError: string | null;
  onOpen: (row: ReceiptRow) => void;
  onCancel: () => void;
  onAmountChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onReasonChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  formatDate: (iso: string | null) => string;
  todayInBangkok: () => string;
  search: string;
  onSearchChange: (value: string) => void;
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">
          ค่าคอมที่ยืนยันแล้ว <span className="num text-ink-muted">({total})</span>
        </h2>
        <div className="relative w-full md:w-80">
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            data-testid="sf-receipts-search"
            placeholder="ค้นหา IMEI / รุ่น"
            className="!rounded-full pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {receipts.length === 0 ? (
        <p className="text-sm text-ink-muted">ยังไม่มีรายการ</p>
      ) : (
        <div className="ucom-table-wrap">
          <table className="ucom-table">
            <thead>
              <tr>
                <th>IMEI</th>
                <th>รุ่น</th>
                <th className="text-right">ยอด</th>
                <th>วันที่รับเงิน</th>
                <th>บันทึกเมื่อ</th>
                {isOwner && <th className="text-right">จัดการ</th>}
              </tr>
            </thead>
            <tbody>
              {receipts.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="font-mono text-xs text-ink">{row.imei}</td>
                  <td className="text-sm text-ink">{row.model_name}</td>
                  <td className="num text-right text-sm font-semibold text-ink">
                    {formatBaht(row.amount ?? 0)}
                  </td>
                  <td className="text-sm text-ink-muted">{row.received_on}</td>
                  <td className="text-sm text-ink-muted">{formatDate(row.recorded_at)}</td>
                  {isOwner && (
                    <td className="text-right">
                      {correctingId === row.device_unit_id ? (
                        <form
                          onSubmit={onSubmit}
                          className="flex flex-wrap items-end justify-end gap-2 text-left"
                        >
                          <div>
                            <label className="mb-0.5 block text-xs text-ink-muted">
                              ค่าคอมใหม่ (บาท)
                            </label>
                            <Input
                              data-testid={`sf-correct-amount-${row.device_unit_id}`}
                              type="number"
                              numeric
                              min="0"
                              step="any"
                              required
                              value={correctAmount}
                              onChange={(e) => onAmountChange(e.target.value)}
                              className="!min-h-9 w-28 !px-2.5 !py-1.5"
                              placeholder="0.00"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-xs text-ink-muted">
                              วันที่รับเงิน
                            </label>
                            <Input
                              data-testid={`sf-correct-date-${row.device_unit_id}`}
                              type="date"
                              required
                              max={todayInBangkok()}
                              value={correctDate}
                              onChange={(e) => onDateChange(e.target.value)}
                              className="!min-h-9 w-auto !px-2.5 !py-1.5"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-xs text-ink-muted">
                              เหตุผลในการแก้ไข
                            </label>
                            <Input
                              data-testid={`sf-correct-reason-${row.device_unit_id}`}
                              type="text"
                              required
                              value={correctReason}
                              onChange={(e) => onReasonChange(e.target.value)}
                              className="!min-h-9 w-48 !px-2.5 !py-1.5"
                              placeholder="เช่น บันทึกผิด"
                            />
                          </div>
                          {correctError && (
                            <div className="w-full">
                              <InlineAlert tone="danger">{correctError}</InlineAlert>
                            </div>
                          )}
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              type="submit"
                              isLoading={correctSubmitting}
                              loadingLabel="กำลังแก้ไข..."
                              data-testid={`sf-correct-submit-${row.device_unit_id}`}
                            >
                              ยืนยันแก้ไข
                            </Button>
                            <Button size="sm" variant="secondary" onClick={onCancel}>
                              ยกเลิก
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          data-testid={`sf-correct-open-${row.device_unit_id}`}
                          onClick={() => onOpen(row)}
                        >
                          แก้ไข
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        pageSizeOptions={[20, 40, 80]}
        label="รายการยืนยันแล้ว"
        testIdPrefix="sf-receipts-pagination"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </section>
  );
}
