"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/app/_components/Modal";
import { cashWrite } from "@/lib/cash/client";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { orIlike } from "@/lib/supabase/pagination";
import type { Tables } from "@/lib/types/database";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { fmtMoney, todayInBangkok } from "../sf-commissions/utils";
import { billTotal, isBlank, linePayload, looksLikeImei, money, rowProblems, type PurchaseRow } from "./purchaseRows";
import { PaySourceSelect } from "./SupplierDialogs";
import { isCash, payMethod, type PaySource } from "./supplierAccount";

export type PurchaseBill = Tables<"v_purchase_bills">;
export type PurchaseLine = Tables<"v_purchase_bill_lines">;
type StockProduct = Pick<Tables<"v_pos_stock">, "id" | "name" | "code" | "price" | "qty" | "cost">;

// React keys only (never persisted).
let rowKeySeed = 0;
const newRow = (over: Partial<PurchaseRow>): PurchaseRow =>
  ({ key: ++rowKeySeed, id: null, kind: "device", productId: null, code: "", name: "", qty: "1", price: "", sell: "", isLocked: false, ...over });
const productRow = (p: StockProduct) =>
  newRow({ kind: "product", productId: p.id, code: p.code ?? "", name: p.name ?? "", price: p.cost ? String(p.cost) : "", sell: String(p.price ?? "") });
// The next phone usually repeats the one above it; only the IMEI differs.
const nextPhone = (rows: PurchaseRow[], code = "") => {
  const last = rows.findLast((r) => r.kind === "device");
  return newRow({ code, name: last?.name ?? "", price: last?.price ?? "", sell: last?.sell ?? "" });
};

const label = "mb-1.5 block text-sm font-semibold text-foreground";
const input = "ucom-field h-12 w-full px-4 text-base";
const cell = "ucom-field h-11 w-full px-3 text-sm disabled:opacity-60";
const cellLabel = "mb-1 block text-xs font-semibold text-muted-foreground";

