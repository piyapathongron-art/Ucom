"use client";

import Link from "next/link";
import { Badge, formatBaht, type BadgeTone } from "@/app/_components/ui";
import { ACQUISITION_LABEL, STATUS_LABEL, type StockKind, type StockRow } from "./types";

const LOW_STOCK = 3;

const STATUS_BADGE_TONE: Record<string, BadgeTone> = {
  active: "success",
  in_stock: "success",
  consigned_out: "warning",
  inactive: "neutral",
  written_off: "danger",
};

function consignmentLinkForRow(row: StockRow): { href: string; label: string } | null {
  if (row.kind !== "device") return null;
  if (row.status === "consigned_out") return { href: "/consignments?tab=out", label: "ดูฝากออก →" };
  if (row.acquisition === "sf_credit") return { href: "/consignments?tab=sf", label: "ดู SF+ →" };
  if (row.acquisition === "consigned_in") return { href: "/consignments?tab=in", label: "ดูฝากเข้า →" };
  return null;
}

export function StockTableHead({ kind, canEditCost }: { kind: StockKind; canEditCost: boolean }) {
  const isProduct = kind === "product";
  return (
    <thead>
      <tr>
        <th>{isProduct ? "สินค้า" : "เครื่อง"}</th>
        <th>{isProduct ? "หมวด" : "ที่มา"}</th>
        {canEditCost && (
          <th className="text-right" data-testid="cost-column-header">
            ต้นทุน
          </th>
        )}
        <th className="text-right">ราคาขาย</th>
        {isProduct && <th className="text-right">คงเหลือ</th>}
        <th>สถานะ</th>
      </tr>
    </thead>
  );
}

// Read-only table (desktop) + card list (mobile): editing happens in StockDrawer.
export function StockTable({
  rows,
  kind,
  canEditCost,
  costById,
  onOpen,
}: {
  rows: StockRow[];
  kind: StockKind;
  canEditCost: boolean;
  costById: Record<string, number | null>;
  onOpen: (row: StockRow) => void;
}) {
  return (
    <>
      <div className="hidden md:block">
        <div className="ucom-table-wrap">
          <table className="ucom-table">
            <StockTableHead kind={kind} canEditCost={canEditCost} />
            <tbody>
              {rows.map((row) => {
                if (!row.id || !row.kind) return null;
                const status = row.status ?? "";
                const qty = row.qty ?? 0;
                const cost = costById[row.id] ?? null;
                const link = consignmentLinkForRow(row);
                return (
                  <tr
                    key={`${row.kind}-${row.id}`}
                    data-testid={`stock-row-${row.kind}-${row.id}`}
                    onClick={(event) => {
                      const target = event.target as HTMLElement;
                      if (target.closest("a, button")) return;
                      onOpen(row);
                    }}
                    className="cursor-pointer transition-colors hover:bg-surface-elevated/70"
                  >
                    <td>
                      <button
                        type="button"
                        onClick={() => onOpen(row)}
                        data-testid={`stock-open-${row.id}`}
                        className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
                      >
                        <span
                          data-testid={`stock-name-${row.id}`}
                          className="block text-[13.5px] font-semibold text-ink hover:text-accent"
                        >
                          {row.name}
                        </span>
                        <span className="num block text-xs text-ink-muted">{row.code}</span>
                      </button>
                    </td>
                    <td className="text-[13px] text-ink-muted">
                      {row.kind === "product"
                        ? (row.category_name ?? "-")
                        : (ACQUISITION_LABEL[row.acquisition ?? ""] ?? "-")}
                    </td>
                    {canEditCost && (
                      <td className="num text-right text-[13.5px] font-semibold text-ink">
                        {row.acquisition === "consigned_in" || cost == null ? (
                          <span className="text-ink-faint">-</span>
                        ) : (
                          formatBaht(cost)
                        )}
                      </td>
                    )}
                    <td className="num text-right text-[13.5px] font-semibold text-ink">
                      {row.price == null ? "-" : formatBaht(row.price)}
                    </td>
                    {kind === "product" && (
                      <td className="num text-right text-[13.5px] font-semibold">
                        <span
                          className={
                            qty <= 0
                              ? "text-danger"
                              : qty <= LOW_STOCK
                                ? "text-warning"
                                : "text-ink"
                          }
                        >
                          {qty.toLocaleString("th-TH")}
                        </span>
                      </td>
                    )}
                    <td>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={STATUS_BADGE_TONE[status] ?? "neutral"}>
                          {STATUS_LABEL[status] ?? status}
                        </Badge>
                        {link && (
                          <Link
                            href={link.href}
                            className="text-xs font-semibold text-accent hover:underline"
                          >
                            {link.label}
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => {
          if (!row.id || !row.kind) return null;
          const status = row.status ?? "";
          const qty = row.qty ?? 0;
          const cost = costById[row.id] ?? null;
          const link = consignmentLinkForRow(row);
          return (
            <div
              key={`${row.kind}-${row.id}`}
              className="ucom-surface space-y-2.5 rounded-card border border-border-subtle p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpen(row)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-border-focus"
                >
                  <span className="block truncate text-sm font-semibold text-ink">
                    {row.name}
                  </span>
                  <span className="num block truncate text-xs text-ink-muted">{row.code}</span>
                </button>
                <Badge tone={STATUS_BADGE_TONE[status] ?? "neutral"}>
                  {STATUS_LABEL[status] ?? status}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>
                  {row.kind === "product"
                    ? (row.category_name ?? "ไม่มีหมวด")
                    : (ACQUISITION_LABEL[row.acquisition ?? ""] ?? "-")}
                </span>
                <div className="num flex items-center gap-3 font-semibold text-ink">
                  {canEditCost && row.acquisition !== "consigned_in" && cost != null && (
                    <span className="text-ink-muted">ทุน {formatBaht(cost)}</span>
                  )}
                  <span>ขาย {row.price == null ? "-" : formatBaht(row.price)}</span>
                  {kind === "product" && (
                    <Badge tone={qty <= 0 ? "danger" : qty <= LOW_STOCK ? "warning" : "neutral"}>
                      เหลือ {qty}
                    </Badge>
                  )}
                </div>
              </div>
              {link && (
                <div className="border-t border-border-subtle pt-2 text-right">
                  <Link
                    href={link.href}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    {link.label}
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
