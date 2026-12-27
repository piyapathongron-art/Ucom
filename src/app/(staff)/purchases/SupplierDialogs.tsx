"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Modal } from "@/app/_components/Modal";
import { cashWrite } from "@/lib/cash/client";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/lib/types/database";
import { fmtMoney, todayInBangkok } from "../sf-commissions/utils";
import { amountText, entryProblem, isCash, PAY_SOURCES, payMethod, type PaySource, type SupplierEntryKind } from "./supplierAccount";

export type Supplier = Tables<"v_supplier_summary">;
export type SupplierDebt = Tables<"v_supplier_debts">;
type Returnable = Tables<"v_supplier_returnable">;

const label = "mb-1.5 block text-sm font-semibold text-foreground";
const input = "ucom-field h-12 w-full px-4 text-base";
const UNSURE = "ยังไม่แน่ใจว่าบันทึกสำเร็จ กดบันทึกอีกครั้งได้ รายการจะไม่ซ้ำ";
const TITLE: Record<SupplierEntryKind, string> = { opening: "ยอดยกมา", payment: "จ่ายเงินร้าน", refund: "รับเงินคืนจากร้าน", adjustment: "ปรับยอด" };

export function PaySourceSelect({ value, onChange, cash = true, testId }: { value: PaySource; onChange: (source: PaySource) => void; cash?: boolean; testId: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as PaySource)} data-testid={testId} className={input}>
      {PAY_SOURCES.filter((s) => cash || !isCash(s.value)).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
    </select>
  );
}

function DialogFrame({ title, error, isBusy, canSave = true, submitLabel = "บันทึก", onClose, onSave, children }: {
  title: string; error: string | null; isBusy: boolean; canSave?: boolean; submitLabel?: string; onClose: () => void; onSave: () => void; children: ReactNode;
}) {
  return (
    <Modal open onClose={onClose} title={title} footer={<div className="flex w-full flex-wrap justify-end gap-3">
      {/* Inside the dialog: a toast would sit behind a modal <dialog>. */}
      {error && <p role="alert" data-testid="supplier-error" className="w-full rounded-2xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
      <button type="button" onClick={onClose} className="ucom-secondary min-h-12 px-5">ยกเลิก</button>
      <button type="button" onClick={onSave} disabled={isBusy || !canSave} data-testid="supplier-submit" className="ucom-primary min-h-12 px-6 disabled:opacity-40">{isBusy ? "กำลังบันทึก…" : submitLabel}</button>
    </div>}>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </Modal>
  );
}

// Opening balance, payment, refund and adjustment. `supplier` is null for the opening balance of a shop not in the list yet.
export function SupplierEntryDialog({ kind, supplier, debt, onClose, onSaved }: {
  kind: SupplierEntryKind; supplier: Supplier | null; debt?: SupplierDebt; onClose: () => void; onSaved: () => void;
}) {
  const supabase = createClient();
  const today = todayInBangkok();
  const [clientId] = useState(() => crypto.randomUUID());
  const balance = supplier?.balance ?? 0;
  const limit = kind === "refund" ? Math.max(-balance, 0) : debt ? debt.open_amount ?? 0 : Math.max(balance, 0);
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(kind === "payment" || kind === "refund" ? String(limit) : "");
  const [source, setSource] = useState<PaySource>("transfer");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const hasMoney = kind === "payment" || kind === "refund";

  async function save() {
    const problem = !supplier && !name.trim() ? "ต้องระบุชื่อร้าน" : entryProblem(kind, amount, note, date, today, limit);
    if (problem) return setError(problem);
    setIsBusy(true);
    setError(null);
    const entry = {
      client_id: clientId, kind, entry_date: date, amount: amountText(amount)!, note, reference,
      ...(supplier ? { supplier_id: supplier.id! } : { supplier_name: name.trim() }),
      ...(hasMoney ? { method: payMethod(source) } : {}),
      ...(debt?.bill_id ? { bill_id: debt.bill_id } : {}),
    };
    const direct = () => supabase.rpc("rpc_supplier_record", { payload: entry });
    const { error: saveError } = kind === "payment" && isCash(source)
      ? await cashWrite(`supplier_pay:${supplier!.id}`, "supplier_pay", { fund: source, entry }, direct)
      : await direct();
    setIsBusy(false);
    if (saveError) return setError(toSafeUserError(saveError, UNSURE));
    toast.success("บันทึกแล้ว");
    onSaved();
  }

  return (
    <DialogFrame title={`${TITLE[kind]}${supplier ? ` · ${supplier.name}` : "ร้านใหม่"}`} error={error} isBusy={isBusy} onClose={onClose} onSave={() => void save()}>
      {!supplier && (
        <label className="block sm:col-span-2"><span className={label}>ชื่อร้าน</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} data-testid="supplier-name" className={input} /></label>
      )}
      {hasMoney && <p className="rounded-2xl bg-muted/60 px-4 py-3 text-sm sm:col-span-2">
        {kind === "refund" ? "เครดิตที่มีกับร้านนี้" : debt ? `บิล ${debt.bill_no ?? "ไม่มีเลขที่"} ค้างอยู่` : "ค้างทั้งหมด"} <b className="tabular-nums">฿{fmtMoney(limit)}</b>
        {kind === "payment" && !debt && " · ระบบตัดบิลที่ครบกำหนดก่อนให้เอง"}
      </p>}
      <label className="block"><span className={label}>{kind === "adjustment" ? "ยอดปรับ (+ เพิ่มหนี้ / - ลดหนี้)" : "จำนวนเงิน"}</span>
        <input inputMode={kind === "adjustment" ? "text" : "decimal"} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="supplier-amount" className={input} /></label>
      <label className="block"><span className={label}>วันที่</span>
        <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={input} /></label>
      {hasMoney && <>
        <label className="block"><span className={label}>{kind === "refund" ? "รับเงินเข้า" : "จ่ายจาก"}</span>
          <PaySourceSelect value={source} onChange={setSource} cash={kind === "payment"} testId="supplier-source" /></label>
        <label className="block"><span className={label}>เลขอ้างอิง (ไม่บังคับ)</span>
          <input value={reference} onChange={(e) => setReference(e.target.value)} className={input} /></label>
      </>}
      <label className="block sm:col-span-2"><span className={label}>{kind === "adjustment" ? "เหตุผล (บังคับ)" : "หมายเหตุ (ไม่บังคับ)"}</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} data-testid="supplier-note" className={input} /></label>
    </DialogFrame>
  );
}

