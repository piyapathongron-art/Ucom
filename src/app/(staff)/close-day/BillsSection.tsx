"use client";

import { Fragment, useState } from "react";
import type { Tables } from "@/lib/types/database";
import { createClient } from "@/lib/supabase/client";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Badge, formatBaht } from "@/app/_components/ui";

export type BillRow = Tables<"v_close_day_bills">;

// ADR 0014: Never select or expose unit_cost or profit on /close-day.
type BillLineItem = {
  id: string;
  name_snapshot: string;
  qty: number;
  unit_price: number;
  item_discount: number;
};

interface Props {
  bills: BillRow[];
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

function formatTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function BillLines({
  items,
  loading,
  error,
  expectedCount,
}: {
  items: BillLineItem[] | undefined;
  loading: boolean;
  error: boolean;
  expectedCount: number;
}) {
  if (loading) return <p className="text-xs text-ink-muted">กำลังโหลดรายการในบิล…</p>;
  if (error) return <p className="text-xs text-danger">โหลดรายการในบิลไม่สำเร็จ</p>;
  if (!items || items.length === 0) {
    return (
      <p className="text-xs text-ink-muted">
        {expectedCount > 0
          ? "รายละเอียดรายการในบิลแสดงสำหรับเจ้าของร้านเท่านั้น"
          : "ไม่มีรายการสินค้าในบิลนี้"}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 text-xs">
      {items.map((line) => {
        const lineTotal = Number(line.unit_price) * Number(line.qty) - Number(line.item_discount ?? 0);
        return (
          <li key={line.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-ink">
              {line.name_snapshot}{" "}
              <span className="num text-ink-muted">×{line.qty}</span>
            </span>
            <span className="num shrink-0 font-semibold text-ink">
              {formatBaht(lineTotal)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default function BillsSection({
  bills,
  page,
  pageSize,
  total,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: Props) {
  const supabase = createClient();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [itemsBySale, setItemsBySale] = useState<Record<string, BillLineItem[]>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);

  const sorted = [...bills].sort((a, b) => (b.sold_at || "").localeCompare(a.sold_at || ""));

  async function toggleBill(saleId: string) {
    if (expandedId === saleId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(saleId);
    setErrorId(null);
    if (itemsBySale[saleId]) return;
    setLoadingId(saleId);
    try {
      const { data, error } = await supabase
        .from("sale_items")
        .select("id, name_snapshot, qty, unit_price, item_discount")
        .eq("sale_id", saleId)
        .order("id");
      if (error) throw error;
      setItemsBySale((prev) => ({ ...prev, [saleId]: (data ?? []) as BillLineItem[] }));
    } catch {
      setErrorId(saleId);
    } finally {
      setLoadingId((cur) => (cur === saleId ? null : cur));
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-ink">บิลขาย</h2>

      {/* ตาราง — md ขึ้นไป */}
      <div className="ucom-table-wrap hidden md:block">
        <table className="ucom-table">
          <thead>
            <tr>
              <th>เวลา</th>
              <th>ชำระด้วย</th>
              <th className="text-right">จำนวนชิ้น</th>
              <th className="text-right">ยอดบิล</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-sm text-ink-muted">
                  ไม่มีบิล
                </td>
              </tr>
            )}
            {sorted.map((b) => {
              const saleId = b.sale_id ?? "";
              const isExpanded = expandedId === saleId;
              return (
                <Fragment key={saleId}>
                  <tr>
                    <td>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        data-testid={`close-day-bill-toggle-${saleId}`}
                        onClick={() => void toggleBill(saleId)}
                        className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
                      >
                        <span aria-hidden="true" className="text-xs text-ink-muted">
                          {isExpanded ? "▾" : "▸"}
                        </span>
                        <span className="num">{formatTime(b.sold_at)}</span>
                      </button>
                    </td>
                    <td>
                      <Badge tone={b.payment_method === "cash" ? "success" : "info"}>
                        {b.payment_method === "cash" ? "เงินสด" : "เงินโอน"}
                      </Badge>
                    </td>
                    <td className="num text-right text-sm text-ink">{b.item_count}</td>
                    <td className="num text-right text-sm font-semibold text-ink">
                      {formatBaht(Number(b.bill_total ?? 0))}
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-sunken/70">
                      <td colSpan={4} className="px-5 py-3">
                        <BillLines
                          items={itemsBySale[saleId]}
                          loading={loadingId === saleId}
                          error={errorId === saleId}
                          expectedCount={Number(b.item_count ?? 0)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* การ์ด — ต่ำกว่า md */}
      <div className="space-y-2 md:hidden">
        {sorted.length === 0 && (
          <p className="py-4 text-center text-sm text-ink-muted">ไม่มีบิล</p>
        )}
        {sorted.map((b) => {
          const saleId = b.sale_id ?? "";
          const isExpanded = expandedId === saleId;
          return (
            <div key={saleId} className="ucom-surface p-3.5 text-sm">
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => void toggleBill(saleId)}
                className="w-full text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="num text-ink-muted">
                    {isExpanded ? "▾" : "▸"} {formatTime(b.sold_at)}
                  </span>
                  <span className="num font-semibold text-ink">
                    {formatBaht(Number(b.bill_total ?? 0))}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <Badge tone={b.payment_method === "cash" ? "success" : "info"}>
                    {b.payment_method === "cash" ? "เงินสด" : "เงินโอน"}
                  </Badge>
                  <span className="num text-xs text-ink-muted">{b.item_count} ชิ้น</span>
                </div>
              </button>
              {isExpanded && (
                <div className="mt-3 border-t border-border pt-2.5">
                  <BillLines
                    items={itemsBySale[saleId]}
                    loading={loadingId === saleId}
                    error={errorId === saleId}
                    expectedCount={Number(b.item_count ?? 0)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        label="บิล"
        testIdPrefix="close-day-bills-pagination"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </section>
  );
}
