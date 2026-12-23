"use client";

import type { RefObject } from "react";
import { CategoryIcon, ICON_TONE } from "./CategoryIcon";
import type { CatalogTab, CatalogTabInfo } from "./Catalog";
import type { CatalogRow } from "./types";

export function CatalogHeader({
  search,
  onSearchChange,
  searchInputRef,
  tabs,
  tab,
  onTabChange,
  soleMatch,
  onSelectSoleMatch,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  tabs: CatalogTabInfo[];
  tab: CatalogTab;
  onTabChange: (value: CatalogTab) => void;
  soleMatch: CatalogRow | null;
  onSelectSoleMatch: (item: CatalogRow) => void;
}) {
  return (
    <div className="sticky top-0 z-10 space-y-2.5 border-b border-border-subtle bg-background/95 px-5 py-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <label htmlFor="pos-catalog-search" className="sr-only">
            ค้นหาสินค้า/เครื่อง
          </label>
          <input
            ref={searchInputRef}
            id="pos-catalog-search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && soleMatch) {
                e.preventDefault();
                onSelectSoleMatch(soleMatch);
                onSearchChange("");
              }
            }}
            placeholder="ค้นหาชื่อสินค้า / SKU / IMEI (กด / หรือ F2)"
            data-testid="catalog-search"
            className="ucom-field w-full py-2.5 pl-10 pr-10 text-sm placeholder:text-ink-faint"
          />
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ink-muted hover:bg-surface-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-border-focus"
            >
              ×
            </button>
          )}
        </div>
        <span className="hidden shrink-0 text-xs text-ink-faint xl:inline">
          สแกนบาร์โค้ดได้ทุกหน้า
        </span>
      </div>

      <div role="tablist" aria-label="ประเภทสินค้า" className="flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const isActive = tab === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(t.value)}
              data-testid={`catalog-tab-${t.value}`}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1.5 pr-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
                isActive
                  ? "border-accent bg-accent text-on-accent"
                  : "border-border-control bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              <span
                className={`grid size-5 place-items-center rounded-full ${
                  isActive ? "bg-on-accent/15" : ICON_TONE[t.icon]
                }`}
              >
                <CategoryIcon name={t.icon} className="size-3" />
              </span>
              {t.label}
              {t.count != null && (
                <span
                  className={`num text-[11px] ${
                    isActive ? "text-on-accent/80" : "text-ink-faint"
                  }`}
                >
                  {t.count.toLocaleString("th-TH")}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
