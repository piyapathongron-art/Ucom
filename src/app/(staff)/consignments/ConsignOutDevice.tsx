"use client";

import { ACQUISITION_LABEL, STATUS_LABEL } from "../stock/types";
import type { StockDevice } from "../stock/useStockDevice";
import { fmt } from "./consignTypes";

export function ineligibleReason(device: StockDevice): string | null {
  if (device.status !== "in_stock") return "เครื่องนี้ไม่ได้อยู่ในคลัง";
  if (device.acquisition !== "purchased") return "ฝากออกได้เฉพาะเครื่องซื้อขาด";
  if (device.cost === null) return "เครื่องนี้ยังไม่มีต้นทุน";
  return null;
}

export function ConsignOutDeviceCard({ isSearching, device }: { isSearching: boolean; device: StockDevice | null | undefined }) {
  if (isSearching) return <p className="text-sm text-muted-foreground" aria-live="polite">กำลังค้นหาเครื่องในคลัง...</p>;
  if (device === undefined) return null;
  if (device === null) return <p role="status" className="rounded-xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger">ไม่พบ IMEI นี้ในคลัง</p>;
  const reason = ineligibleReason(device);
  const chip = [STATUS_LABEL[device.status ?? ""] ?? device.status, ACQUISITION_LABEL[device.acquisition ?? ""] ?? device.acquisition].filter(Boolean).join(" · ");
  return (
    <article role="status" className={`flex flex-col gap-1.5 rounded-2xl border-2 px-4 py-3 ${reason ? "border-warning bg-warning-bg" : "border-primary/40 bg-accent"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">{device.name}</h3>
        <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${reason ? "bg-background text-warning" : "bg-success-bg text-success"}`}>{chip}</span>
      </div>
      <p className="text-sm tabular-nums text-muted-foreground">
        {device.cost !== null && `ต้นทุน ${fmt(device.cost)} · `}ราคาป้ายหน้าร้าน {fmt(device.price)}
      </p>
      {reason && <p className="text-sm font-semibold text-warning">{reason}</p>}
    </article>
  );
}
