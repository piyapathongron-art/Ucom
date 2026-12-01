"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/app/_components/Modal";
import { createClient } from "@/lib/supabase/client";
import { hasSymptom, phoneVariants, SYMPTOM_CHIPS, toggleSymptom } from "./intake";

export type RepairIntakeSave = {
  customer_name: string;
  customer_phone: string | null;
  device_desc: string;
  symptom: string | null;
  quoted_price: number | null;
  note: string | null;
};

const EMPTY = { customerName: "", customerPhone: "", deviceDesc: "", symptom: "", quotedPrice: "", note: "" };
const heading = "text-sm font-bold text-muted-foreground";
type Returning = { key: string; count: number; lastAt: string | null; name: string } | null;

function Field({ label, value, onChange, testId, type = "text", inputMode, isRequired = false, className = "" }: { label: string; value: string; onChange: (v: string) => void; testId: string; type?: string; inputMode?: "tel" | "decimal"; isRequired?: boolean; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-semibold">
        {label}
        {isRequired && <span aria-hidden="true" className="text-danger"> *</span>}
      </span>
      <input type={type} inputMode={inputMode} required={isRequired} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} className="ucom-field h-12 w-full px-4 text-base tabular-nums" />
    </label>
  );
}

// `onSave` resolves true when the job was created; the dialog stays open (keeping the draft) on failure.
export function IntakeForm({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (input: RepairIntakeSave) => Promise<boolean> }) {
  const [draft, setDraft] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [returning, setReturning] = useState<Returning>(null);
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const set = (key: keyof typeof EMPTY) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const canSubmit = draft.customerName.trim() !== "" && draft.deviceDesc.trim() !== "" && !saving;

  // Returning customer (ADR 0035): earlier jobs with this phone; fills the name only while it is empty.
  const variants = phoneVariants(draft.customerPhone);
  const lookupKey = variants.join("|");
  useEffect(() => {
    if (!lookupKey) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      void Promise.resolve(createClient().from("v_pos_repairs").select("customer_name, received_at")
        .in("customer_phone", lookupKey.split("|")).order("received_at", { ascending: false }).limit(50))
        .then((result) => {
          if (!isCurrent) return;
          const jobs = result.error ? [] : result.data ?? [];
          const name = jobs.find((job) => job.customer_name?.trim())?.customer_name?.trim() ?? "";
          setDraft((d) => (d.customerName.trim() || !name ? d : { ...d, customerName: name }));
          setReturning({ key: lookupKey, count: jobs.length, lastAt: jobs[0]?.received_at ?? null, name });
        });
    }, 300);
    return () => { isCurrent = false; clearTimeout(timer); };
  }, [lookupKey]);
  const shown = returning?.key === lookupKey && returning.count > 0 ? returning : null;
  const lastMonth = shown?.lastAt ? new Date(shown.lastAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", month: "short", year: "numeric" }) : "";

  async function submit() {
    if (!canSubmit) return;
    setSaving(true);
    const ok = await onSave({
      customer_name: draft.customerName,
      customer_phone: draft.customerPhone.trim() || null,
      device_desc: draft.deviceDesc,
      symptom: draft.symptom.trim() || null,
      quoted_price: draft.quotedPrice ? Number(draft.quotedPrice) : null,
      note: draft.note.trim() || null,
    });
    setSaving(false);
    if (ok) {
      setDraft(EMPTY);
      setIsNoteOpen(false);
      onClose();
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="รับงานซ่อมใหม่"
      size="md"
      footer={<>
        <span className="mr-auto text-sm text-muted-foreground">* ต้องกรอก</span>
        <button type="button" onClick={onClose} className="ucom-secondary h-12 px-6">ยกเลิก</button>
        <button type="button" onClick={submit} data-testid="intake-submit" disabled={!canSubmit} className="ucom-primary h-12 px-7">
          {saving ? "กำลังบันทึก..." : "รับงาน"}
        </button>
      </>}
    >
      <div className="flex flex-col gap-3">
        <h3 className={heading}>1 · ลูกค้า</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="เบอร์โทร" type="tel" inputMode="tel" value={draft.customerPhone} onChange={set("customerPhone")} testId="intake-customer-phone" />
          <Field label="ชื่อลูกค้า" isRequired value={draft.customerName} onChange={set("customerName")} testId="intake-customer-name" />
        </div>
        {shown && (
          <p role="status" className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-primary">
            ลูกค้าเก่า · เคยซ่อม {shown.count} ครั้ง{lastMonth && ` ล่าสุด ${lastMonth}`}{shown.name && draft.customerName.trim() === shown.name && " — ชื่อตรงกับงานล่าสุด"}
          </p>
        )}
        <h3 className={`${heading} mt-1`}>2 · เครื่องและอาการ</h3>
        <Field label="เครื่อง/รุ่น" isRequired value={draft.deviceDesc} onChange={set("deviceDesc")} testId="intake-device-desc" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="intake-symptom" className="text-sm font-semibold">อาการ</label>
          <div className="flex flex-wrap gap-1.5">
            {SYMPTOM_CHIPS.map((chip) => {
              const isOn = hasSymptom(draft.symptom, chip);
              return (
                <button key={chip} type="button" aria-pressed={isOn} onClick={() => set("symptom")(toggleSymptom(draft.symptom, chip))}
                  className={`min-h-10 rounded-full px-3.5 text-sm font-semibold ${isOn ? "bg-primary text-primary-foreground" : "border border-border bg-background text-foreground"}`}>{chip}</button>
              );
            })}
          </div>
          <textarea id="intake-symptom" rows={2} value={draft.symptom} onChange={(e) => set("symptom")(e.target.value)} data-testid="intake-symptom" className="ucom-field w-full resize-none px-4 py-3 text-base" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ราคาที่ตกลง (บาท)" type="number" inputMode="decimal" value={draft.quotedPrice} onChange={set("quotedPrice")} testId="intake-quoted-price" />
          {/* Phones keep the note behind a link (board RepairIntakeMobileV2); sm+ always shows it. */}
          <Field label="โน้ต" value={draft.note} onChange={set("note")} testId="intake-note" className={isNoteOpen || draft.note ? "" : "hidden sm:block"} />
          {!isNoteOpen && !draft.note && (
            <button type="button" onClick={() => setIsNoteOpen(true)} className="min-h-10 self-start text-left text-sm font-semibold text-primary sm:hidden">+ เพิ่มโน้ต</button>
          )}
        </div>
      </div>
    </Modal>
  );
}
