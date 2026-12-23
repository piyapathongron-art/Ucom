"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/app/_components/Modal";
import {
  Button,
  FormField,
  InlineAlert,
  Input,
  Select,
} from "@/app/_components/ui";
import { toSafeUserError } from "@/lib/errors";
import type { PartPaidFrom, RepairEditValues, RepairRow } from "./types";

export function PartCostModal({
  row,
  cashActive,
  cashReady,
  onClose,
  onSave,
}: {
  row: RepairRow;
  cashActive: boolean;
  cashReady: boolean;
  onClose: () => void;
  onSave: (id: string, cost: string, paidFrom: PartPaidFrom) => Promise<boolean>;
}) {
  // ADR 0010 / 0026: part_cost is write-only for staff and is never prefilled or shown.
  const [cost, setCost] = useState("");
  const [paidFrom, setPaidFrom] = useState<PartPaidFrom | "">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isValidAmount =
    /^\d+(\.\d{1,2})?$/.test(cost.trim()) && Number.isFinite(Number(cost));
  const canSave =
    cashReady && !(cashActive && row.part_paid_at) && Boolean(paidFrom) && isValidAmount && !saving;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paidFrom) {
      setError("กรุณาเลือกวิธีจ่ายค่าอะไหล่");
      return;
    }
    if (!isValidAmount) {
      setError("กรอกจำนวนเงินให้ถูกต้อง ทศนิยมไม่เกิน 2 ตำแหน่ง");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const ok = await onSave(row.id, cost.trim(), paidFrom);
      if (ok) onClose();
    } catch (err) {
      setError(toSafeUserError(err, "บันทึกต้นทุนอะไหล่ไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={row.part_paid_at ? "แก้ไขต้นทุนอะไหล่" : "กรอกต้นทุนอะไหล่"}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="repair-part-cost-form"
            variant="primary"
            isLoading={saving}
            loadingLabel="กำลังบันทึก..."
            disabled={!canSave}
            data-testid={`repair-part-cost-save-${row.id}`}
          >
            บันทึก
          </Button>
        </>
      }
    >
      <form
        id="repair-part-cost-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-3"
      >
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        <div className="rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5">
          <p className="text-sm font-bold text-ink">{row.customer_name}</p>
          <p className="text-xs text-ink-muted">{row.device_desc}</p>
        </div>
        <FormField label="ต้นทุนอะไหล่ (บาท)" required>
          <Input
            type="number"
            numeric
            min="0"
            step="0.01"
            required
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            placeholder="0.00"
            data-testid={`repair-part-cost-input-${row.id}`}
          />
        </FormField>
        <FormField label="จ่ายค่าอะไหล่จาก" required>
          <Select
            aria-label="จ่ายค่าอะไหล่จาก"
            value={paidFrom}
            onChange={(e) => setPaidFrom(e.target.value as PartPaidFrom | "")}
            data-testid={`repair-part-paid-from-${row.id}`}
          >
            <option value="">เลือกวิธีจ่าย</option>
            {cashActive ? (
              <>
                <option value="drawer">เงินเก๊ะ</option>
                <option value="pending">เงินรอฝาก</option>
              </>
            ) : (
              <option value="cash">เงินสด</option>
            )}
            <option value="transfer">โอน</option>
          </Select>
        </FormField>
      </form>
    </Modal>
  );
}

export function EditRepairModal({
  row,
  onClose,
  onSave,
}: {
  row: RepairRow;
  onClose: () => void;
  onSave: (id: string, values: RepairEditValues) => Promise<boolean>;
}) {
  // ADR 0010 / 0026: Only non-cost fields (quoted_price, symptom, customer_phone) are editable here.
  const [quotedPrice, setQuotedPrice] = useState(
    row.quoted_price != null ? String(row.quoted_price) : "",
  );
  const [symptom, setSymptom] = useState(row.symptom ?? "");
  const [customerPhone, setCustomerPhone] = useState(row.customer_phone ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedPrice = quotedPrice.trim();
    const parsedPrice = trimmedPrice === "" ? null : Number(trimmedPrice);
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setError("กรอกราคาที่ตกลงให้ถูกต้อง (ตั้งแต่ 0 บาทขึ้นไป)");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const ok = await onSave(row.id, {
        quoted_price: parsedPrice,
        symptom: symptom.trim() || null,
        customer_phone: customerPhone.trim() || null,
      });
      if (ok) onClose();
    } catch (err) {
      setError(toSafeUserError(err, "แก้ไขข้อมูลงานไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="แก้ไขข้อมูลงาน"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="repair-edit-form"
            variant="primary"
            isLoading={saving}
            loadingLabel="กำลังบันทึก..."
            data-testid={`repair-edit-submit-${row.id}`}
          >
            บันทึก
          </Button>
        </>
      }
    >
      <form
        id="repair-edit-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-3"
      >
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        <div className="rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5">
          <p className="text-sm font-bold text-ink">{row.customer_name}</p>
          <p className="text-xs text-ink-muted">{row.device_desc}</p>
        </div>
        <FormField label="เบอร์โทรลูกค้า">
          <Input
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            placeholder="08x-xxx-xxxx"
            data-testid={`repair-edit-phone-${row.id}`}
          />
        </FormField>
        <FormField label="อาการ">
          <Input
            value={symptom}
            onChange={(e) => setSymptom(e.target.value)}
            data-testid={`repair-edit-symptom-${row.id}`}
          />
        </FormField>
        <FormField label="ราคาที่ตกลง (บาท)">
          <Input
            type="number"
            numeric
            min="0"
            step="0.01"
            value={quotedPrice}
            onChange={(e) => setQuotedPrice(e.target.value)}
            placeholder="0.00"
            data-testid={`repair-edit-quoted-price-${row.id}`}
          />
        </FormField>
      </form>
    </Modal>
  );
}
