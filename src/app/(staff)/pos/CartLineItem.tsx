"use client";

import { useState } from "react";
import { formatBaht } from "@/app/_components/ui";
import type { CartLine } from "./types";

export function CartLineItem({
  line,
  onUpdateLine,
  onRemoveLine,
}: {
  line: CartLine;
  onUpdateLine: (uid: string, patch: Partial<CartLine>) => void;
  onRemoveLine: (uid: string) => void;
}) {
  const hasDiscount =
    line.kind !== "topup" && (line.discount > 0 || line.discountReason.trim().length > 0);
  const [discountOpen, setDiscountOpen] = useState(hasDiscount);
  const showDiscountFields = discountOpen || hasDiscount;

  return (
    <li
      data-testid={`cart-line-${line.kind}`}
      className="border-b border-dashed border-border-subtle py-3 first:pt-0"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="max-w-[14.5rem] text-sm font-semibold leading-5 text-ink">
          {line.kind === "topup" ? `เติมเงิน ${line.carrierName}` : line.name}
        </span>
        <button
          type="button"
          onClick={() => onRemoveLine(line.uid)}
          aria-label="ลบรายการนี้"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-base text-ink-muted transition-colors hover:bg-danger-bg hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
        >
          ×
        </button>
      </div>

      {line.kind === "product" && (
        <div className="mt-1.5 flex items-center gap-2 text-sm">
          <button
            type="button"
            aria-label="ลดจำนวน"
            onClick={() =>
              onUpdateLine(line.uid, {
                qty: Math.max(1, line.qty - 1),
              } as Partial<CartLine>)
            }
            className="ucom-secondary grid h-9 w-9 shrink-0 place-items-center !rounded-full p-0 text-base"
          >
            −
          </button>
          <span className="num min-w-6 text-center text-sm font-semibold text-ink">
            {line.qty}
          </span>
          <button
            type="button"
            aria-label="เพิ่มจำนวน"
            onClick={() =>
              onUpdateLine(line.uid, {
                qty: Math.min(line.maxQty, line.qty + 1),
              } as Partial<CartLine>)
            }
            className="ucom-secondary grid h-9 w-9 shrink-0 place-items-center !rounded-full p-0 text-base"
          >
            +
          </button>
          <span className="num ml-auto text-sm font-semibold text-ink">
            {formatBaht(line.unitPrice * line.qty)}
          </span>
        </div>
      )}

      {line.kind === "device" && (
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-ink-muted">ราคาขาย</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={line.unitPrice === 0 ? "" : String(line.unitPrice)}
            placeholder="0"
            onChange={(e) =>
              onUpdateLine(line.uid, {
                unitPrice: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value) || 0),
              } as Partial<CartLine>)
            }
            data-testid="cart-device-price"
            className="ucom-field num w-32 px-2.5 py-1.5 text-sm"
          />
          <span className="text-xs text-ink-muted">บาท</span>
        </div>
      )}

      {(line.kind === "product" || line.kind === "device") && (
        <div className="mt-2">
          {!showDiscountFields ? (
            <button
              type="button"
              onClick={() => setDiscountOpen(true)}
              className="text-xs font-semibold text-ink-muted hover:text-accent focus-visible:outline-2 focus-visible:outline-border-focus"
            >
              + ส่วนลด
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={line.discount === 0 ? "" : String(line.discount)}
                placeholder="0"
                aria-label="ส่วนลดรายการ"
                onChange={(e) =>
                  onUpdateLine(line.uid, {
                    discount: e.target.value === "" ? 0 : Math.max(0, Number(e.target.value) || 0),
                  } as Partial<CartLine>)
                }
                className="ucom-field num w-20 px-2 py-1.5 text-xs"
              />
              <input
                value={line.discountReason}
                aria-label="เหตุผลส่วนลด"
                onChange={(e) =>
                  onUpdateLine(line.uid, {
                    discountReason: e.target.value,
                  } as Partial<CartLine>)
                }
                placeholder="เหตุผลส่วนลด"
                className="ucom-field flex-1 px-2 py-1.5 text-xs placeholder:text-ink-faint"
              />
              <button
                type="button"
                aria-label="ซ่อนส่วนลดรายการ"
                onClick={() => {
                  onUpdateLine(line.uid, { discount: 0, discountReason: "" } as Partial<CartLine>);
                  setDiscountOpen(false);
                }}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs text-ink-muted hover:bg-surface-elevated hover:text-ink"
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      {line.kind === "topup" && (
        <div className="num mt-1 text-sm font-semibold text-ink">
          {formatBaht(line.amount)}
        </div>
      )}
    </li>
  );
}
