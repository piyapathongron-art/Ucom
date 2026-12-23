"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/app/_components/Modal";
import {
  Button,
  FormField,
  InlineAlert,
  Input,
  formatBaht,
} from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { money, type Direction, type OpenValues } from "./consignTypes";

type StockDeviceOption = {
  id: string;
  code: string;
  name: string;
  price: number;
};

export function ConsignOpenDialog({
  direction,
  initialImei,
  onClose,
  onSubmit,
}: {
  direction: Direction;
  initialImei?: string;
  onClose: () => void;
  onSubmit: (values: OpenValues) => Promise<boolean>;
}) {
  const supabase = createClient();
  const isOut = direction === "out";
  const [imei, setImei] = useState(initialImei ?? "");
  const [modelName, setModelName] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [listedPrice, setListedPrice] = useState("");
  const [deviceQuery, setDeviceQuery] = useState("");
  const [stockDevices, setStockDevices] = useState<StockDeviceOption[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOut) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoadingDevices(true);
        return supabase
          .from("v_pos_stock")
          .select("id, code, name, price")
          .eq("kind", "device")
          .eq("acquisition", "purchased")
          .eq("status", "in_stock")
          .order("name", { ascending: true })
          .limit(100);
      })
      .then(({ data }) => {
        if (!active) return;
        const list: StockDeviceOption[] = (data ?? [])
          .filter((d) => d.id && d.code)
          .map((d) => ({
            id: d.id!,
            code: d.code!,
            name: d.name ?? d.code!,
            price: Number(d.price ?? 0),
          }));
        setStockDevices(list);
        if (initialImei) {
          const matched = list.find((d) => d.code === initialImei.trim());
          if (matched) {
            setListedPrice((prev) => (prev.trim() ? prev : String(matched.price)));
          }
        }
      })
      .finally(() => {
        if (active) setLoadingDevices(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOut]);

  const filteredDevices = deviceQuery.trim()
    ? stockDevices.filter((d) => {
        const q = deviceQuery.trim().toLowerCase();
        return d.code.toLowerCase().includes(q) || d.name.toLowerCase().includes(q);
      })
    : stockDevices;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = money(listedPrice);
    if (
      !imei.trim() ||
      !counterparty.trim() ||
      !Number.isFinite(price) ||
      price < 0 ||
      (!isOut && !modelName.trim())
    ) {
      setFormError("กรุณากรอก IMEI ร้านคู่ค้า รุ่นเครื่อง และราคาตั้งให้ถูกต้อง");
      return;
    }
    setFormError(null);
    setSaving(true);
    const ok = await onSubmit({
      imei: imei.trim(),
      modelName: modelName.trim(),
      counterparty: counterparty.trim(),
      listedPrice: price,
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isOut ? "ฝากเครื่องร้านเราออก" : "รับเครื่องร้านอื่นเข้าฝาก"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            type="submit"
            form="consign-open-form"
            variant="primary"
            isLoading={saving}
            loadingLabel="กำลังบันทึก..."
            data-testid="consignment-open-submit"
          >
            {isOut ? "ฝากออก" : "รับฝากเข้า"}
          </Button>
        </>
      }
    >
      <form id="consign-open-form" onSubmit={(e) => void submit(e)} className="space-y-3">
        <p className="text-xs text-ink-muted">ยังไม่กำหนดส่วนแบ่งจนกว่าจะมีการขายจริง</p>

        {isOut && (
          <div className="space-y-2 rounded-control border border-border-subtle bg-sunken p-3">
            <FormField label="เลือกจากคลังเครื่องซื้อขาด (หรือพิมพ์/ยิง IMEI ด้านล่าง)">
              <Input
                value={deviceQuery}
                onChange={(e) => setDeviceQuery(e.target.value)}
                placeholder="ค้นหารุ่น หรือ IMEI ในคลัง..."
                disabled={saving}
                data-testid="consignment-device-picker-search"
              />
            </FormField>
            {loadingDevices ? (
              <p className="text-xs text-ink-muted">กำลังโหลดรายการเครื่องในคลัง...</p>
            ) : filteredDevices.length > 0 ? (
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {filteredDevices.slice(0, 20).map((device) => {
                  const isPicked = imei.trim() === device.code;
                  return (
                    <button
                      key={device.id}
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setImei(device.code);
                        if (!listedPrice.trim() || listedPrice === "0") {
                          setListedPrice(String(device.price));
                        }
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
                        isPicked
                          ? "border-accent bg-accent/10 text-ink"
                          : "border-border-subtle bg-surface text-ink hover:bg-surface-elevated"
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-semibold">{device.name}</span>{" "}
                        <span className="font-mono text-ink-muted">{device.code}</span>
                      </span>
                      <span className="num shrink-0 font-semibold text-ink-muted">
                        {formatBaht(device.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">ไม่พบเครื่องซื้อขาดในคลังที่ตรงคำค้นหา</p>
            )}
          </div>
        )}

        <FormField label="IMEI" required>
          <Input value={imei} onChange={(e) => setImei(e.target.value)} disabled={saving} />
        </FormField>
        {!isOut && (
          <FormField label="รุ่นเครื่อง" required>
            <Input value={modelName} onChange={(e) => setModelName(e.target.value)} disabled={saving} />
          </FormField>
        )}
        <FormField label={isOut ? "ร้านที่รับฝาก" : "เจ้าของเครื่อง"} required>
          <Input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} disabled={saving} />
        </FormField>
        <FormField label="ราคาตั้ง (บาท)" required>
          <Input
            type="number"
            numeric
            min="0"
            step="0.01"
            value={listedPrice}
            onChange={(e) => setListedPrice(e.target.value)}
            disabled={saving}
          />
        </FormField>
        {formError && <InlineAlert tone="danger">{formError}</InlineAlert>}
      </form>
    </Modal>
  );
}
