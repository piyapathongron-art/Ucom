"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/app/_components/Modal";
import { Button, FormField, Input } from "@/app/_components/ui";

export type RepairIntakeSave = {
  customer_name: string;
  customer_phone: string | null;
  device_desc: string;
  symptom: string | null;
  quoted_price: number | null;
  note: string | null;
};

const EMPTY = {
  customerName: "",
  customerPhone: "",
  deviceDesc: "",
  symptom: "",
  quotedPrice: "",
  note: "",
};

// `onSave` resolves true when the job was created; the dialog stays open (keeping the draft) on failure.
export function IntakeForm({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (input: RepairIntakeSave) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const canSubmit =
    draft.customerName.trim() !== "" &&
    draft.deviceDesc.trim() !== "" &&
    !saving;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    const ok = await onSave({
      customer_name: draft.customerName.trim(),
      customer_phone: draft.customerPhone.trim() || null,
      device_desc: draft.deviceDesc.trim(),
      symptom: draft.symptom.trim() || null,
      quoted_price: draft.quotedPrice.trim() ? Number(draft.quotedPrice) : null,
      note: draft.note.trim() || null,
    });
    setSaving(false);
    if (ok) {
      setDraft(EMPTY);
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="รับงานซ่อมใหม่"
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="repair-intake-form"
            variant="primary"
            isLoading={saving}
            loadingLabel="กำลังบันทึก..."
            disabled={!canSubmit}
            data-testid="intake-submit"
          >
            รับงาน
          </Button>
        </>
      }
    >
      <form
        id="repair-intake-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-3 sm:grid-cols-2"
      >
        <FormField label="ชื่อลูกค้า" required>
          <Input
            required
            value={draft.customerName}
            onChange={(e) => set("customerName")(e.target.value)}
            data-testid="intake-customer-name"
          />
        </FormField>
        <FormField label="เบอร์โทร">
          <Input
            type="tel"
            value={draft.customerPhone}
            onChange={(e) => set("customerPhone")(e.target.value)}
            placeholder="08x-xxx-xxxx"
            data-testid="intake-customer-phone"
          />
        </FormField>
        <FormField label="เครื่อง/รุ่น" required>
          <Input
            required
            value={draft.deviceDesc}
            onChange={(e) => set("deviceDesc")(e.target.value)}
            data-testid="intake-device-desc"
          />
        </FormField>
        <FormField label="อาการ">
          <Input
            value={draft.symptom}
            onChange={(e) => set("symptom")(e.target.value)}
            data-testid="intake-symptom"
          />
        </FormField>
        <FormField label="ราคาที่ตกลง (บาท)">
          <Input
            type="number"
            numeric
            min="0"
            step="0.01"
            value={draft.quotedPrice}
            onChange={(e) => set("quotedPrice")(e.target.value)}
            placeholder="0.00"
            data-testid="intake-quoted-price"
          />
        </FormField>
        <FormField label="โน้ต">
          <Input
            value={draft.note}
            onChange={(e) => set("note")(e.target.value)}
            data-testid="intake-note"
          />
        </FormField>
      </form>
    </Modal>
  );
}
