"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/app/_components/Modal";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import { actionLabel, fmt, money, type Action, type ActionValues, type CaseRow, type Direction, type OpenValues } from "./consignTypes";
import { useCashMeta } from "@/lib/cash/useCashStatus";
import { FundSelect } from "@/lib/cash/FundSelect";
import { parseMoney } from "@/lib/cash/money";
import type { CashPaymentFund } from "@/lib/cash/types";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { useStockDevice } from "../stock/useStockDevice";
import { ConsignOutDeviceCard } from "./ConsignOutDevice";

// ADR 0033 form fields: 48px, labelled (e2e finds them by label text), 14px semibold labels.
const field = "ucom-field h-12 w-full px-4 text-base";
const moneyField = `${field} font-semibold tabular-nums`;
const lbl = "flex flex-col gap-1.5 text-sm font-semibold text-foreground";
const errorText = "rounded-xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger";

type PurchasedDevice = {
  id: string;
  name: string;
  code: string;
  price: number | null;
  cost: number | null;
};

function Total({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div data-testid={testId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent px-4 py-3">
      <span className="font-semibold text-accent-foreground">{label}</span>
      <span className="text-xl font-bold tabular-nums text-primary">{value}</span>
    </div>
  );
}

// Both dialogs validate locally (message shown inside) and stay open when `onSubmit` resolves false.
export function ConsignOpenDialog({ direction, recentShops, onClose, onSubmit }: {
  direction: Direction;
  recentShops: string[];
  onClose: () => void;
  onSubmit: (values: OpenValues) => Promise<boolean>;
}) {
  const [imei, setImei] = useState("");
  const [modelName, setModelName] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [listedPrice, setListedPrice] = useState("");
  const [pickerQuery, setPickerQuery] = useState("");
  const [devices, setDevices] = useState<PurchasedDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(direction === "out");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [prefill, setPrefill] = useState({ imei: "", price: "" });
  const isOut = direction === "out";
  const lookup = useStockDevice(isOut ? imei : "");
  useBarcodeScanner((code) => { if (!saving) setImei(code); });

  // Out: the shop's tag price is the usual listed price, so offer it once per IMEI. A price staff typed
  // stays; one filled in for another device does not carry over.
  if (lookup.device?.price != null && prefill.imei !== imei.trim()) {
    const price = String(lookup.device.price);
    setPrefill({ imei: imei.trim(), price });
    if (!listedPrice || listedPrice === prefill.price) setListedPrice(price);
  }

  useEffect(() => {
    if (!isOut) return;
    let isCurrent = true;
    const supabase = createClient();
    Promise.resolve(
      supabase
        .from("v_pos_stock")
        .select("id, name, code, price, cost")
        .eq("kind", "device")
        .eq("acquisition", "purchased")
        .eq("status", "in_stock")
        .order("name")
        .limit(200),
    )
      .then(({ data }) => {
        if (!isCurrent) return;
        const rows = (data ?? [])
          .filter((d): d is { id: string; name: string; code: string; price: number | null; cost: number | null } => Boolean(d.id && d.code))
          .map((d) => ({ id: d.id, name: d.name ?? "-", code: d.code, price: d.price, cost: d.cost }));
        setDevices(rows);
      })
      .catch(() => {
        if (isCurrent) setDevices([]);
      })
      .finally(() => {
        if (isCurrent) setDevicesLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [isOut]);

  const filteredDevices = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter((d) => d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q));
  }, [devices, pickerQuery]);

  function pickDevice(device: PurchasedDevice) {
    setImei(device.code);
    if (device.price !== null && Number.isFinite(device.price)) {
      const price = String(device.price);
      setListedPrice(price);
      setPrefill({ imei: device.code, price });
    }
    setFormError(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const price = money(listedPrice);
    if (!imei.trim() || !counterparty.trim() || !Number.isFinite(price) || price < 0 || (!isOut && !modelName.trim())) {
      setFormError("กรุณากรอก IMEI ร้านคู่ค้า รุ่นเครื่อง และราคาตั้งให้ถูกต้อง");
      return;
    }
    setFormError(null);
    setSaving(true);
    const ok = await onSubmit({ imei: imei.trim(), modelName: modelName.trim(), counterparty: counterparty.trim(), listedPrice: price });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isOut ? "ฝากเครื่องร้านเราออก" : "รับเครื่องร้านอื่นเข้าฝาก"}
      footer={<>
        <button type="button" onClick={onClose} disabled={saving} className="ucom-secondary min-h-12 px-5">ยกเลิก</button>
        <button type="submit" form="consign-open-form" data-testid="consignment-open-submit" disabled={saving} className="ucom-primary min-h-12 px-6 disabled:opacity-50">
          {saving ? "กำลังบันทึก..." : isOut ? "ฝากออก" : "รับฝากเข้า"}
        </button>
      </>}
    >
      <form id="consign-open-form" onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {!isOut && <p className="rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">ยังไม่กำหนดส่วนแบ่งจนกว่าจะมีการขายจริง</p>}
        {isOut && (
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/50 p-3">
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-foreground">
              <span>เลือกจากเครื่องในคลัง (ซื้อขาด)</span>
              <input
                type="search"
                data-testid="consign-device-picker-search"
                placeholder="ค้นหารุ่นหรือเลขเครื่องในคลัง..."
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                disabled={saving}
                className="ucom-field h-10 w-full px-3.5 text-sm"
              />
            </label>
            {devicesLoading ? (
              <p className="py-1 text-xs text-muted-foreground">กำลังโหลดรายการเครื่องในคลัง...</p>
            ) : filteredDevices.length === 0 ? (
              <p className="py-1 text-xs text-muted-foreground">
                {devices.length === 0 ? "ไม่พบเครื่องซื้อขาดในคลัง — กรอกหรือสแกน IMEI ด้านล่างได้" : "ไม่พบเครื่องที่ตรงคำค้น"}
              </p>
            ) : (
              <ul data-testid="consign-device-picker-list" className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {filteredDevices.map((device) => {
                  const isSelected = imei.trim() === device.code;
                  const missingCost = device.cost === null;
                  return (
                    <li key={device.id}>
                      <button
                        type="button"
                        disabled={saving || missingCost}
                        data-testid={`consign-pick-device-${device.id}`}
                        onClick={() => pickDevice(device)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                          isSelected ? "bg-accent text-accent-foreground ring-1 ring-primary" : "bg-card text-foreground hover:bg-accent/60"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{device.name}</span>
                          <span className="block tabular-nums text-muted-foreground">{device.code}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {missingCost ? (
                            <Badge variant="warning">ยังไม่มีต้นทุน</Badge>
                          ) : (
                            <span className="font-semibold tabular-nums">{fmt(device.price)}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        <label className={lbl}><span>IMEI</span><input className={`${field} tabular-nums`} inputMode="numeric" autoComplete="off" placeholder={isOut ? "สแกนหรือพิมพ์ IMEI" : undefined} value={imei} onChange={(e) => setImei(e.target.value)} disabled={saving} /></label>
        {isOut && <ConsignOutDeviceCard {...lookup} />}
        {!isOut && <label className={lbl}><span>รุ่นเครื่อง</span><input className={field} value={modelName} onChange={(e) => setModelName(e.target.value)} disabled={saving} /></label>}
        <div className="flex flex-col gap-2">
          <label className={lbl}><span>{isOut ? "ร้านที่รับฝาก" : "เจ้าของเครื่อง"}</span><input className={field} value={counterparty} onChange={(e) => setCounterparty(e.target.value)} disabled={saving} /></label>
          {isOut && recentShops.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm text-muted-foreground">ร้านที่ฝากล่าสุด:</span>
              {recentShops.map((shop) => (
                <button key={shop} type="button" onClick={() => setCounterparty(shop)} disabled={saving} aria-pressed={counterparty === shop}
                  className={`min-h-9 rounded-full px-3 text-sm font-semibold ${counterparty === shop ? "bg-accent text-primary" : "bg-muted text-foreground"}`}>{shop}</button>
              ))}
            </div>
          )}
        </div>
        <label className={lbl}><span>{isOut ? "ราคาตั้ง (บาท) · ราคาที่ร้านคู่ค้าจะขาย" : "ราคาตั้ง (บาท)"}</span><input className={moneyField} type="number" min="0" step="0.01" inputMode="decimal" value={listedPrice} onChange={(e) => setListedPrice(e.target.value)} disabled={saving} /></label>
        {isOut && <p className="text-sm text-muted-foreground">{lookup.device?.price != null && listedPrice === String(lookup.device.price) ? "ใส่ราคาป้ายหน้าร้านให้ก่อนแล้ว · " : ""}ส่วนแบ่งค่อยกำหนดตอนคู่ค้าแจ้งขาย · ฝากออกได้เฉพาะเครื่องซื้อขาดที่อยู่ในคลังและมีต้นทุน</p>}
        {formError && <p role="alert" className={errorText}>{formError}</p>}
      </form>
    </Modal>
  );
}

export function ConsignActionDialog({ row, action, onClose, onSubmit }: {
  row: CaseRow;
  action: Action;
  onClose: () => void;
  onSubmit: (values: ActionValues) => Promise<boolean>;
}) {
  const [salePrice, setSalePrice] = useState(row.listed_price?.toString() ?? "");
  const [partnerShare, setPartnerShare] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer">("cash");
  const [fund, setFund] = useState<CashPaymentFund>("drawer");
  const [operationId] = useState(() => crypto.randomUUID());
  const cash = useCashMeta();
  const [receivingAccount, setReceivingAccount] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const needsPrice = action === "report" || action === "sell";
  const needsMethod = action === "settle" || action === "sell" || action === "pay";
  // Live net preview (price − share); warns immediately if share exceeds allowed bound.
  const previewPrice = money(salePrice);
  const previewShare = money(partnerShare);
  const hasBothNumbers = Number.isFinite(previewPrice) && previewPrice > 0 && Number.isFinite(previewShare) && previewShare >= 0;
  const shareInvalid = hasBothNumbers && (action === "report" ? previewShare >= previewPrice : previewShare > previewPrice);
  const preview = hasBothNumbers && !shareInvalid ? previewPrice - previewShare : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const price = money(salePrice);
    const share = money(partnerShare);
    if (needsPrice && (!Number.isFinite(price) || price <= 0 || !Number.isFinite(share) || share < 0 || (action === "report" ? share >= price : share > price))) {
      setFormError("กรอกยอดขายและส่วนแบ่งให้ถูกต้อง (ทศนิยมไม่เกิน 2 ตำแหน่ง)");
      return;
    }
    if ((action === "settle" || action === "sell") && paymentMethod === "transfer" && !receivingAccount.trim()) {
      setFormError("กรุณาระบุบัญชีที่รับเงินโอน");
      return;
    }
    setFormError(null);
    setSaving(true);
    const ok = await onSubmit({ salePrice: price, partnerShare: share, amountText: needsPrice ? parseMoney(salePrice) : "0.00", shareText: needsPrice ? parseMoney(partnerShare) : "0.00", fund: cash.isActive ? fund : paymentMethod === "cash" ? "drawer" : "transfer", operationId, paymentMethod: action === "pay" && cash.isActive ? fund === "transfer" ? "transfer" : "cash" : paymentMethod, receivingAccount: receivingAccount.trim() });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${actionLabel[action]} · ${row.model_name ?? ""}`}
      footer={<>
        <button type="button" onClick={onClose} disabled={saving} className="ucom-secondary min-h-12 px-5">ยกเลิก</button>
        <button type="submit" form="consign-action-form" disabled={saving || (needsMethod && !cash.isReady)} className={`${action === "return" ? "inline-flex items-center justify-center rounded-full bg-warning text-sm font-bold text-on-accent" : "ucom-primary"} min-h-12 px-6 disabled:opacity-50`}>
          {saving ? "กำลังบันทึก..." : actionLabel[action]}
        </button>
      </>}
    >
      <form id="consign-action-form" onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-muted px-4 py-3 text-sm">
          <span>{row.counterparty_name} · ราคาตั้ง</span>
          <span className="font-bold tabular-nums">{fmt(row.listed_price)}</span>
        </div>
        {action === "return" && <p className="rounded-xl bg-warning-bg px-4 py-3 text-sm font-semibold text-warning">ยืนยันว่าได้รับเครื่องคืนจริง การคืนเครื่องปิดรายการฝากนี้และย้อนสถานะกลับไม่ได้</p>}
        {action === "settle" && <Total label="ยอดสุทธิที่คู่ค้าต้องโอน/ส่งเงินเต็มยอด" value={fmt(row.receivable_amount)} testId="consign-net-preview" />}
        {action === "pay" && <Total label="ยอดสุทธิที่ต้องจ่ายเจ้าของเครื่อง" value={fmt(row.partner_share)} testId="consign-net-preview" />}
        {needsPrice && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={lbl}><span>ราคาที่ขายจริง</span><input className={moneyField} type="number" min="0.01" step="0.01" inputMode="decimal" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} /></label>
            <label className={lbl}><span>{action === "report" ? "ส่วนแบ่งคู่ค้า" : "ยอดที่ต้องจ่ายเจ้าของเครื่อง"}</span><input className={moneyField} type="number" min="0" step="0.01" inputMode="decimal" value={partnerShare} onChange={(e) => setPartnerShare(e.target.value)} /></label>
          </div>
        )}
        {needsPrice && preview !== null && (
          <Total
            label={action === "report" ? "ยอดสุทธิที่ร้านจะได้รับ" : "ยอดสุทธิของร้านหลังจ่ายเจ้าของ"}
            value={fmt(preview)}
            testId="consign-net-preview"
          />
        )}
        {needsPrice && shareInvalid && (
          <p role="status" className="rounded-xl bg-warning-bg px-4 py-2.5 text-sm font-semibold text-warning">
            {action === "report" ? "ส่วนแบ่งคู่ค้าต้องน้อยกว่าราคาที่ขายจริง" : "ยอดจ่ายเจ้าของเครื่องต้องไม่เกินราคาที่ขายจริง"}
          </p>
        )}
        {action === "report" && <p className="text-sm text-muted-foreground">ขั้นถัดไป: กด “รับเงิน” เมื่อคู่ค้าโอนหรือส่งเงินเต็มยอดในครั้งเดียว ส่วนแบ่งต้องน้อยกว่าราคาขาย</p>}
        {needsMethod && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={lbl}><span>ช่องทาง{action === "pay" ? "จ่าย" : "รับ"}เงิน</span>
              {action === "pay" && cash.isActive ? <FundSelect value={fund} onChange={setFund} /> : <select className={field} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as "cash" | "transfer")}><option value="cash">เงินสด</option><option value="transfer">โอน</option></select>}
            </label>
            {action !== "pay" && paymentMethod === "transfer" && <label className={lbl}><span>บัญชีที่รับเงิน</span><input className={field} value={receivingAccount} onChange={(e) => setReceivingAccount(e.target.value)} /></label>}
          </div>
        )}
        {formError && <p role="alert" className={errorText}>{formError}</p>}
        {needsMethod && cash.error && <p role="alert" className={errorText}>{cash.error}</p>}
      </form>
    </Modal>
  );
}
