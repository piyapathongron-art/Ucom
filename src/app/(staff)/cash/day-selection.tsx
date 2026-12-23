"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CashDayLine, CashDayPage, CashStatus } from "@/lib/cash/types";
import type { Json } from "@/lib/types/database";
import { formatMoney, moneyCents } from "@/lib/cash/money";
import { lineDayLabel, selectionAmounts } from "@/lib/cash/day-selection";
import { Button, FormField, InlineAlert, Input, Select } from "@/app/_components/ui";
import CashForm, { Check } from "./cash-form";

export default function DaySelection({
  status,
  userName,
  isCompact = false,
}: {
  status: CashStatus;
  userName?: string;
  isCompact?: boolean;
}) {
  const [lines, setLines] = useState<CashDayLine[]>([]);
  const [keys, setKeys] = useState<string[]>([]);
  const [drawer, setDrawer] = useState("0");
  const [custodianId, setCustodianId] = useState("");
  const [custodianName, setCustodianName] = useState(userName ?? "");
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCancelled = false;
    Promise.resolve().then(() => {
      if (!isCancelled) {
        setIsLoaded(false);
        setKeys([]);
        setLines([]);
        setError("");
      }
    });
    const load = async () => {
      const all: CashDayLine[] = [];
      let cursor: Json | null = null;
      const seen = new Set<string>();
      const cursors = new Set<string>();
      do {
        const { data, error: failure } = await createClient().rpc("rpc_cash_pending_days", {
          p_version: status.version,
          p_after: cursor,
          p_limit: 100,
        });
        if (failure) throw new Error("ยอดเปลี่ยนหรือโหลดรายการวันไม่ได้ กรุณารีเฟรชและเลือกใหม่");
        const page = data as unknown as CashDayPage;
        if (!page || page.epoch !== status.epoch || page.version !== status.version || !Array.isArray(page.lines)) {
          throw new Error("รายการวันไม่ตรงกับยอดล่าสุด กรุณารีเฟรช");
        }
        for (const line of page.lines) {
          if (
            typeof line.key !== "string" ||
            seen.has(line.key) ||
            !["date", "opening", "reconciliation"].includes(line.kind) ||
            (line.receiptDay !== null && !/^\d{4}-\d{2}-\d{2}$/.test(line.receiptDay)) ||
            typeof line.available !== "string" ||
            typeof line.reserved !== "string" ||
            moneyCents(line.available) < BigInt(0) ||
            moneyCents(line.reserved) < BigInt(0)
          ) {
            throw new Error("รายการวันไม่ถูกต้อง กรุณารีเฟรช");
          }
          seen.add(line.key);
          all.push(line);
        }
        cursor = page.nextCursor;
        if (cursor !== null) {
          const signature = JSON.stringify(cursor);
          if (
            !cursor ||
            typeof cursor !== "object" ||
            Array.isArray(cursor) ||
            cursor.epoch !== status.epoch ||
            cursor.version !== status.version ||
            typeof cursor.key !== "string" ||
            cursors.has(signature)
          ) {
            throw new Error("อ่านหน้ารายการวันต่อไม่ได้ กรุณารีเฟรช");
          }
          cursors.add(signature);
        }
      } while (cursor !== null);
      return all;
    };
    load()
      .then((all) => {
        if (!isCancelled) {
          setLines(all);
          setIsLoaded(true);
        }
      })
      .catch((failure: Error) => {
        if (!isCancelled) setError(failure.message);
      });
    return () => {
      isCancelled = true;
    };
  }, [status.epoch, status.version]);

  let summary: ReturnType<typeof selectionAmounts> | null = null;
  let selectionProblem = "";
  try {
    summary = selectionAmounts(lines, keys, drawer);
  } catch (failure) {
    selectionProblem = keys.length ? (failure as Error).message : "เลือกวันที่จะนำฝากอย่างน้อย 1 วัน";
  }

  // "ทุกวัน" = every dated line; unknown-day batches (opening/reconciliation) stay a deliberate manual choice.
  const datedKeys = lines
    .filter((line) => line.receiptDay && moneyCents(line.available) > BigInt(0))
    .map((line) => line.key);
  const isAllSelected = datedKeys.length > 0 && datedKeys.every((key) => keys.includes(key));
  const canSubmit = isLoaded && Boolean(summary) && status.dayAllocationsEnabled === true;
  const staffMembers = status.staffMembers ?? [];

  return (
    <div className="space-y-3" data-testid="cash-day-selection">
      {error ? (
        <InlineAlert tone="danger">{error}</InlineAlert>
      ) : (
        !isLoaded && <p role="status" className="text-sm text-ink-muted">กำลังโหลดเงินค้างฝากทุกวัน…</p>
      )}
      {isCompact && isLoaded && lines.length === 0 && (
        <p role="status" className="text-sm text-ink-muted">
          ยังไม่มีเงินค้างฝากให้เลือก กรุณาตรวจยอดกับเจ้าของร้าน
        </p>
      )}
      {isLoaded && datedKeys.length > 1 && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            setKeys(
              isAllSelected
                ? keys.filter((key) => !datedKeys.includes(key))
                : [...keys, ...datedKeys.filter((key) => !keys.includes(key))],
            )
          }
        >
          {isAllSelected ? "ล้างวันที่เลือก" : "เลือกทุกวัน"}
        </Button>
      )}
      {isLoaded &&
        lines.map((line) => (
          <label
            key={line.key}
            className={
              isCompact
                ? `flex min-h-11 items-center gap-3 rounded-lg border p-4 text-sm ${
                    keys.includes(line.key) ? "border-accent bg-accent/5" : "border-border"
                  }`
                : "flex min-h-11 items-start gap-2.5 rounded-control border border-border p-3 text-sm"
            }
          >
            <input
              type="checkbox"
              className={isCompact ? "h-5 w-5 shrink-0" : "mt-0.5 h-4 w-4 shrink-0"}
              data-testid={`cash-day-${line.key}`}
              checked={keys.includes(line.key)}
              disabled={moneyCents(line.available) <= BigInt(0)}
              onChange={(event) =>
                setKeys(
                  event.target.checked
                    ? [...keys, line.key]
                    : keys.filter((key) => key !== line.key),
                )
              }
            />
            {isCompact ? (
              <span className="flex-1">
                <span className="block font-semibold text-ink">{lineDayLabel(line)}</span>
                <span className="num mt-1 block text-lg font-bold text-ink">
                  ฿{formatMoney(line.available)}
                </span>
                {moneyCents(line.reserved) > BigInt(0) && (
                  <span className="num block text-xs text-ink-muted">
                    กำลังไปฝาก ฿{formatMoney(line.reserved)}
                  </span>
                )}
              </span>
            ) : (
              <span className="num">
                {lineDayLabel(line)} · พร้อมนำฝาก ฿{formatMoney(line.available)} · กำลังไปฝาก ฿
                {formatMoney(line.reserved)}
              </span>
            )}
          </label>
        ))}

      <FormField
        label={isCompact ? "แยกเข้าเก๊ะ (บาท)" : "เศษเข้าเก๊ะก่อนออกจากร้าน (บาท)"}
      >
        <Input
          numeric
          value={drawer}
          onChange={(event) => setDrawer(event.target.value)}
          className="min-h-11"
        />
      </FormField>

      {summary &&
        (isCompact ? (
          <div className="space-y-1 border-y border-border py-3" data-testid="cash-bank-bound">
            <p className="num text-sm text-ink-muted">
              เงินที่เลือก ฿{formatMoney(summary.selectedTotal)} · แยกเข้าเก๊ะ ฿{formatMoney(drawer)}
            </p>
            <p className="text-sm font-semibold text-ink">นำออกไปฝาก</p>
            <p className="num text-3xl font-bold text-ink">฿{formatMoney(summary.bankBound)}</p>
          </div>
        ) : (
          <p data-testid="cash-bank-bound" className="num text-sm font-semibold text-ink">
            เงินที่เลือก ฿{formatMoney(summary.selectedTotal)} · เข้าเก๊ะก่อนออก ฿{formatMoney(drawer)} · นำออกไปฝาก ฿
            {formatMoney(summary.bankBound)}
          </p>
        ))}

      <CashForm
        action="handover_days"
        epoch={status.epoch}
        fields={{ version: status.version, lines: summary?.lines ?? [], drawerBeforeDeparture: drawer }}
        isDisabled={!canSubmit}
        disabledReason={isLoaded ? selectionProblem : undefined}
        label="ยืนยันนำเงินออกไปฝาก"
      >
        {staffMembers.length > 0 && (
          <FormField
            label="เลือกพนักงานผู้ถือเงินไปฝาก (ไม่บังคับ)"
            hint="หากให้พนักงานอีกคนนำเงินไปฝาก เลือกชื่อเพื่อให้แนบสลิปและแจ้งฝากแทนได้"
          >
            <Select
              name="custodianId"
              value={custodianId}
              data-testid="cash-custodian-select"
              className="min-h-11"
              onChange={(event) => {
                const nextId = event.target.value;
                setCustodianId(nextId);
                const picked = staffMembers.find((m) => m.id === nextId);
                if (picked) setCustodianName(picked.displayName);
                else if (userName) setCustodianName(userName);
              }}
            >
              <option value="">— ตนเอง / กรอกชื่อด้านล่าง —</option>
              {staffMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </Select>
          </FormField>
        )}
        <FormField label="ผู้ถือเงินไปฝาก" required>
          <Input
            name="custodian"
            required
            value={custodianName}
            onChange={(event) => setCustodianName(event.target.value)}
            className="min-h-11"
          />
        </FormField>
        <Check
          name="drawerPhysicallySeparated"
          label="แยกเศษเข้าเก๊ะแล้ว และตรวจเงินที่จะนำออกไปฝากตามยอดข้างต้นแล้ว"
        />
      </CashForm>
    </div>
  );
}
