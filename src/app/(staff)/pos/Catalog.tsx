"use client";

import { useState, type RefObject } from "react";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonCardGrid } from "@/app/_components/Skeleton";
import { Button, InlineAlert } from "@/app/_components/ui";
import { CatalogCard } from "./CatalogCard";
import { CatalogHeader } from "./CatalogHeader";
import { CatalogTopupPanel } from "./CatalogTopupPanel";
import { CategoryIcon, ICON_TONE, iconForCategory, type IconName } from "./CategoryIcon";
import type { Carrier, CatalogRow, TopupWallet } from "./types";

export type CatalogTab = "all" | "device" | "topup" | `cat:${string}`;
export type CatalogTabInfo = { value: CatalogTab; label: string; icon: IconName; count?: number };

export function Catalog({
  tabs,
  catalog,
  topProducts,
  carriers,
  wallets,
  searchInputRef,
  onSelectCatalog,
  onAddCatalogDirect,
  onAddTopup,
  onFinanceDevice,
  search,
  onSearchChange,
  tab,
  onTabChange,
  page,
  pageSize,
  total,
  isLoading,
  catalogError,
  onRetry,
  onPageChange,
  onPageSizeChange,
}: {
  tabs: CatalogTabInfo[];
  catalog: CatalogRow[];
  topProducts: CatalogRow[];
  carriers: Carrier[];
  wallets: TopupWallet[];
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSelectCatalog: (item: CatalogRow) => void;
  onAddCatalogDirect: (item: CatalogRow) => void;
  onAddTopup: (carrier: Carrier, amount: number) => void;
  onFinanceDevice: (item: CatalogRow) => Promise<string | null>;
  search: string;
  onSearchChange: (value: string) => void;
  tab: CatalogTab;
  onTabChange: (value: CatalogTab) => void;
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  catalogError: string | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const [financeItem, setFinanceItem] = useState<CatalogRow | null>(null);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [financing, setFinancing] = useState(false);

  function cancelFinance() {
    setFinanceItem(null);
    setFinanceError(null);
  }

  async function submitFinance() {
    if (!financeItem) return;
    setFinancing(true);
    setFinanceError(null);
    const error = await onFinanceDevice(financeItem);
    setFinancing(false);
    if (error) {
      setFinanceError(error);
      return;
    }
    cancelFinance();
  }

  const isTopup = tab === "topup";
  const showTop = tab === "all" && !search && topProducts.length > 0;
  const soleMatch =
    !isLoading && !isTopup && search.trim() !== "" && catalog.length === 1 &&
    !(catalog[0].kind === "product" && (catalog[0].qty ?? 0) <= 0)
      ? catalog[0]
      : null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-background">
      <CatalogHeader
        search={search}
        onSearchChange={onSearchChange}
        searchInputRef={searchInputRef}
        tabs={tabs}
        tab={tab}
        onTabChange={onTabChange}
        soleMatch={soleMatch}
        onSelectSoleMatch={onSelectCatalog}
      />

      <div className="flex flex-col gap-5 p-5">
        {isTopup ? (
          <CatalogTopupPanel carriers={carriers} wallets={wallets} onAddTopup={onAddTopup} />
        ) : (
          <>
            {showTop && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  ขายดี
                </h2>
                <div className="flex flex-wrap gap-2">
                  {topProducts.map((item) => {
                    const icon =
                      item.kind === "device" ? "phone" : iconForCategory(item.category_name);
                    return (
                      <button
                        key={`${item.kind}-${item.id}`}
                        type="button"
                        onClick={() => onSelectCatalog(item)}
                        className="ucom-secondary flex max-w-[16rem] items-center gap-2 py-1.5 pl-1.5 pr-3.5 text-xs"
                      >
                        <span
                          className={`grid size-5 shrink-0 place-items-center rounded-full ${ICON_TONE[icon]}`}
                        >
                          <CategoryIcon name={icon} className="size-3" />
                        </span>
                        <span className="truncate">{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {financeItem && (
              <div
                data-testid="finance-form"
                className="flex flex-wrap items-center gap-2 rounded-card border border-warning/40 bg-warning-bg p-3"
              >
                <span className="mr-auto text-sm font-semibold text-ink">
                  ยืนยันผ่อน SF: {financeItem.name}
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void submitFinance()}
                  isLoading={financing}
                  loadingLabel="กำลังบันทึก..."
                  data-testid="finance-submit"
                >
                  บันทึก
                </Button>
                <Button variant="secondary" size="sm" onClick={cancelFinance} disabled={financing}>
                  ยกเลิก
                </Button>
                {financeError && (
                  <div className="basis-full">
                    <InlineAlert tone="danger" testId="finance-error">
                      {financeError}
                    </InlineAlert>
                  </div>
                )}
              </div>
            )}

            <section className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-ink">
                  {tabs.find((t) => t.value === tab)?.label ?? "รายการสินค้า"}
                </h2>
                <span className="num text-xs text-ink-muted">
                  {total.toLocaleString("th-TH")} รายการ
                </span>
              </div>

              {catalogError && (
                <InlineAlert tone="danger" onRetry={onRetry}>
                  {catalogError}
                </InlineAlert>
              )}

              {isLoading && catalog.length === 0 ? (
                <SkeletonCardGrid count={8} columnsClass="grid-cols-2 xl:grid-cols-4" />
              ) : (
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {catalog.map((item) => (
                    <CatalogCard
                      key={`${item.kind}-${item.id}`}
                      item={item}
                      onAdd={onAddCatalogDirect}
                      onFinance={(row) => {
                        setFinanceItem(row);
                        setFinanceError(null);
                      }}
                    />
                  ))}
                  {!isLoading && !catalogError && catalog.length === 0 && (
                    <p className="col-span-full rounded-card border border-dashed border-border-control p-8 text-center text-sm text-ink-muted">
                      ไม่พบสินค้า
                    </p>
                  )}
                </div>
              )}

              <PaginationControls
                page={page}
                pageSize={pageSize}
                total={total}
                isLoading={isLoading}
                pageSizeOptions={[24, 48, 96]}
                label="สินค้า"
                testIdPrefix="catalog-pagination"
                onPageChange={onPageChange}
                onPageSizeChange={onPageSizeChange}
              />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
