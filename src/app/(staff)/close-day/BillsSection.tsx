"use client";

import { useState } from "react";
import type { Tables } from "@/lib/types/database";
import { createClient } from "@/lib/supabase/client";
import { toSafeUserError } from "@/lib/errors";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { Panel, panelRow } from "./Panel";

export type BillRow = Tables<"v_close_day_bills">;

// Strictly NO unit_cost or profit (ADR 0014).
type SaleLine = {
  id: string;
  name_snapshot: string;
  qty: number;
  unit_price: number;
  item_discount: number;
};

interface Props {
  bills: BillRow[];
  fmt: (n: number) => string;
  page: number;
  pageSize: number;
  total: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

const timeOf = (iso: string | null) =>
  new Date(iso || "").toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });

// One row per bill at every width: time, payment, item count, total (fits 375px without a table).
// Clicking or pressing Enter/Space expands the bill's sale_items without exposing cost/profit (ADR 0014).
export default function BillsSection({ bills, fmt, page, pageSize, total, isLoading, onPageChange, onPageSizeChange }: Props) {
  const supabase = createClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [linesBySale, setLinesBySale] = useState<Record<string, SaleLine[]>>({});
  const [loadingSaleId, setLoadingSaleId] = useState<string | null>(null);
  const [errorBySale, setErrorBySale] = useState<Record<string, string>>({});

  const sorted = [...bills].sort((a, b) => (b.sold_at || "").localeCompare(a.sold_at || ""));

  async function toggleBill(saleId: string) {
    if (openId === saleId) {
      setOpenId(null);
      return;
    }
    setOpenId(saleId);
    if (linesBySale[saleId]) return;
    setLoadingSaleId(saleId);
    setErrorBySale((prev) => {
      const next = { ...prev };
      delete next[saleId];
      return next;
    });
    try {
      const { data, error } = await supabase
        .from("sale_items")
        .select("id, name_snapshot, qty, unit_price, item_discount")
        .eq("sale_id", saleId)
        .order("id");
      if (error) throw error;
      setLinesBySale((prev) => ({ ...prev, [saleId]: (data ?? []) as SaleLine[] }));
    } catch (err) {
      setErrorBySale((prev) => ({ ...prev, [saleId]: toSafeUserError(err, "โหลดรายการในบิลไม่สำเร็จ") }));
    } finally {
      setLoadingSaleId((current) => (current === saleId ? null : current));
    }
  }

  return (
    <Panel title="บิลขาย" count={total} testId="close-day-bills">
      {sorted.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">ไม่มีบิล</p>
      ) : (
        <ul aria-label="บิลขาย">
          {sorted.map((b) => {
            const saleId = b.sale_id ?? "";
            const isOpen = openId === saleId && saleId !== "";
            const lines = linesBySale[saleId];
            const saleError = errorBySale[saleId];
            const isBillLoading = loadingSaleId === saleId;

            return (
              <li key={saleId} className={panelRow}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  data-testid={`close-day-bill-${saleId}`}
                  onClick={() => void toggleBill(saleId)}
                  className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[1rem_3.25rem_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span aria-hidden="true" className="text-xs text-muted-foreground">{isOpen ? "▾" : "▸"}</span>
                  <span className="tabular-nums text-muted-foreground">{timeOf(b.sold_at)}</span>
                  <span>{b.payment_method === "cash" ? "เงินสด" : "เงินโอน"}</span>
                  <span className="tabular-nums text-muted-foreground">{b.item_count} ชิ้น</span>
                  <span className="min-w-20 text-right font-semibold tabular-nums">฿{fmt(Number(b.bill_total))}</span>
                </button>

                {isOpen && (
                  <div data-testid={`close-day-bill-items-${saleId}`} className="mt-2 rounded-xl bg-muted px-3.5 py-2.5 text-xs">
                    {isBillLoading ? (
                      <p className="text-muted-foreground">กำลังโหลดรายการ...</p>
                    ) : saleError ? (
                      <p role="alert" className="font-semibold text-danger">{saleError}</p>
                    ) : !lines || lines.length === 0 ? (
                      <p className="text-muted-foreground">ไม่พบรายการสินค้าในบิลนี้</p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {lines.map((line) => {
                          const net = Number(line.unit_price) * Number(line.qty) - Number(line.item_discount);
                          return (
                            <li key={line.id} className="flex items-start justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
                              <div className="min-w-0">
                                <p className="truncate font-medium text-foreground">{line.name_snapshot}</p>
                                <p className="tabular-nums text-muted-foreground">
                                  ฿{fmt(Number(line.unit_price))} × {line.qty}
                                  {Number(line.item_discount) > 0 && ` · ส่วนลด ฿${fmt(Number(line.item_discount))}`}
                                </p>
                              </div>
                              <span className="shrink-0 font-semibold tabular-nums text-foreground">฿{fmt(net)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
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
    </Panel>
  );
}
