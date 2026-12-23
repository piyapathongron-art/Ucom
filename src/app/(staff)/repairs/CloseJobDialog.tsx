"use client";

import { useState, useRef, useEffect, type FormEvent } from "react";
import { Modal } from "@/app/_components/Modal";
import {
  Button,
  FormField,
  InlineAlert,
  Input,
  PaymentMethodPicker,
  type PaymentMethod,
} from "@/app/_components/ui";
import { toSafeUserError } from "@/lib/errors";
import { parseMoney } from "@/lib/cash/money";
import type { RepairRow } from "./types";

export type CloseJobPayload = {
  client_uuid: string;
  payment_method: string;
  receiving_account: string | null;
  note: string | null;
  items: [
    {
      kind: "service";
      name: string;
      unit_price: string;
      qty: 1;
    }
  ];
};

// `onSubmit` resolves true when the bill was issued; on failure the dialog stays open for a retry
// (same client_uuid, so a retry after a lost response cannot double-bill).
export function CloseJobDialog({
  row,
  onClose,
  onSubmit,
}: {
  row: RepairRow;
  onClose: () => void;
  onSubmit: (payload: CloseJobPayload) => Promise<boolean>;
}) {
  const [unitPrice, setUnitPrice] = useState(String(row.quoted_price ?? 0));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [receivingAccount, setReceivingAccount] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsZeroConfirm, setNeedsZeroConfirm] = useState(false);

  const clientUuidRef = useRef<string>("");
  useEffect(() => {
    clientUuidRef.current = crypto.randomUUID();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let price: string;
    try {
      price = parseMoney(unitPrice);
    } catch {
      setError("กรอกราคาตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    if (price === "0.00" && !needsZeroConfirm) {
      setError(null);
      setNeedsZeroConfirm(true);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const ok = await onSubmit({
        client_uuid: clientUuidRef.current,
        payment_method: paymentMethod,
        receiving_account:
          paymentMethod === "transfer" ? receivingAccount.trim() || null : null,
        note: note.trim() || null,
        items: [
          {
            kind: "service",
            name: `ค่าซ่อม ${row.device_desc}`,
            unit_price: price,
            qty: 1,
          },
        ],
      });
      if (ok) onClose();
    } catch (err) {
      setError(toSafeUserError(err, "ออกบิลและปิดงานไม่สำเร็จ"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="ปิดงานและออกบิล"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="repair-close-form"
            variant={needsZeroConfirm ? "warning" : "primary"}
            isLoading={submitting}
            loadingLabel="กำลังบันทึก..."
            data-testid="close-submit"
          >
            {needsZeroConfirm ? "ยืนยันปิดงานราคา ฿0" : "ออกบิลและปิดงาน"}
          </Button>
        </>
      }
    >
      <form
        id="repair-close-form"
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="close-dialog"
        className="space-y-3"
      >
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        {needsZeroConfirm && (
          <InlineAlert tone="warning" testId="close-zero-confirm">
            ยืนยันปิดงานราคา ฿0? กดปุ่มยืนยันอีกครั้งเพื่อออกบิลยอด ฿0
          </InlineAlert>
        )}
        <div className="rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5">
          <p className="text-sm font-bold text-ink">{row.customer_name}</p>
          <p className="text-xs text-ink-muted">{row.device_desc}</p>
        </div>

        <FormField label="ราคา (บาท)" required>
          <Input
            type="number"
            numeric
            min="0"
            step="0.01"
            required
            value={unitPrice}
            onChange={(e) => {
              setUnitPrice(e.target.value);
              setNeedsZeroConfirm(false);
            }}
            data-testid="close-unit-price"
          />
        </FormField>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-muted">
            วิธีชำระเงิน
          </span>
          <PaymentMethodPicker
            paymentMethod={paymentMethod}
            receivingAccount={receivingAccount}
            onChange={({ paymentMethod: nextMethod, receivingAccount: nextAcc }) => {
              setPaymentMethod(nextMethod);
              setReceivingAccount(nextAcc);
            }}
            disabled={submitting}
            testIdPrefix="close"
          />
        </div>

        <FormField label="โน้ต">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            data-testid="close-note"
          />
        </FormField>
      </form>
    </Modal>
  );
}
