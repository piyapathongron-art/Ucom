"use client";

import { useState } from "react";
import { Modal } from "@/app/_components/Modal";
import { Button, InlineAlert, formatBaht } from "@/app/_components/ui";
import type { CatalogRow } from "./types";

export function SfChoiceModal({
  item,
  onClose,
  onSellCash,
  onFinance,
}: {
  item: CatalogRow | null;
  onClose: () => void;
  onSellCash: (item: CatalogRow) => void;
  onFinance: (item: CatalogRow) => Promise<string | null>;
}) {
  const [financing, setFinancing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!item) return null;

  async function handleFinance() {
    if (!item || financing) return;
    setFinancing(true);
    setError(null);
    const err = await onFinance(item);
    setFinancing(false);
    if (err) {
      setError(err);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!financing) {
          setError(null);
          onClose();
        }
      }}
      title="เลือกวิธีขายเครื่อง SF+"
      preventBackdropClose={financing}
      footer={
        <>
          <Button variant="ghost" disabled={financing} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            variant="secondary"
            disabled={financing}
            data-testid="sf-choice-sell-cash"
            onClick={() => {
              onSellCash(item);
              onClose();
            }}
          >
            ขายสด (ลงตะกร้า)
          </Button>
          <Button
            variant="primary"
            isLoading={financing}
            loadingLabel="กำลังบันทึก..."
            data-testid="sf-choice-finance"
            onClick={() => void handleFinance()}
          >
            ผ่อน SF
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="rounded-control border border-warning/40 bg-warning-bg p-3.5 text-sm">
          <p className="font-semibold text-ink">{item.name}</p>
          <p className="num mt-0.5 text-xs text-ink-muted">
            IMEI: {item.code ?? "—"} · ราคาขาย {formatBaht(item.price ?? 0)}
          </p>
        </div>
        <p className="text-sm text-ink-muted">
          เครื่องนี้รับเข้ามาแบบเครดิต SF+ กรุณาเลือกว่าจะส่งออกผ่อน SF หรือขายสดหน้าร้าน
        </p>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
      </div>
    </Modal>
  );
}
