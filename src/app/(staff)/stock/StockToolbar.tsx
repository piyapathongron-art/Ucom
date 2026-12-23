"use client";

import { SegmentedTabs, type SegmentedTabItem } from "@/app/_components/ui";
import { STATUS_LABEL, type Category, type StockKind } from "./types";

const STATUS_BY_KIND: Record<StockKind, string[]> = {
  product: ["active", "inactive"],
  device: ["in_stock", "consigned_out", "written_off"],
};

const KIND_TABS: readonly SegmentedTabItem<StockKind>[] = [
  { value: "product", label: "สินค้า (นับจำนวน)", testId: "stock-kind-product" },
  { value: "device", label: "เครื่อง (นับ IMEI)", testId: "stock-kind-device" },
];

const chip = "ucom-field min-h-10 border-dashed px-3.5 py-2 text-sm";

export function StockToolbar({
  kindFilter,
  onPickKind,
  lowStockOnly,
  onToggleLowStock,
  categoryFilter,
  onCategoryChange,
  categories,
  statusFilter,
  onStatusChange,
  search,
  onSearchChange,
}: {
  kindFilter: StockKind;
  onPickKind: (kind: StockKind) => void;
  lowStockOnly: boolean;
  onToggleLowStock: () => void;
  categoryFilter: string;
  onCategoryChange: (value: string) => void;
  categories: Category[];
  statusFilter: string;
  onStatusChange: (value: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
}) {
  const isProduct = kindFilter === "product";

  return (
    <div className="ucom-toolbar">
      <SegmentedTabs
        items={KIND_TABS}
        value={kindFilter}
        onChange={onPickKind}
        variant="accent"
        ariaLabel="ประเภทคลัง"
      />

      {isProduct && (
        <>
          <button
            type="button"
            data-testid="stock-low-filter"
            aria-pressed={lowStockOnly}
            onClick={onToggleLowStock}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
              lowStockOnly
                ? "border-warning bg-warning-bg text-warning"
                : "border-border-control bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            ใกล้หมด / หมด (≤ 3)
          </button>
          <select
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="หมวด"
            data-testid="stock-category-filter"
            className={chip}
          >
            <option value="all">หมวด: ทั้งหมด</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name!}>
                {c.name}
              </option>
            ))}
          </select>
        </>
      )}

      <select
        value={statusFilter}
        onChange={(e) => onStatusChange(e.target.value)}
        aria-label="สถานะ"
        data-testid="stock-status-filter"
        className={chip}
      >
        <option value="all">สถานะ: ทั้งหมด</option>
        {STATUS_BY_KIND[kindFilter].map((s) => (
          <option key={s} value={s}>
            {STATUS_LABEL[s]}
          </option>
        ))}
      </select>

      <div className="relative ml-auto w-full md:w-80">
        <input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="ค้นหาสินค้า / เครื่อง / SKU / IMEI"
          className="ucom-field min-h-10 w-full py-2 pl-4 pr-10 text-sm placeholder:text-ink-faint"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label="ล้างคำค้นหา"
            className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:bg-surface-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-border-focus"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