// Receive, view and edit share one form. Mounted only while open, so the scanner listens only then.
export function PurchaseBillDialog({ bill, lines, isOwner, canEdit, onClose, onSaved }: {
  bill: PurchaseBill | null;
  lines: PurchaseLine[];
  isOwner: boolean;
  canEdit: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const supabase = createClient();
  // One id per opened form: pressing save again after a lost connection cannot add the stock twice.
  const [clientId] = useState(() => crypto.randomUUID());
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [supplier, setSupplier] = useState(bill?.supplier_name ?? "");
  const [isPerson, setIsPerson] = useState(false);
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<PaySource>("transfer");
  const [billNo, setBillNo] = useState(bill?.bill_no ?? "");
  const [billDate, setBillDate] = useState(bill?.bill_date ?? todayInBangkok());
  const [dueDate, setDueDate] = useState(bill?.due_date ?? "");
  const [discount, setDiscount] = useState(bill?.discount ? String(bill.discount) : "");
  const [shipping, setShipping] = useState(bill?.shipping ? String(bill.shipping) : "");
  const [note, setNote] = useState(bill?.note ?? "");
  const [rows, setRows] = useState<PurchaseRow[]>(() => bill
    ? lines.map((l) => newRow({
      id: l.id, kind: l.kind as PurchaseRow["kind"], productId: l.product_id, code: l.imei ?? l.sku ?? "", name: l.name ?? "",
      qty: String(l.qty), price: String(l.unit_price), sell: String(l.sell_price ?? ""), isLocked: !!l.is_locked,
    }))
    : [newRow({})]);
  const [productSearch, setProductSearch] = useState("");
  const deferredProductSearch = useDeferredValue(productSearch);
  const [found, setFound] = useState<StockProduct[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  // Shown inside the dialog: a toast would sit behind a modal <dialog>, unreadable and unclickable.
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.from("v_suppliers").select("name").eq("type", "shop").order("name").then(({ data }) => setSuppliers((data ?? []).map((s) => s.name ?? "")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let isCurrent = true;
    const filter = orIlike(["name", "code"], deferredProductSearch);
    if (!filter) return;
    void supabase.from("v_pos_stock").select("id, name, code, price, qty, cost").eq("kind", "product").or(filter).order("name").limit(6)
      .then(({ data }) => { if (isCurrent) setFound(data ?? []); });
    return () => { isCurrent = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deferredProductSearch]);

  const patch = (key: number, change: Partial<PurchaseRow>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const add = (row: PurchaseRow) => setRows((prev) => [...prev.filter((r) => !isBlank(r)), row]);

  // Scanning goods already on the bill counts one more of them.
  function addProduct(product: StockProduct) {
    setRows((prev) => {
      const same = prev.find((r) => r.productId === product.id);
      if (!same) return [...prev.filter((r) => !isBlank(r)), productRow(product)];
      if (same.isLocked) return prev;
      return prev.map((r) => (r === same ? { ...r, qty: String((Number(r.qty) || 0) + 1) } : r));
    });
    setProductSearch("");
  }

  useBarcodeScanner((code) => {
    if (!canEdit || isSaving) return;
    setError(null);
    if (looksLikeImei(code)) {
      return setRows((prev) => {
        const last = prev[prev.length - 1];
        if (last && !last.isLocked && last.kind === "device" && !last.code.trim()) return prev.map((r) => (r === last ? { ...r, code } : r));
        return [...prev, nextPhone(prev, code)];
      });
    }
    void (async () => {
      const { data, error: lookupError } = await supabase.from("v_pos_stock").select("id, name, code, price, qty, cost").eq("kind", "product").eq("code", code).limit(1);
      if (lookupError) return setError(toSafeUserError(lookupError, `ค้นหารหัส ${code} ไม่สำเร็จ กรุณายิงใหม่`));
      if (data[0]) return addProduct(data[0]);
      add(newRow({ kind: "product", code }));
    })();
  });

  const problems = rowProblems(rows);
  const used = rows.filter((r) => !isBlank(r));
  const total = billTotal(used, discount, shipping);
  const hasLocked = rows.some((r) => r.isLocked);
  const isAmountOk = [discount, shipping].every((v) => v.trim() === "" || money(v) !== null) && total >= 0;
  const canSubmit = canEdit && !isSaving && supplier.trim() !== "" && billDate !== "" && used.length > 0 && Object.keys(problems).length === 0 && isAmountOk && (!isPerson || (phone.trim() !== "" && total > 0));

  async function submit() {
    if (!canSubmit) return;
    setIsSaving(true);
    setError(null);
    const payload = {
      ...(bill && supplier.trim() === bill.supplier_name ? { supplier_id: bill.supplier_id! } : { supplier_name: supplier.trim() }),
      bill_no: billNo, bill_date: billDate, due_date: isPerson ? "" : dueDate, note,
      discount: discount.trim(), shipping: shipping.trim(), lines: used.map(linePayload),
    };
    const received = {
      ...payload, client_id: clientId,
      ...(isPerson ? { supplier_type: "person", supplier_phone: phone.trim(), payment: { method: payMethod(source), amount: total.toFixed(2) } } : {}),
    };
    const receive = () => supabase.rpc("rpc_receive_purchase_bill", { payload: received });
    const { error: saveError } = bill ? await supabase.rpc("rpc_update_purchase_bill", { payload: { ...payload, id: bill.id } })
      : isPerson && isCash(source) ? await cashWrite("supplier_buy", "supplier_buy", { fund: source, bill: received }, receive)
      : await receive();
    setIsSaving(false);
    if (saveError) {
      const fallback = (saveError as { code?: string }).code === "23505" ? "IMEI หรือรหัสสินค้าในบิลมีอยู่ในระบบแล้ว ยังไม่ได้บันทึก"
        : bill ? "บันทึกไม่สำเร็จ กรุณาปิดแล้วเปิดบิลใหม่เพื่อตรวจ" : "ยังไม่แน่ใจว่าบันทึกสำเร็จ กดบันทึกอีกครั้งได้ ของจะไม่เข้าซ้ำ";
      return setError(toSafeUserError(saveError, fallback));
    }
    toast.success(bill ? "แก้ไขบิลแล้ว" : "รับบิลแล้ว ของเข้าสต็อกครบ");
    onSaved();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={!bill ? "รับบิลซื้อเข้า" : canEdit ? "แก้ไขบิลซื้อเข้า" : "บิลซื้อเข้า"}
      footer={<div className="flex w-full flex-wrap items-center justify-end gap-3">
        {error && <p role="alert" data-testid="purchase-error" className="w-full rounded-2xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
        <p className="mr-auto flex w-full flex-col text-sm tabular-nums sm:w-auto" data-testid="purchase-total">
          <span className="text-muted-foreground">{used.length} รายการ · เทียบกับยอดในบิลกระดาษ</span>
          <span>ยอดบิล <b className={`text-xl font-bold ${isAmountOk ? "text-primary" : "text-danger"}`}>฿{fmtMoney(total)}</b></span>
        </p>
        <button type="button" onClick={onClose} className="ucom-secondary min-h-12 px-5">{canEdit ? "ยกเลิก" : "ปิด"}</button>
        {canEdit && <button type="button" onClick={() => void submit()} disabled={!canSubmit} data-testid="purchase-submit" className="ucom-primary min-h-12 px-6 disabled:opacity-40">{isSaving ? "กำลังบันทึก…" : bill ? "บันทึกการแก้ไข" : isPerson ? "จ่ายเงินและรับเข้าสต็อก" : "รับเข้าสต็อก"}</button>}
      </div>}
    >
      <fieldset disabled={!canEdit} className="min-w-0 space-y-4">
        {bill?.cancelled_at && <p className="rounded-2xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger">บิลนี้ถูกยกเลิก: {bill.cancel_reason}</p>}
        {isOwner && !bill && <div role="group" aria-label="ซื้อจาก" className="flex w-fit gap-1 rounded-full bg-muted p-1">
          {[{ value: false, text: "ซื้อจากร้าน" }, { value: true, text: "ซื้อจากบุคคลทั่วไป" }].map((o) => (
            <button key={o.text} type="button" aria-pressed={isPerson === o.value} onClick={() => setIsPerson(o.value)} data-testid={`purchase-from-${o.value ? "person" : "shop"}`}
              className={`h-11 rounded-full px-4 text-sm font-semibold ${isPerson === o.value ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{o.text}</button>
          ))}
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className={label}>{isPerson ? "ชื่อผู้ขาย" : "ร้านที่ซื้อ"} <span className="text-danger" aria-hidden="true">*</span></span>
            <input value={supplier} onChange={(e) => setSupplier(e.target.value)} list={isPerson ? undefined : "purchase-suppliers"} maxLength={200} placeholder={isPerson ? "ชื่อ-นามสกุล" : "เลือกหรือพิมพ์ชื่อร้านใหม่"} data-testid="purchase-supplier" className={input} />
            <datalist id="purchase-suppliers">{suppliers.map((name) => <option key={name} value={name} />)}</datalist>
          </label>
          {isPerson && <>
            <label className="block"><span className={label}>เบอร์โทรผู้ขาย <span className="text-danger" aria-hidden="true">*</span></span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} data-testid="purchase-phone" className={input} /></label>
            <label className="block"><span className={label}>จ่ายเต็มจำนวนจาก</span><PaySourceSelect value={source} onChange={setSource} testId="purchase-pay-source" /></label>
          </>}
          <label className="block"><span className={label}>เลขที่บิล</span><input value={billNo} onChange={(e) => setBillNo(e.target.value)} placeholder="ถ้ามี" data-testid="purchase-bill-no" className={input} /></label>
          <label className="block"><span className={label}>วันที่ในบิล</span><input type="date" value={billDate} max={todayInBangkok()} onChange={(e) => setBillDate(e.target.value)} data-testid="purchase-bill-date" className={input} /></label>
          {!isPerson && <label className="block"><span className={label}>วันครบกำหนดจ่าย</span><input type="date" value={dueDate} min={billDate} onChange={(e) => setDueDate(e.target.value)} data-testid="purchase-due-date" className={input} /></label>}
        </div>

        {canEdit && <p className="rounded-2xl border-2 border-dashed border-primary/40 bg-accent px-4 py-3 text-sm font-semibold text-primary">ยิง IMEI หรือบาร์โค้ดได้เลย · เครื่องถัดไปใช้รุ่นและราคาเดิมให้ · ยิงอุปกรณ์ซ้ำจะเพิ่มจำนวน</p>}

        <div className="space-y-3">
          {rows.map((r, i) => {
            const isDevice = r.kind === "device";
            const isFixed = r.isLocked || !canEdit;
            const problem = problems[i];
            return (
              <div key={r.key} data-testid={`purchase-row-${i}`} className="rounded-2xl bg-muted/60 p-3">
                <div className="mb-2 flex min-h-10 items-center justify-between gap-2">
                  <p className="text-sm font-bold">{i + 1}. {isDevice ? "เครื่อง" : r.productId ? "อุปกรณ์" : "สินค้าใหม่"}
                    {canEdit && r.isLocked && <span className="ml-2 text-xs font-normal text-muted-foreground">ล็อก — ขายหรือเปลี่ยนไปแล้ว</span>}</p>
                  {!isFixed && <button type="button" onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))} aria-label={`ลบแถว ${i + 1}`} data-testid={`purchase-remove-${i}`} className="ucom-secondary size-10 text-lg">×</button>}
                </div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-[1.2fr_1.6fr_0.6fr_1fr_1fr]">
                  <label className="col-span-2 md:col-span-1"><span className={cellLabel}>{isDevice ? "IMEI" : "รหัส / บาร์โค้ด"}</span>
                    <input value={r.code} disabled={isFixed || !!r.productId} onChange={(e) => patch(r.key, { code: e.target.value })} inputMode={isDevice ? "numeric" : undefined} data-testid={`purchase-code-${i}`} className={`${cell} tabular-nums`} /></label>
                  <label className={`col-span-2 ${isDevice ? "md:col-span-2" : "md:col-span-1"}`}><span className={cellLabel}>{isDevice ? "รุ่นเครื่อง" : "ชื่อสินค้า"}</span>
                    <input value={r.name} disabled={isFixed || !!r.productId} onChange={(e) => patch(r.key, { name: e.target.value })} data-testid={`purchase-name-${i}`} className={cell} /></label>
                  {!isDevice && <label className="col-span-2 md:col-span-1"><span className={cellLabel}>จำนวน</span>
                    <input value={r.qty} disabled={isFixed} onChange={(e) => patch(r.key, { qty: e.target.value })} inputMode="numeric" data-testid={`purchase-qty-${i}`} className={`${cell} text-right tabular-nums`} /></label>}
                  <label><span className={cellLabel}>ราคาซื้อ{isDevice ? "" : "ต่อชิ้น"}</span>
                    <input value={r.price} disabled={isFixed} onChange={(e) => patch(r.key, { price: e.target.value })} inputMode="decimal" data-testid={`purchase-price-${i}`} className={`${cell} text-right tabular-nums`} /></label>
                  <label><span className={cellLabel}>ราคาขาย</span>
                    <input value={r.sell} disabled={isFixed || !!r.productId} onChange={(e) => patch(r.key, { sell: e.target.value })} inputMode="decimal" data-testid={`purchase-sell-${i}`} className={`${cell} text-right tabular-nums`} /></label>
                </div>
                {canEdit && problem && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{problem}</p>}
              </div>
            );
          })}
        </div>

        {canEdit && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setRows((prev) => [...prev, nextPhone(prev)])} data-testid="purchase-add-device" className="ucom-secondary min-h-11 px-5 text-sm text-primary">+ เครื่อง</button>
              <button type="button" onClick={() => add(newRow({ kind: "product" }))} data-testid="purchase-add-new-product" className="ucom-secondary min-h-11 px-5 text-sm text-primary">+ สินค้าใหม่</button>
            </div>
            <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="เพิ่มอุปกรณ์ที่มีในสต็อก: พิมพ์ชื่อหรือรหัส" aria-label="ค้นหาอุปกรณ์ในสต็อก" data-testid="purchase-product-search" className={input} />
            {productSearch.trim() !== "" && (
              <ul className="divide-y divide-border rounded-2xl border border-border">
                {found.map((p) => (
                  <li key={p.id}><button type="button" onClick={() => addProduct(p)} data-testid={`purchase-pick-${p.code ?? p.id}`} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm hover:bg-accent">
                    <span className="font-semibold">{p.name}</span><span className="shrink-0 text-muted-foreground">เหลือ {p.qty} · ทุน ฿{fmtMoney(p.cost ?? 0)}</span></button></li>
                ))}
                {found.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">ไม่พบในสต็อก กด “+ สินค้าใหม่” ได้เลย</li>}
              </ul>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block"><span className={label}>ส่วนลดท้ายบิล</span><input value={discount} disabled={hasLocked} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="0" data-testid="purchase-discount" className={`${input} disabled:opacity-60`} /></label>
          <label className="block"><span className={label}>ค่าส่ง</span><input value={shipping} disabled={hasLocked} onChange={(e) => setShipping(e.target.value)} inputMode="decimal" placeholder="0" data-testid="purchase-shipping" className={`${input} disabled:opacity-60`} /></label>
          <label className="block"><span className={label}>โน้ต</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ไม่บังคับ" className={input} /></label>
        </div>
        <p className="text-sm text-muted-foreground">ส่วนลดและค่าส่งจะถูกเฉลี่ยเข้าทุนของแต่ละชิ้นตามราคา</p>
      </fieldset>
    </Modal>
  );
}
