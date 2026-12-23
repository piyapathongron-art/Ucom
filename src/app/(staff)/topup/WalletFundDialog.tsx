"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/app/_components/Modal";
import { Button, FormField, InlineAlert, Input, Select } from "@/app/_components/ui";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/types/database";

// Owner-only: money the shop places with a carrier (not a customer sale).
export function WalletFundDialog({
  wallets,
  onClose,
  onSaved,
}: {
  wallets: Tables<"v_pos_topup_wallet_balance">[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const supabase = createClient();
  const [carrier, setCarrier] = useState(
    wallets.find((w) => w.is_initialized)?.carrier_id ?? wallets[0]?.carrier_id ?? "",
  );
  const [amount, setAmount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isOpened = Boolean(wallets.find((w) => w.carrier_id === carrier)?.is_initialized);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = amount.trim();
    const value = Number(trimmed);
    if (!carrier || !Number.isFinite(value) || value <= 0 || !/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      setFormError("กรุณากรอกยอดเติมเงินมากกว่า 0 บาท (ทศนิยมไม่เกิน 2 ตำแหน่ง)");
      return;
    }
    if (!isOpened) {
      setFormError("กรุณาตั้งยอดวอลเล็ตค่ายนี้ก่อนเติมเงิน");
      return;
    }
    setFormError(null);
    setSaving(true);
    const { error } = await supabase
      .from("topup_wallet_entries")
      .insert({ carrier_id: carrier, amount: value, occurred_at: new Date().toISOString() });
    setSaving(false);
    if (error) {
      toast.error(toSafeUserError(error, "บันทึกการเติมเงินไม่สำเร็จ"), { duration: Infinity });
      return;
    }
    toast.success("เติมเงินเข้าวอลเล็ตแล้ว");
    onSaved();
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="เติมเงินเข้าวอลเล็ต"
      preventBackdropClose={saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="wallet-fund-form"
            variant="primary"
            data-testid="topup-submit"
            disabled={!isOpened}
            isLoading={saving}
            loadingLabel="กำลังบันทึก..."
          >
            บันทึกเติมเงิน
          </Button>
        </>
      }
    >
      <form id="wallet-fund-form" onSubmit={(e) => void submit(e)} className="space-y-4">
        <p className="text-xs text-ink-muted">
          ยอดสะสมและยอดใช้ไปนับเฉพาะหลังตั้งยอดจริงครั้งแรก
        </p>

        <FormField label="ผู้ให้บริการ" required>
          <Select
            data-testid="topup-carrier"
            value={carrier}
            onChange={(e) => {
              setCarrier(e.target.value);
              setFormError(null);
            }}
          >
            {wallets.map((w) => (
              <option key={w.carrier_id} value={w.carrier_id ?? ""}>
                {w.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="จำนวนเงินเติม (บาท)" required>
          <Input
            type="number"
            numeric
            min="0.01"
            step="0.01"
            data-testid="topup-amount"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="0.00"
          />
        </FormField>

        {!isOpened && <InlineAlert tone="warning">ค่ายนี้ยังไม่ตั้งยอดตั้งต้น</InlineAlert>}
        {formError && <InlineAlert tone="danger">{formError}</InlineAlert>}
      </form>
    </Modal>
  );
}
