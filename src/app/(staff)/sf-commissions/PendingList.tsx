import type { Tables } from "@/lib/types/database";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Button, InlineAlert, Input } from "@/app/_components/ui";

type PendingRow = Tables<"v_sf_pending">;

export function PendingList({
  pending,
  recordingId,
  recordAmount,
  recordDate,
  recordSubmitting,
  recordError,
  onOpen,
  onCancel,
  onAmountChange,
  onDateChange,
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
  pending: PendingRow[];
  recordingId: string | null;
  recordAmount: string;
  recordDate: string;
  recordSubmitting: boolean;
  recordError: string | null;
  onOpen: (deviceUnitId: string) => void;
  onCancel: () => void;
  onAmountChange: (value: string) => void;
  onDateChange: (value: string) => void;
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
    <section data-testid="sf-pending-section" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">
          รอบันทึกค่าคอม <span className="num text-ink-muted">({total})</span>
        </h2>
        <div className="relative w-full md:w-80">
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            data-testid="sf-pending-search"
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

      {pending.length === 0 ? (
        <p className="text-sm text-ink-muted">ไม่มีเครื่องที่รอบันทึก</p>
      ) : (
        <div className="ucom-table-wrap">
          <table className="ucom-table">
            <thead>
              <tr>
                <th>IMEI</th>
                <th>รุ่น</th>
                <th>วันที่ปล่อย</th>
                <th className="text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((row) => (
                <tr key={row.device_unit_id} className="border-t border-border">
                  <td className="font-mono text-xs text-ink">{row.imei}</td>
                  <td className="text-sm text-ink">{row.model_name}</td>
                  <td className="text-sm text-ink-muted">{formatDate(row.financed_at)}</td>
                  <td className="text-right">
                    {recordingId === row.device_unit_id ? (
                      <form
                        onSubmit={onSubmit}
                        className="flex flex-wrap items-end justify-end gap-2 text-left"
                      >
                        <div>
                          <label className="mb-0.5 block text-xs text-ink-muted">
                            ค่าคอม (บาท)
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              data-testid={`sf-record-amount-${row.device_unit_id}`}
                              type="number"
                              numeric
                              min="0"
                              step="any"
                              required
                              value={recordAmount}
                              onChange={(e) => onAmountChange(e.target.value)}
                              className="!min-h-9 w-28 !px-2.5 !py-1.5"
                              placeholder="0.00"
                            />
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => onAmountChange("0")}
                              data-testid={`sf-record-zero-${row.device_unit_id}`}
                            >
                              ฿0 (ไม่มีค่าคอม)
                            </Button>
                          </div>
                        </div>
                        <div>
                          <label className="mb-0.5 block text-xs text-ink-muted">
                            วันที่รับเงิน
                          </label>
                          <Input
                            data-testid={`sf-record-date-${row.device_unit_id}`}
                            type="date"
                            required
                            max={todayInBangkok()}
                            value={recordDate}
                            onChange={(e) => onDateChange(e.target.value)}
                            className="!min-h-9 w-auto !px-2.5 !py-1.5"
                          />
                        </div>
                        {recordError && (
                          <div className="w-full">
                            <InlineAlert tone="danger">{recordError}</InlineAlert>
                          </div>
                        )}
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="primary"
                            type="submit"
                            isLoading={recordSubmitting}
                            loadingLabel="กำลังบันทึก..."
                            data-testid={`sf-record-submit-${row.device_unit_id}`}
                          >
                            บันทึก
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
                        data-testid={`sf-record-open-${row.device_unit_id}`}
                        onClick={() => onOpen(row.device_unit_id ?? "")}
                      >
                        บันทึกค่าคอม
                      </Button>
                    )}
                  </td>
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
        label="รายการรอบันทึก"
        testIdPrefix="sf-pending-pagination"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </section>
  );
}
