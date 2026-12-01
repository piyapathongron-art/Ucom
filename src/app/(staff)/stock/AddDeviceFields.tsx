"use client";

import { useEffect } from "react";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { STATUS_LABEL } from "./types";
import type { useStockDevice } from "./useStockDevice";
import type { useStockRowEdit } from "./useStockRowEdit";

const RECENT_MODELS_KEY = "ucom.recentDeviceModels.v1";
// Shared with AddProductFields: ADR 0033 48px fields with 14px semibold labels.
export const field = "ucom-field h-12 w-full px-4 text-base";
export const lbl = "flex flex-col gap-1.5 text-sm font-semibold text-foreground";
export const baht = (value: number) => `฿${value.toLocaleString("th-TH")}`;

// shortcut: "recent models" are the ones added on this browser, not shop-wide — enough for one counter; move to a query if staff share models across devices.
export function readRecentModels(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_MODELS_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function rememberModel(model: string) {
  const name = model.trim();
  if (!name) return;
  try {
    localStorage.setItem(RECENT_MODELS_KEY, JSON.stringify([name, ...readRecentModels().filter((item) => item !== name)].slice(0, 4)));
  } catch { /* storage full or blocked: chips are a convenience only */ }
}

function ImeiStatus({ imei, lookup }: { imei: string; lookup: ReturnType<typeof useStockDevice> }) {
  const code = imei.trim();
  if (!code) return null;
  if (lookup.device) {
    return <p role="alert" className="rounded-xl bg-danger-bg px-4 py-2.5 text-sm font-semibold text-danger">IMEI นี้มีในระบบแล้ว · {lookup.device.name} ({STATUS_LABEL[lookup.device.status ?? ""] ?? lookup.device.status})</p>;
  }
  // Advisory only: e2e and some older stock use non-15-digit codes, and the RPC accepts them.
  const isFifteen = /^\d{15}$/.test(code);
  const digits = isFifteen ? "15 หลักถูกต้อง" : `IMEI ปกติมี 15 หลัก (ตอนนี้ ${code.length} หลัก)`;
  const isNew = lookup.device === null;
  const tone = isNew && isFifteen ? "bg-success-bg text-success" : "bg-warning-bg text-warning";
  const head = lookup.isSearching ? "กำลังตรวจ IMEI..." : isNew ? "IMEI ใหม่ ยังไม่มีในระบบ" : "";
  return <p role="status" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${tone}`}>{[head, digits].filter(Boolean).join(" · ")}</p>;
}

// Create-device layout (ADR 0033 v2 board StockAddDeviceV2): IMEI first, then model, cost and tag price.
export function AddDeviceFields({ f, lookup, showCost, recentModels, isKeepGoing, onKeepGoingChange, imeiRef }: {
  f: ReturnType<typeof useStockRowEdit>;
  lookup: ReturnType<typeof useStockDevice>;
  showCost: boolean;
  recentModels: string[];
  isKeepGoing: boolean;
  onKeepGoingChange: (value: boolean) => void;
  imeiRef: React.RefObject<HTMLInputElement | null>;
}) {
  useBarcodeScanner((code) => { if (!f.saving) f.setCode(code); });
  // The Drawer's showModal() runs after this child mounts and moves focus to the close button, so autoFocus loses; focus on the next frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => imeiRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [imeiRef]);
  const cost = Number(f.costDraft);
  const price = Number(f.price);
  const margin = showCost && cost > 0 && price > 0 ? price - cost : null;

  return (
    <>
      <label className={lbl}>
        <span>IMEI</span>
        <span className="flex h-14 items-center gap-2.5 rounded-2xl border-2 border-primary px-4 focus-within:ring-4 focus-within:ring-primary/20">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-primary">
            <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M12 8v8M16 8v8" />
          </svg>
          <input ref={imeiRef} inputMode="numeric" autoComplete="off" placeholder="สแกนหรือพิมพ์ IMEI" value={f.code} onChange={(e) => f.setCode(e.target.value)} data-testid="add-device-imei"
            className="min-w-0 flex-1 bg-transparent text-lg font-bold tabular-nums tracking-wide outline-none" />
        </span>
      </label>
      <ImeiStatus imei={f.code} lookup={lookup} />
      <div className="flex flex-col gap-2">
        <label className={lbl}><span>รุ่นเครื่อง</span><input value={f.name} onChange={(e) => f.setName(e.target.value)} data-testid="add-device-model" className={field} /></label>
        {recentModels.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-muted-foreground">รุ่นที่เพิ่มล่าสุด:</span>
            {recentModels.map((model) => (
              <button key={model} type="button" onClick={() => f.setName(model)} aria-pressed={f.name === model}
                className={`min-h-9 rounded-full px-3 text-sm font-semibold ${f.name === model ? "bg-accent text-primary" : "bg-muted text-foreground"}`}>{model}</button>
            ))}
          </div>
        )}
      </div>
      <div className={showCost ? "grid grid-cols-2 gap-2.5" : ""}>
        {showCost && <label className={lbl}><span>ต้นทุน (ราคาซื้อ)</span><input type="number" inputMode="decimal" value={f.costDraft} onChange={(e) => f.setCostDraft(e.target.value)} data-testid="add-device-cost" className={`${field} text-right tabular-nums`} /></label>}
        <label className={lbl}><span>ราคาป้าย</span><input type="number" inputMode="decimal" value={f.price} onChange={(e) => f.setPrice(e.target.value)} data-testid="add-device-price" className={`${field} text-right font-bold tabular-nums`} /></label>
      </div>
      {margin !== null && (
        <p className={`rounded-xl px-4 py-2.5 text-sm font-semibold tabular-nums ${margin >= 0 ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>
          {margin >= 0 ? `กำไรถ้าขายตามป้าย ${baht(margin)}` : `ราคาป้ายต่ำกว่าทุน ${baht(-margin)}`}
        </p>
      )}
      <p className="text-sm text-muted-foreground">เครื่องใหม่จะมีสถานะ “อยู่ในคลัง” เสมอ · เครื่องจากบิล SF ให้รับผ่านหน้า SF+</p>
      <label className="flex min-h-10 items-center gap-2.5 text-sm">
        <input type="checkbox" checked={isKeepGoing} onChange={(e) => onKeepGoingChange(e.target.checked)} className="size-5 accent-primary" />
        บันทึกแล้วยิงเครื่องถัดไป (ใช้รุ่นและราคาเดิม)
      </label>
    </>
  );
}
