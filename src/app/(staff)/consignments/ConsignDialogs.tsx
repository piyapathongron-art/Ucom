"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/app/_components/Modal";
import {
  Button,
  FormField,
  InlineAlert,
  Input,
  PaymentMethodPicker,
  Select,
  formatBaht,
} from "@/app/_components/ui";
import { useCashStatus } from "@/lib/cash/useCashStatus";
import { FundSelect } from "@/lib/cash/FundSelect";
import { parseMoney } from "@/lib/cash/money";
import type { CashPaymentFund } from "@/lib/cash/types";
import {
  actionLabel,
  fmt,
  money,
  type Action,
  type ActionValues,
  type CaseRow,
} from "./consignTypes";

export { ConsignOpenDialog } from "./ConsignOpenDialog";

export function ConsignActionDialog({
  row,
  action,
  onClose,
  onSubmit,
}: {
  row: CaseRow;
  action: Action;
  onClose: () => void;
  onSubmit: (values: ActionValues) => Promise<boolean>;
}) {
  const [salePrice, setSalePrice] = useState(row.listed_price?.toString() ?? "");
  const [partnerShare, setPartnerShare] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer">("cash");
  const [fund, setFund] = useState<CashPaymentFund>("drawer");
  const [operationId] = useState(() => crypto.randomUUID());
  const cash = useCashStatus();
  const [receivingAccount, setReceivingAccount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const needsPrice = action === "report" || action === "sell";
  const needsMethod = action === "settle" || action === "sell" || action === "pay";

  const parsedPrice = money(salePrice);
  const parsedShare = money(partnerShare);
  const netPreview =
    needsPrice &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0 &&
    Number.isFinite(parsedShare) &&
    parsedShare >= 0
      ? parsedPrice - parsedShare
      : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = money(salePrice);
    const share = money(partnerShare);
    if (
      needsPrice &&
      (!Number.isFinite(price) ||
        price <= 0 ||
        !Number.isFinite(share) ||
        share < 0 ||
        (action === "report" ? share >= price : share > price))
    ) {
      setFormError("กรอกยอดขายและส่วนแบ่งให้ถูกต้อง (ทศนิยมไม่เกิน 2 ตำแหน่ง)");
      return;
    }
    if (
      (action === "settle" || action === "sell") &&
      paymentMethod === "transfer" &&
      !receivingAccount.trim()
    ) {
      setFormError("กรุณาระบุบัญชีที่รับเงินโอน");
      return;
    }
    setFormError(null);
    setSaving(true);
    const ok = await onSubmit({
      salePrice: price,
      partnerShare: share,
      amountText: needsPrice ? parseMoney(salePrice) : "0.00",
      shareText: needsPrice ? parseMoney(partnerShare) : "0.00",
      fund: cash.isActive ? fund : paymentMethod === "cash" ? "drawer" : "transfer",
      operationId,
      paymentMethod:
        action === "pay" && cash.isActive
          ? fund === "transfer"
            ? "transfer"
            : "cash"
          : paymentMethod,
      receivingAccount: receivingAccount.trim(),
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${actionLabel[action]} · ${row.model_name ?? ""}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="consign-action-form"
            variant={action === "return" ? "warning" : "primary"}
            isLoading={saving}
            loadingLabel="กำลังบันทึก..."
            disabled={needsMethod && !cash.isReady}
          >
            {actionLabel[action]}
          </Button>
        </>
      }
    >
      <form id="consign-action-form" onSubmit={(e) => void submit(e)} className="space-y-3">
        {action === "return" && (
          <InlineAlert tone="warning">
            ยืนยันว่าได้รับเครื่องคืนจริง การคืนเครื่องปิดรายการฝากนี้และย้อนสถานะกลับไม่ได้
          </InlineAlert>
        )}
        {action === "settle" && (
          <div className="rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5 text-sm">
            <p className="text-ink-muted">ยอดสุทธิที่ต้องรับเต็มยอด</p>
            <p className="num mt-0.5 text-lg font-bold text-ink">{fmt(row.receivable_amount)}</p>
          </div>
        )}
        {action === "pay" && (
          <div className="rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5 text-sm">
            <p className="text-ink-muted">ยอดที่ต้องจ่ายเจ้าของเครื่อง</p>
            <p className="num mt-0.5 text-lg font-bold text-ink">{fmt(row.partner_share)}</p>
          </div>
        )}
        {needsPrice && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="ราคาที่ขายจริง (บาท)" required>
                <Input
                  type="number"
                  numeric
                  min="0.01"
                  step="0.01"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                />
              </FormField>
              <FormField
                label={action === "report" ? "ส่วนแบ่งคู่ค้า (บาท)" : "ยอดที่ต้องจ่ายเจ้าของเครื่อง (บาท)"}
                required
              >
                <Input
                  type="number"
                  numeric
                  min="0"
                  step="0.01"
                  value={partnerShare}
                  onChange={(e) => setPartnerShare(e.target.value)}
                />
              </FormField>
            </div>
            {netPreview !== null && (
              <div
                data-testid="consign-net-preview"
                className="flex items-center justify-between rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5 text-sm"
              >
                <span className="text-ink-muted">
                  {action === "report" ? "ยอดสุทธิที่ร้านจะได้รับ" : "ยอดสุทธิส่วนของร้าน"}
                </span>
                <span className={`num font-bold ${netPreview < 0 ? "text-danger" : "text-ink"}`}>
                  {formatBaht(netPreview)}
                </span>
              </div>
            )}
          </>
        )}
        {needsMethod && (
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-ink-muted">
              ช่องทาง{action === "pay" ? "จ่าย" : "รับ"}เงิน
            </span>
            {action === "pay" ? (
              cash.isActive ? (
                <FundSelect value={fund} onChange={setFund} />
              ) : (
                <Select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as "cash" | "transfer")}
                >
                  <option value="cash">เงินสด</option>
                  <option value="transfer">โอน</option>
                </Select>
              )
            ) : (
              <PaymentMethodPicker
                paymentMethod={paymentMethod}
                receivingAccount={receivingAccount}
                onChange={({ paymentMethod: nextMethod, receivingAccount: nextAcc }) => {
                  setPaymentMethod(nextMethod);
                  setReceivingAccount(nextAcc);
                }}
                disabled={saving}
                testIdPrefix="consign"
              />
            )}
          </div>
        )}
        {formError && <InlineAlert tone="danger">{formError}</InlineAlert>}
        {needsMethod && cash.error && <InlineAlert tone="danger">{cash.error}</InlineAlert>}
      </form>
    </Modal>
  );
}
