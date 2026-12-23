"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { Button, FormField, InlineAlert, Select, Textarea } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { cashWrite } from "@/lib/cash/client";
import type { CashIntakeState } from "@/lib/cash/types";
import type { Json } from "@/lib/types/database";
import { toSafeUserError } from "@/lib/errors";
import type { QueuedSale } from "./queue";

export function OpeningCoveredQueue({
  queue,
  status,
  isOwner,
  onCovered,
  onBusyChange,
}: {
  queue: QueuedSale[];
  status: CashIntakeState | null;
  isOwner: boolean;
  onCovered: (id: string) => void;
  onBusyChange: (isBusy: boolean) => void;
}) {
  const [profiles, setProfiles] = useState<{ id: string; display_name: string }[]>([]);
  const [selected, setSelected] = useState<QueuedSale | null>(null);
  const [originalActor, setOriginalActor] = useState("");
  const [reason, setReason] = useState("");
  const [isAttested, setIsAttested] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canClassify = Boolean(status?.epoch && isOwner);

  useEffect(() => {
    if (!canClassify) return;
    createClient()
      .from("profiles")
      .select("id,display_name")
      .in("role", ["owner", "staff"])
      .order("display_name")
      .then(({ data, error: fetchError }) => {
        if (!fetchError) setProfiles(data ?? []);
      });
  }, [canClassify]);

  const candidates = canClassify
    ? queue.filter((sale) => {
        const payload = sale.payload;
        return (
          sale.lastError &&
          payload &&
          typeof payload === "object" &&
          !Array.isArray(payload) &&
          !("cash_epoch" in payload && payload.cash_epoch === status?.epoch)
        );
      })
    : [];

  async function confirm() {
    if (!selected || !originalActor || !reason.trim() || !isAttested) return;
    setIsBusy(true);
    setError(null);
    onBusyChange(true);
    try {
      const result = await cashWrite(
        `covered:${selected.clientUuid}`,
        "covered_sale",
        { payload: selected.payload as Json, originalActor, reason: reason.trim() },
        async () => ({ error: { code: "P0001", message: "ระบบเงินสดยังไม่เปิดใช้งาน" } }),
        selected.clientUuid,
      );
      if (result.error) {
        setError(toSafeUserError(result.error));
        return;
      }
      onCovered(selected.clientUuid);
      setSelected(null);
      setReason("");
      setOriginalActor("");
      setIsAttested(false);
    } finally {
      setIsBusy(false);
      onBusyChange(false);
    }
  }

  if (candidates.length === 0) return null;

  return (
    <section
      className="border-b border-border-subtle bg-surface px-5 py-3 text-sm"
      data-testid="cash-opening-covered-queue"
    >
      <p className="font-semibold text-ink">เจ้าของต้องจัดประเภทบิลค้างก่อนเปิดระบบ</p>
      <p className="text-xs text-ink-muted">
        ใช้เฉพาะบิลที่เงินรับรวมอยู่ในยอดตั้งต้นแล้ว บิลที่เป็นเงินรับใหม่ต้องหยุดและให้เจ้าของตรวจสอบแยก
      </p>
      <ul className="mt-2 space-y-2">
        {candidates.map((sale) => (
          <li key={sale.clientUuid} className="flex flex-wrap items-center gap-3">
            <span className="num text-xs text-ink-muted">{sale.clientUuid.slice(0, 8)}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSelected(sale);
                setError(null);
              }}
            >
              จัดเป็นเงินในยอดตั้งต้น
            </Button>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={Boolean(selected)}
        title="ยืนยันบิลที่รวมอยู่ในยอดตั้งต้น"
        confirmLabel="บันทึกบิลโดยไม่เพิ่มเงินสดซ้ำ"
        isBusy={isBusy}
        canConfirm={Boolean(originalActor && reason.trim() && isAttested)}
        onClose={() => {
          if (!isBusy) setSelected(null);
        }}
        onConfirm={() => void confirm()}
      >
        <p className="text-xs text-ink-muted">
          บิล {selected?.clientUuid.slice(0, 8)} · เวลารับเงิน{" "}
          {selected
            ? new Date(selected.queuedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })
            : ""}
        </p>
        <FormField label="ผู้รับเงินเดิม" required>
          <Select value={originalActor} onChange={(event) => setOriginalActor(event.target.value)}>
            <option value="">เลือกพนักงานที่รับเงินจริง</option>
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.display_name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="เหตุผล" required>
          <Textarea
            maxLength={1000}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="ระบุเหตุผลที่จัดรวมในยอดตั้งต้น"
          />
        </FormField>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={isAttested}
            onChange={(event) => setIsAttested(event.target.checked)}
            className="mt-1"
          />
          <span>
            ยืนยันว่าเงินของบิลนี้นับรวมในยอดตั้งต้นแล้ว การบันทึกครั้งนี้จึงไม่เพิ่มเงินสดอีก
          </span>
        </label>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
      </ConfirmDialog>
    </section>
  );
}
