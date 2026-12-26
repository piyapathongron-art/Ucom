"use client";

import { useEffect } from "react";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { baht, field, lbl } from "./AddDeviceFields";
import { QtyStepper } from "./QtyStepper";
import type { Carrier, Category } from "./types";
import type { useStockRowEdit } from "./useStockRowEdit";

const section = "flex flex-col gap-3";
const heading = "text-sm font-bold text-muted-foreground";

// Create-product layout (ADR 0033 v2 board StockAddProductV2): product, then price and quantity.
export function AddProductFields({ f, categories, carriers, canEditCarrier, showCost, isKeepGoing, onKeepGoingChange, nameRef }: {
  f: ReturnType<typeof useStockRowEdit>;
  categories: Category[];
  carriers: Carrier[];
  canEditCarrier: boolean;
  showCost: boolean;
  isKeepGoing: boolean;
  onKeepGoingChange: (value: boolean) => void;
  nameRef: React.RefObject<HTMLInputElement | null>;
}) {
  // A scan anywhere in the drawer fills the barcode, not the focused field.
  useBarcodeScanner((code) => { if (!f.saving) f.setCode(code); });
  // The Drawer's showModal() moves focus to its close button after this mounts, so focus on the next frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => nameRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [nameRef]);

  const cost = Number(f.costDraft);
  const price = Number(f.price);
  const qty = Number(f.qty) || 0;
  const margin = showCost && cost > 0 && price > 0 ? price - cost : null;

  return (
    <>
      <section className={section}>
        <h3 className={heading}>1 · สินค้า</h3>
        <label className={lbl}><span>ชื่อสินค้า</span><input ref={nameRef} value={f.name} onChange={(e) => f.setName(e.target.value)} data-testid="add-product-name" className={field} /></label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className={lbl}>
            <span>หมวดหมู่</span>
            <select value={f.categoryId} onChange={(e) => f.setCategoryId(e.target.value)} className={field}>
              <option value="">ไม่มีหมวดหมู่</option>
              {categories.map((c) => <option key={c.id} value={c.id!}>{c.name}</option>)}
            </select>
          </label>
          <label className={lbl}><span>บาร์โค้ด / SKU</span><input placeholder="ยิงบาร์โค้ดได้" autoComplete="off" value={f.code} onChange={(e) => f.setCode(e.target.value)} data-testid="add-product-sku" className={field} /></label>
        </div>
        <p className="text-sm text-muted-foreground">ไม่มีบาร์โค้ด เว้นว่างได้ ระบบค้นด้วยชื่อแทน</p>
      </section>
      <section className={`${section} border-t border-border pt-3`}>
        <h3 className={heading}>2 · ราคาและจำนวน</h3>
        <div className={showCost ? "grid grid-cols-2 gap-2.5" : ""}>
          {showCost && <label className={lbl}><span>ต้นทุนต่อชิ้น</span><input type="number" inputMode="decimal" value={f.costDraft} onChange={(e) => f.setCostDraft(e.target.value)} data-testid="add-product-cost" className={`${field} text-right tabular-nums`} /></label>}
          <label className={lbl}><span>ราคาขาย</span><input type="number" inputMode="decimal" value={f.price} onChange={(e) => f.setPrice(e.target.value)} data-testid="add-product-price" className={`${field} text-right font-bold tabular-nums`} /></label>
        </div>
        {margin !== null && (
          <p className={`rounded-xl px-4 py-2.5 text-sm font-semibold tabular-nums ${margin >= 0 ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>
            {margin >= 0 ? `กำไรต่อชิ้น ${baht(margin)} (${Math.round((margin / price) * 100)}%)` : `ราคาขายต่ำกว่าทุน ${baht(-margin)} ต่อชิ้น`}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-foreground">จำนวนรับเข้า</span>
          <div className="flex flex-wrap items-center gap-2">
            <QtyStepper value={f.qty} onChange={f.setQty} testId="add-product-qty" label="จำนวนรับเข้า" />
            {[10, 50].map((step) => (
              <button key={step} type="button" onClick={() => f.setQty(String(qty + step))} className="min-h-10 rounded-full bg-accent px-3 font-semibold text-primary">+{step}</button>
            ))}
          </div>
        </div>
      </section>
      {canEditCarrier && (
        <details className="border-t border-border pt-2">
          <summary className="flex min-h-10 cursor-pointer items-center text-sm font-semibold">ตั้งค่าเพิ่ม (ค่ายซิม)</summary>
          <label className={`${lbl} mt-2`}>
            <span>ค่ายซิม</span>
            <select value={f.carrierId} onChange={(e) => f.setCarrierId(e.target.value)} data-testid="stock-sim-carrier" className={field}>
              <option value="">ไม่ระบุค่าย</option>
              {carriers.map((carrier) => <option key={carrier.id} value={carrier.id}>{carrier.name}</option>)}
            </select>
          </label>
        </details>
      )}
      {showCost && cost > 0 && qty > 0 && (
        <p className="flex justify-between text-sm tabular-nums"><span className="text-muted-foreground">มูลค่าทุนรับเข้า</span><span className="font-bold">{qty} ชิ้น · {baht(cost * qty)}</span></p>
      )}
      <label className="flex min-h-10 items-center gap-2.5 text-sm">
        <input type="checkbox" checked={isKeepGoing} onChange={(e) => onKeepGoingChange(e.target.checked)} className="size-5 accent-primary" />
        บันทึกแล้วเพิ่มสินค้าต่อ
      </label>
    </>
  );
}
