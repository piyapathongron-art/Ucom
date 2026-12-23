"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { Button, InlineAlert, PaymentMethodPicker, formatBaht } from "@/app/_components/ui";
import { CartChangeCalculator } from "./CartChangeCalculator";
import { CartHeldBillsBar } from "./CartHeldBillsBar";
import { CartLineItem } from "./CartLineItem";
import { MAX_HELD_BILLS, type HeldBill } from "./holdBills";
import { lineTotal, type CartDraft, type CartLine } from "./types";

export function Cart({
  lines,
  draft,
  heldBills,
  onDraftChange,
  onUpdateLine,
  onRemoveLine,
  onClearCart,
  onHoldBill,
  onResumeBill,
  onDeleteHeldBill,
  onSubmit,
  submitting,
  error,
}: {
  lines: CartLine[];
  draft: CartDraft;
  heldBills: HeldBill[];
  onDraftChange: (patch: Partial<CartDraft>) => void;
  onUpdateLine: (uid: string, patch: Partial<CartLine>) => void;
  onRemoveLine: (uid: string) => void;
  onClearCart: () => void;
  onHoldBill: () => void;
  onResumeBill: (id: string) => void;
  onDeleteHeldBill: (id: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
}) {
  const [discountOpen, setDiscountOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const itemsTotal = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const billDiscountNum = Number(draft.billDiscount) || 0;
  const total = itemsTotal - billDiscountNum;
  const isNegativeTotal = total < 0;

  const showBillDiscount =
    discountOpen || draft.billDiscount.trim() !== "" || draft.billDiscountReason.trim() !== "";
  const showNote = noteOpen || draft.note.trim() !== "";

  function requestClearCart() {
    if (lines.length === 0) return;
    if (lines.length >= 2) {
      setConfirmClearOpen(true);
      return;
    }
    onClearCart();
    setDiscountOpen(false);
    setNoteOpen(false);
  }

  return (
    <aside className="flex h-full min-h-0 w-[21rem] min-w-[21rem] flex-col border-l border-border-subtle bg-surface xl:w-[23rem] xl:min-w-[23rem]">
      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
        <h2 className="text-base font-semibold tracking-tight text-ink">
          ตะกร้า{" "}
          <span className="num text-xs font-normal text-ink-muted">
            ({lines.length} รายการ)
          </span>
        </h2>
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={lines.length === 0 || heldBills.length >= MAX_HELD_BILLS || submitting}
            onClick={() => {
              onHoldBill();
              setDiscountOpen(false);
              setNoteOpen(false);
            }}
            data-testid="cart-hold-bill"
            className="!min-h-8 !px-2.5"
          >
            พักบิล
          </Button>
          <Button
            variant="ghost-danger"
            size="sm"
            disabled={lines.length === 0 || submitting}
            onClick={requestClearCart}
            data-testid="cart-clear"
            className="!min-h-8 !px-2.5"
          >
            ล้างตะกร้า
          </Button>
        </div>
      </div>

      <CartHeldBillsBar
        heldBills={heldBills}
        onResume={onResumeBill}
        onDelete={onDeleteHeldBill}
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {lines.length === 0 && (
          <div className="rounded-card border border-dashed border-border-control px-4 py-10 text-center">
            <p className="text-sm font-medium text-ink">ยังไม่มีรายการในบิล</p>
            <p className="mt-1 text-xs text-ink-muted">
              เลือกสินค้าจากฝั่งซ้ายหรือสแกนบาร์โค้ดเพื่อเริ่มขาย
            </p>
          </div>
        )}
        <ul className="space-y-2" data-testid="cart-lines" data-count={lines.length}>
          {lines.map((line) => (
            <CartLineItem
              key={line.uid}
              line={line}
              onUpdateLine={onUpdateLine}
              onRemoveLine={onRemoveLine}
            />
          ))}
        </ul>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-border-subtle bg-background px-4 py-3">
        {error && (
          <InlineAlert tone="danger" testId="checkout-error">
            {error}
          </InlineAlert>
        )}
        {isNegativeTotal && (
          <InlineAlert tone="danger" testId="checkout-negative-error">
            ยอดสุทธิต้องไม่ติดลบ กรุณาปรับส่วนลดก่อนปิดบิล
          </InlineAlert>
        )}

        <PaymentMethodPicker
          allowThaiChoyThai
          compact
          disabled={submitting}
          paymentMethod={draft.paymentMethod}
          receivingAccount={draft.receivingAccount}
          onChange={({ paymentMethod, receivingAccount }) =>
            onDraftChange({ paymentMethod, receivingAccount })
          }
        />

        {draft.paymentMethod === "cash" && lines.length > 0 && (
          <CartChangeCalculator
            total={total}
            receivedAmount={draft.receivedAmount}
            onChangeReceived={(receivedAmount) => onDraftChange({ receivedAmount })}
          />
        )}

        <div className="flex flex-wrap items-center gap-3">
          {!showBillDiscount && (
            <button
              type="button"
              data-testid="cart-toggle-discount"
              onClick={() => setDiscountOpen(true)}
              className="text-xs font-semibold text-ink-muted hover:text-accent focus-visible:outline-2 focus-visible:outline-border-focus"
            >
              + ส่วนลด
            </button>
          )}
          {!showNote && (
            <button
              type="button"
              data-testid="cart-toggle-note"
              onClick={() => setNoteOpen(true)}
              className="text-xs font-semibold text-ink-muted hover:text-accent focus-visible:outline-2 focus-visible:outline-border-focus"
            >
              + โน้ต
            </button>
          )}
        </div>

        {showBillDiscount && (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              value={draft.billDiscount}
              onChange={(e) => onDraftChange({ billDiscount: e.target.value })}
              placeholder="0"
              aria-label="ส่วนลดท้ายบิล"
              className="ucom-field num w-24 px-2.5 py-1.5 text-xs"
            />
            <input
              value={draft.billDiscountReason}
              onChange={(e) => onDraftChange({ billDiscountReason: e.target.value })}
              placeholder="เหตุผลส่วนลดท้ายบิล"
              aria-label="เหตุผลส่วนลดท้ายบิล"
              className="ucom-field flex-1 px-2.5 py-1.5 text-xs placeholder:text-ink-faint"
            />
            <button
              type="button"
              aria-label="ซ่อนส่วนลดท้ายบิล"
              onClick={() => {
                onDraftChange({ billDiscount: "", billDiscountReason: "" });
                setDiscountOpen(false);
              }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              ×
            </button>
          </div>
        )}

        {showNote && (
          <div className="flex items-center gap-1.5">
            <input
              value={draft.note}
              onChange={(e) => onDraftChange({ note: e.target.value })}
              data-testid="bill-note"
              placeholder="โน้ตท้ายบิล"
              aria-label="โน้ตท้ายบิล"
              className="ucom-field flex-1 px-2.5 py-1.5 text-xs placeholder:text-ink-faint"
            />
            <button
              type="button"
              aria-label="ซ่อนโน้ตท้ายบิล"
              onClick={() => {
                onDraftChange({ note: "" });
                setNoteOpen(false);
              }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              ×
            </button>
          </div>
        )}

        <div className="border-t border-dashed border-border-subtle pt-2.5">
          {billDiscountNum > 0 && (
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>ยอดรวมก่อนส่วนลด</span>
              <span className="num">{formatBaht(itemsTotal)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-base font-semibold text-ink">ยอดสุทธิ</span>
            <span className="num text-2xl font-bold text-accent">{formatBaht(total)}</span>
          </div>
        </div>

        <Button
          variant="primary"
          size="lg"
          data-testid="checkout-submit"
          isLoading={submitting}
          loadingLabel="กำลังบันทึก..."
          disabled={lines.length === 0 || isNegativeTotal || submitting}
          onClick={onSubmit}
          className="w-full"
        >
          ปิดบิล
        </Button>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="ล้างรายการในตะกร้า?"
        confirmLabel="ล้างตะกร้า"
        tone="danger"
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearCart();
          setDiscountOpen(false);
          setNoteOpen(false);
        }}
      >
        <p className="text-sm text-ink">
          ต้องการลบทั้ง {lines.length} รายการออกจากตะกร้าปัจจุบันใช่หรือไม่?
        </p>
      </ConfirmDialog>
    </aside>
  );
}
