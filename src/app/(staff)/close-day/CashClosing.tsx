"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { Button, InlineAlert, Input, Textarea } from "@/app/_components/ui";
import { formatMoney } from "@/lib/cash/money";
import { useCashClosing } from "./useCashClosing";

function differenceText(cents: bigint) {
  if (cents === BigInt(0)) return "ตรง";
  const abs = cents < BigInt(0) ? -cents : cents;
  return `${cents < BigInt(0) ? "ขาด" : "เกิน"} ฿${formatMoney(`${abs / BigInt(100)}.${String(abs % BigInt(100)).padStart(2, "0")}`)}`;
}

function Step({ n, title, isDone = false, children }: { n: number; title: string; isDone?: boolean; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span
        aria-hidden="true"
        className={`ucom-surface flex h-8 w-8 shrink-0 items-center justify-center text-sm font-bold ${
          isDone ? "text-success" : "text-ink"
        }`}
      >
        {isDone ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <h3 className="font-bold text-ink">{title}</h3>
        {children}
      </div>
    </div>
  );
}

// ADR 0032: 3-step blind closing count. Live system balances are NEVER shown to staff while typing counts.
export default function CashClosing({
  date,
  isToday,
  queuedCount,
}: {
  date: string;
  isToday: boolean;
  queuedCount: number;
}) {
  const c = useCashClosing({ date, queuedCount });

  return (
    <section className="ucom-surface space-y-5 p-6" data-testid="two-fund-closing">
      <h2 className="text-lg font-bold text-ink">นับเงินสดปิดร้าน</h2>

      {c.isOwner && c.status && (
        <div>
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-ink-muted">เงินเก๊ะ</dt>
              <dd className="num font-semibold text-ink">฿{formatMoney(c.status.drawer)}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">เงินรอฝากในร้าน</dt>
              <dd className="num font-semibold text-ink">฿{formatMoney(c.status.available)}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">กำลังไปฝาก</dt>
              <dd className="num text-ink">฿{formatMoney(c.status.reserved)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-ink-muted">
            ยอดในระบบ เห็นเฉพาะเจ้าของ พนักงานนับโดยไม่เห็นยอดนี้ นับเฉพาะเงินที่อยู่ในร้าน
          </p>
        </div>
      )}

      {isToday && (
        <>
          <Step n={1} title="ให้ POS หยุดรับเงิน" isDone={c.isReady}>
            <p className="text-sm text-ink-muted">
              {c.isReady
                ? "POS หยุดรับเงินและยืนยันยอดล่าสุดแล้ว"
                : queuedCount > 0
                  ? `ยังมีบิลค้างในคิว ${queuedCount} ใบ ส่งให้ครบก่อน`
                  : "ที่เครื่อง POS หลัก ส่งบิลค้างให้ครบ แล้วกดหยุดรับเงิน จากนั้นกลับมาหน้านี้"}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/pos" className="ucom-secondary min-h-9 px-4 py-2 text-sm">
                เปิด POS
              </Link>
              <Button size="sm" variant="secondary" disabled={c.isBusy} onClick={() => void c.refresh()}>
                ตรวจอีกครั้ง
              </Button>
            </div>
          </Step>

          <Step n={2} title="นับเงินในร้าน">
            {!c.isReady && <p className="text-sm text-ink-muted">ทำขั้นที่ 1 ให้เสร็จก่อน</p>}
            <label className="block text-sm text-ink">
              เงินเก๊ะที่นับได้จริง
              <Input
                type="number"
                numeric
                min="0"
                step="0.01"
                disabled={!c.isReady || Boolean(c.request) || c.isBusy || !c.status}
                data-testid="close-drawer-count"
                value={c.drawerCount}
                className="mt-1"
                onChange={(event) => {
                  if (c.countVersion === null && c.status) c.setCountVersion(c.status.version);
                  c.setDrawerCount(event.target.value);
                }}
              />
            </label>
            <label className="block text-sm text-ink">
              เงินรอฝากที่นับได้ในร้าน
              <Input
                type="number"
                numeric
                min="0"
                step="0.01"
                disabled={!c.isReady || Boolean(c.request) || c.isBusy || !c.status}
                data-testid="close-pending-count"
                value={c.pendingCount}
                className="mt-1"
                onChange={(event) => {
                  if (c.countVersion === null && c.status) c.setCountVersion(c.status.version);
                  c.setPendingCount(event.target.value);
                }}
              />
            </label>
          </Step>

          <Step n={3} title="ตรวจส่วนต่างและยืนยัน">
            <Button
              variant="primary"
              size="lg"
              data-testid="cash-close-review"
              isLoading={c.isBusy}
              disabled={!c.request && !c.canReview}
              onClick={() => void c.review()}
              className="w-full"
            >
              {c.request ? "ลองยืนยันรายการเดิม" : c.latest ? "บันทึกยอดนับฉบับใหม่" : "ตรวจยอดและปิดร้าน"}
            </Button>
            {!c.request && !c.canReview && (
              <p className="text-xs text-ink-muted">
                {c.isReady ? "กรอกยอดนับให้ครบทั้งสองกองก่อน" : "ทำขั้นที่ 1 และ 2 ให้เสร็จก่อน"}
              </p>
            )}
          </Step>
        </>
      )}

      {c.latest && (
        <div
          className="space-y-2 rounded-control border border-border-subtle bg-sunken p-4 text-sm text-ink"
          data-testid="cash-closing-snapshot"
        >
          <p className="font-semibold">
            ปิดร้านฉบับ {c.latest.revision} ·{" "}
            {new Date(c.latest.asOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}
          </p>
          <p className="num">
            นับเงินเก๊ะ ฿{formatMoney(c.latest.drawerCount ?? "0")} · ส่วนต่าง ฿{formatMoney(c.latest.drawerVariance ?? "0")}
          </p>
          <p className="num">
            นับเงินรอฝาก ฿{formatMoney(c.latest.pendingCount ?? "0")} · ส่วนต่าง ฿{formatMoney(c.latest.pendingVariance ?? "0")}
          </p>
          {c.latest.note && <p className="text-ink-muted">หมายเหตุ: {c.latest.note}</p>}
          <Button
            size="sm"
            variant="secondary"
            disabled={c.isBusy}
            onClick={() => void c.resendLatest(c.latest!.id)}
          >
            ส่งสรุปเดิมเข้า LINE
          </Button>
        </div>
      )}

      {!isToday && !c.latest && <p className="text-sm text-ink-muted">ไม่มีบันทึกเงินสดสองกองของวันนี้</p>}
      {c.error && <InlineAlert tone="danger">{c.error}</InlineAlert>}

      <ConfirmDialog
        open={c.isConfirmOpen}
        title="ยืนยันยอดนับ"
        confirmLabel="บันทึกและส่ง LINE"
        confirmTestId="cash-close-confirm"
        isBusy={c.isBusy}
        canConfirm={!c.hasDiff || c.note.trim().length > 0}
        onClose={c.cancelReview}
        onConfirm={() => void c.confirm()}
      >
        {c.request && (
          <div className="space-y-3 text-sm text-ink">
            {(
              [
                ["เงินเก๊ะ", c.request.payload.drawerCount, c.status?.drawer, c.diff?.drawer],
                ["เงินรอฝากในร้าน", c.request.payload.pendingCount, c.status?.available, c.diff?.pending],
              ] as const
            ).map(([label, counted, system, difference]) => (
              <p key={label} className="num">
                <span className="font-semibold">{label}</span> · นับได้ ฿{formatMoney(counted)}
                {c.isOwner && system ? ` · ระบบ ฿${formatMoney(system)}` : ""}
                {difference !== undefined ? ` · ${differenceText(difference)}` : ""}
              </p>
            ))}
            <label className="block">
              <span className="text-xs font-semibold text-ink-muted">
                {c.hasDiff ? "ยอดไม่ตรง กรุณาบอกสาเหตุ (จำเป็น)" : "หมายเหตุ (ไม่บังคับ)"}
              </span>
              <Textarea
                disabled={Boolean(c.request.submitted) || c.isBusy}
                maxLength={1000}
                value={c.note}
                onChange={(event) => c.setNote(event.target.value)}
                className="mt-1"
              />
            </label>
          </div>
        )}
        <p className="text-xs text-ink-muted">
          การบันทึกยอดนับไม่ปรับยอดเงินในระบบ หากมีส่วนต่างให้เจ้าของแก้ไขพร้อมเหตุผล
        </p>
      </ConfirmDialog>
    </section>
  );
}