export function SupplierReturnDialog({ supplier, onClose, onSaved }: { supplier: Supplier; onClose: () => void; onSaved: () => void }) {
  const supabase = createClient();
  const today = todayInBangkok();
  const [clientId] = useState(() => crypto.randomUUID());
  const [items, setItems] = useState<Returnable[] | null>(null);
  const [lineId, setLineId] = useState("");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const line = items?.find((i) => i.id === lineId);

  useEffect(() => {
    void supabase.from("v_supplier_returnable").select("*").eq("supplier_id", supplier.id!).gt("qty_left", 0)
      .order("bill_date", { ascending: false }).order("bill_id").order("position")
      .then(({ data, error: loadError }) => {
        if (loadError) return setError(toSafeUserError(loadError, "โหลดของที่คืนได้ไม่สำเร็จ"));
        setItems(data);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (!line) return;
    if (!/^[1-9]\d*$/.test(qty) || Number(qty) > (line.qty_left ?? 0)) return setError(`คืนได้ 1 ถึง ${line.qty_left}`);
    setIsBusy(true);
    setError(null);
    const { error: saveError } = await supabase.rpc("rpc_supplier_return", { payload: { client_id: clientId, line_id: line.id!, qty, entry_date: today, note } });
    setIsBusy(false);
    if (saveError) return setError(toSafeUserError(saveError, UNSURE));
    toast.success("คืนของแล้ว สต็อกและยอดค้างลดลง");
    onSaved();
  }

  return (
    <DialogFrame title={`คืนของ · ${supplier.name}`} error={error} isBusy={isBusy} canSave={!!line} submitLabel="ยืนยันคืนของ" onClose={onClose} onSave={() => void save()}>
      <label className="block sm:col-span-2"><span className={label}>ของที่จะคืน</span>
        <select value={lineId} onChange={(e) => { setLineId(e.target.value); setQty("1"); }} data-testid="supplier-return-line" className={input}>
          <option value="" disabled>{items === null ? "กำลังโหลด…" : items.length ? "เลือกรายการ" : "ไม่มีของที่คืนได้"}</option>
          {items?.map((i) => <option key={i.id} value={i.id!}>{`บิล ${i.bill_no ?? "ไม่มีเลขที่"} · ${i.name}${i.imei ? ` · ${i.imei}` : ` · เหลือ ${i.qty_left}`}`}</option>)}
        </select></label>
      {line && line.kind !== "device" && <label className="block"><span className={label}>จำนวน (ไม่เกิน {line.qty_left})</span>
        <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} data-testid="supplier-return-qty" className={input} /></label>}
      {line && <p className="self-end rounded-2xl bg-muted/60 px-4 py-3 text-sm">ลดยอดค้างประมาณ <b className="tabular-nums">฿{fmtMoney((line.unit_cost ?? 0) * (Number(qty) || 0))}</b></p>}
      <label className="block sm:col-span-2"><span className={label}>หมายเหตุ (ไม่บังคับ)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} className={input} /></label>
    </DialogFrame>
  );
}

export function SupplierNameDialog({ supplier, onClose, onSaved }: { supplier: Supplier; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(supplier.name ?? "");
  const [phone, setPhone] = useState(supplier.phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function save() {
    setIsBusy(true);
    setError(null);
    const { error: saveError } = await createClient().rpc("rpc_update_supplier", { p_id: supplier.id!, p_name: name, p_phone: phone });
    setIsBusy(false);
    if (saveError) return setError(toSafeUserError(saveError, "บันทึกไม่สำเร็จ กรุณาลองใหม่"));
    toast.success("แก้ไขข้อมูลร้านแล้ว");
    onSaved();
  }

  return (
    <DialogFrame title="แก้ชื่อและเบอร์โทร" error={error} isBusy={isBusy} canSave={name.trim() !== ""} onClose={onClose} onSave={() => void save()}>
      <label className="block"><span className={label}>ชื่อ</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} data-testid="supplier-name" className={input} /></label>
      <label className="block"><span className={label}>เบอร์โทร</span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} data-testid="supplier-phone" className={input} /></label>
    </DialogFrame>
  );
}
