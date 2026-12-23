"use client";

import { useState } from "react";
import { Badge, Button, InlineAlert, Input, formatBaht } from "@/app/_components/ui";
import { CategoryIcon, ICON_TONE } from "./CategoryIcon";
import type { Carrier, TopupWallet } from "./types";

const QUICK_TOPUP_AMOUNTS = [20, 50, 100, 200, 300, 500] as const;

export function CatalogTopupPanel({
  carriers,
  wallets,
  onAddTopup,
}: {
  carriers: Carrier[];
  wallets: TopupWallet[];
  onAddTopup: (carrier: Carrier, amount: number) => void;
}) {
  const [selectedCarrier, setSelectedCarrier] = useState<Carrier | null>(null);
  const [topupAmount, setTopupAmount] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const walletByCarrierId = new Map(
    wallets.filter((w) => w.carrier_id).map((w) => [w.carrier_id!, w] as const),
  );
  const selectedWallet = selectedCarrier?.id
    ? walletByCarrierId.get(selectedCarrier.id)
    : undefined;

  function submitTopup() {
    if (!selectedCarrier) {
      setValidationError("กรุณาเลือกเครือข่ายก่อน");
      return;
    }
    if (selectedWallet && !selectedWallet.is_initialized) {
      setValidationError("วอลเล็ตค่ายนี้ยังไม่ตั้งยอด กรุณาให้เจ้าของร้านตั้งยอดก่อนขาย");
      return;
    }
    const trimmed = topupAmount.trim();
    const amount = Number(trimmed);
    if (!trimmed || !Number.isFinite(amount) || amount <= 0) {
      setValidationError("กรุณากรอกยอดเติมเงินมากกว่า 0 บาท");
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setValidationError("กรุณากรอกยอดเงินเป็นตัวเลขทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    setValidationError(null);
    onAddTopup(selectedCarrier, amount);
    setSelectedCarrier(null);
    setTopupAmount("");
  }

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">เลือกเครือข่ายที่จะเติมเงิน</h2>
        <span className="text-xs text-ink-muted">ยอดคงเหลือวอลเล็ตแบบเรียลไทม์</span>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {carriers.map((carrier) => {
          const wallet = carrier.id ? walletByCarrierId.get(carrier.id) : undefined;
          const isSelected = selectedCarrier?.id === carrier.id;
          return (
            <button
              key={carrier.id}
              type="button"
              data-testid={`topup-carrier-${carrier.name}`}
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedCarrier(carrier);
                setValidationError(null);
              }}
              className={`ucom-surface flex items-center gap-3 rounded-card border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
                isSelected
                  ? "border-accent bg-surface-elevated ring-1 ring-accent/40"
                  : "border-border-subtle hover:border-accent/60"
              }`}
            >
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${ICON_TONE.topup}`}>
                <CategoryIcon name="topup" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-ink">{carrier.name}</span>
                  {wallet && !wallet.is_initialized && (
                    <Badge tone="warning">ยังไม่ตั้งยอด</Badge>
                  )}
                </div>
                {wallet?.is_initialized && (
                  <p className="num mt-0.5 text-xs text-ink-muted">
                    คงเหลือ {formatBaht(wallet.balance ?? 0)}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {selectedCarrier && (
        <div className="ucom-surface space-y-3 rounded-card border border-border-subtle p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">เติมเงิน {selectedCarrier.name}</span>
            {selectedWallet?.is_initialized && (
              <span className="num text-xs text-ink-muted">
                วอลเล็ตคงเหลือ {formatBaht(selectedWallet.balance ?? 0)}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="ยอดเติมเงินด่วน">
            {QUICK_TOPUP_AMOUNTS.map((preset) => {
              const active = Number(topupAmount) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTopupAmount(String(preset));
                    setValidationError(null);
                  }}
                  className={`num min-h-9 rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-border-control bg-sunken text-ink hover:border-ink-muted"
                  }`}
                >
                  {formatBaht(preset)}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Input
              autoFocus
              type="number"
              numeric
              min="0.01"
              step="0.01"
              placeholder="ยอดเงิน (บาท)"
              value={topupAmount}
              onChange={(e) => {
                setTopupAmount(e.target.value);
                if (validationError) setValidationError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitTopup();
                }
              }}
              data-testid="topup-amount"
              className="!w-44"
            />
            <Button variant="primary" size="md" onClick={submitTopup} data-testid="topup-add">
              เพิ่มเข้าบิล
            </Button>
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                setSelectedCarrier(null);
                setTopupAmount("");
                setValidationError(null);
              }}
            >
              ยกเลิก
            </Button>
          </div>

          {validationError && (
            <InlineAlert tone="danger" testId="topup-validation-error">
              {validationError}
            </InlineAlert>
          )}
        </div>
      )}
    </section>
  );
}
