"use client";

import { useState } from "react";
import type { CashHandover, CashStatus } from "@/lib/cash/types";
import { formatMoney, moneyCents } from "@/lib/cash/money";
import { lineDayLabel } from "@/lib/cash/day-selection";
import { Badge, Button, InlineAlert, type BadgeTone } from "@/app/_components/ui";
import CashForm, { Check, Field } from "./cash-form";
import { evidenceUrl, resendCashSnapshot } from "./actions";

function settleMismatch(form: FormData, amount: string) {
  const total = ["bank", "drawer", "returned"].reduce(
    (sum, key) => sum + moneyCents(String(form.get(key) ?? "") || "0"),
    BigInt(0),
  );
  const remainder = Number(moneyCents(amount) - total) / 100;
  if (remainder === 0) return null;
  const shown = formatMoney(Math.abs(remainder).toFixed(2));
  return remainder > 0
    ? `ยอดยังขาด ฿${shown} — ใส่เงินที่เหลือกลับร้าน (คืนเข้าเก๊ะ/คืนกองรอฝาก) ให้รวมครบ ฿${formatMoney(amount)}`
    : `ยอดรวมเกินเงินที่นำออกไป ฿${shown} ตรวจยอดฝากอีกครั้ง`;
}

const states: Record<CashHandover["state"], { label: string; tone: BadgeTone }> = {
  handed_over: { label: "กำลังไปฝาก", tone: "warning" },
  reported: { label: "แจ้งฝากแล้ว รอตรวจ", tone: "info" },
  confirmed: { label: "เจ้าของยืนยันแล้ว", tone: "success" },
  disputed: { label: "หลักฐานต้องแก้ไข", tone: "danger" },
  returned: { label: "คืนเงินเข้าร้านแล้ว", tone: "neutral" },
};

export default function HandoverCard({
  item,
  status,
  isCompact = false,
}: {
  item: CashHandover;
  status: CashStatus;
  isCompact?: boolean;
}) {
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);

  const displayCustodian = item.custodianName || item.custodian;
  const canSettle = item.canSettle !== false;
  const stateMeta = states[item.state];

  async function viewEvidence() {
    setIsBusy(true);
    try {
      const signed = await evidenceUrl(item.id);
      setUrl(signed);
      if (!signed) setFeedback({ tone: "danger", text: "ไม่สามารถเปิดหลักฐานได้" });
    } catch {
      setFeedback({ tone: "danger", text: "ไม่สามารถเปิดหลักฐานได้" });
    } finally {
      setIsBusy(false);
    }
  }

  async function resend() {
    setIsBusy(true);
    try {
      const ok = await resendCashSnapshot(item.snapshot?.eventOperationId ?? item.id);
      setFeedback(
        ok
          ? { tone: "success", text: "ส่ง LINE ซ้ำแล้ว" }
          : { tone: "danger", text: "ส่งไม่สำเร็จ รายการเงินยังอยู่ตามเดิม" },
      );
    } catch {
      setFeedback({ tone: "danger", text: "ส่งไม่สำเร็จ" });
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <article className="ucom-surface space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="num font-bold text-ink">
            {displayCustodian} · ฿{formatMoney(item.amount)}
          </h3>
          <p className="text-xs text-ink-muted">
            {new Date(item.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}
            {item.reporterName && item.reporterName !== displayCustodian
              ? ` · บันทึกโดย ${item.reporterName}`
              : ""}
          </p>
        </div>
        <Badge tone={stateMeta.tone} dot>
          {stateMeta.label}
        </Badge>
      </div>

      {item.selectedTotal && (
        <p className="num text-sm text-ink">
          เงินที่เลือกจากวันที่ ฿{formatMoney(item.selectedTotal)} · เข้าเก๊ะก่อนออก ฿
          {formatMoney(item.drawerBeforeDeparture ?? "0")} · นำออกไปฝาก ฿
          {formatMoney(item.bankBound ?? item.amount)}
        </p>
      )}
      {item.selectedLines?.map((line) => (
        <p key={line.key} className="num text-xs text-ink-muted">
          {line.receiptDay ? lineDayLabel({ receiptDay: line.receiptDay, kind: "date" }) : "ยอดไม่ทราบวัน"} · ฿
          {formatMoney(line.amount)}
        </p>
      ))}

      {item.state === "handed_over" &&
        (canSettle ? (
          <>
            <details open={isCompact || undefined}>
              <summary className="min-h-11 flex cursor-pointer items-center text-sm font-semibold text-ink">
                แจ้งฝากและแนบสลิป
              </summary>
              <div className="mt-3">
                <CashForm
                  action="settle"
                  epoch={status.epoch}
                  fields={{ handoverId: item.id }}
                  uploadHandOver={item.id}
                  check={(form) => settleMismatch(form, item.amount)}
                  label={isCompact ? "ส่งสรุปเข้า LINE" : "ยืนยันแจ้งฝาก"}
                >
                  <p className="num text-sm text-ink-muted">
                    ยอดฝาก + เงินคืนเข้าเก๊ะเพิ่ม + คืนกองรอฝาก ต้องเท่ากับ ฿{formatMoney(item.amount)}{" "}
                    เศษก่อนออกเข้าร้านแล้ว ไม่ต้องนับซ้ำ
                  </p>
                  <Field
                    name="bank"
                    type="number"
                    label="ฝากธนาคารจริง (บาท)"
                    value={isCompact ? item.bankBound ?? item.amount : undefined}
                  />
                  {isCompact ? (
                    <details>
                      <summary className="min-h-11 flex cursor-pointer items-center text-sm text-ink-muted">
                        เงินเหลือกลับร้าน
                      </summary>
                      <div className="mt-2 space-y-3">
                        <Field name="drawer" type="number" label="เงินคืนเข้าเก๊ะเพิ่มหลังนำออก (บาท)" value="0" />
                        <Field name="returned" type="number" label="คืนกองรอฝาก (บาท)" value="0" />
                      </div>
                    </details>
                  ) : (
                    <>
                      <Field name="drawer" type="number" label="เงินคืนเข้าเก๊ะเพิ่มหลังนำออก (บาท)" value="0" />
                      <Field name="returned" type="number" label="คืนกองรอฝาก (บาท)" value="0" />
                    </>
                  )}
                  <Field name="depositedAt" type="datetime-local" label="วันและเวลาที่ฝากจริง (เวลาไทย)" isNow />
                  <label className="block text-xs font-semibold text-ink-muted">
                    หลักฐานฝากเงิน <span aria-hidden="true" className="text-danger">*</span>
                    <input
                      className="mt-1 block min-h-11 w-full text-sm text-ink"
                      name="file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      required
                    />
                  </label>
                  <Check
                    name="physicallyReturned"
                    label={
                      isCompact
                        ? "ยืนยันว่าเงินที่นำออกไปจัดการครบแล้ว (ฝากธนาคารแล้ว และเงินที่เหลือถ้ามีคืนเข้าร้านแล้ว)"
                        : "นำเศษเข้าเก๊ะและยอดคืนกองรอฝากกลับเข้าร้านแล้ว เงินที่นำออกได้รับการจัดการครบ"
                    }
                  />
                </CashForm>
              </div>
            </details>
            <details>
              <summary className="min-h-11 flex cursor-pointer items-center text-sm text-ink-muted">
                ยกเลิกและคืนเงินทั้งหมด
              </summary>
              <div className="mt-3">
                <CashForm
                  action="return"
                  epoch={status.epoch}
                  fields={{ handoverId: item.id }}
                  label="ยืนยันคืนเงินทั้งหมด"
                >
                  <Field name="reason" label="เหตุผลที่ไม่นำฝาก" />
                  <Check
                    name="physicallyReturned"
                    label="คืนเงินทั้งหมดเข้ากองเงินรอฝากในร้านแล้ว ยังไม่มีการฝากธนาคาร"
                  />
                </CashForm>
              </div>
            </details>
          </>
        ) : (
          <InlineAlert tone="info" testId={`handover-readonly-${item.id}`}>
            <span className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">ดูอย่างเดียว</Badge>
              <span>
                เฉพาะผู้ทำรายการ ผู้ถือเงินที่ได้รับมอบหมาย ({displayCustodian}) หรือเจ้าของร้านเท่านั้นที่แจ้งฝาก/คืนเงินได้
              </span>
            </span>
          </InlineAlert>
        ))}

      {item.bank !== null && (
        <p className="num text-sm text-ink">
          ฝาก ฿{formatMoney(item.bank)} · เข้าเก๊ะ ฿{formatMoney(item.drawer ?? "0")} · คืนรอฝาก ฿
          {formatMoney(item.returned ?? "0")}
        </p>
      )}
      {item.reviewNote && <p className="text-sm text-ink-muted">หมายเหตุตรวจ: {item.reviewNote}</p>}

      {(item.evidencePath || item.snapshot) && (
        <div className="flex flex-wrap items-center gap-2">
          {item.evidencePath && (
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void viewEvidence()}>
              เปิดหลักฐานส่วนตัว
            </Button>
          )}
          {url && (
            <a
              className="text-sm font-semibold text-accent underline"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              ดูหลักฐาน (ลิงก์อายุ 1 นาที)
            </a>
          )}
          {item.snapshot && (
            <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void resend()}>
              ส่งสรุปเดิมเข้า LINE อีกครั้ง
            </Button>
          )}
        </div>
      )}

      {item.state === "disputed" &&
        (canSettle ? (
          <details open={isCompact || undefined}>
            <summary className="min-h-11 flex cursor-pointer items-center text-sm font-semibold text-ink">
              ส่งหลักฐานใหม่
            </summary>
            <div className="mt-3">
              <CashForm
                action="evidence"
                epoch={status.epoch}
                fields={{ handoverId: item.id }}
                uploadHandOver={item.id}
                label={isCompact ? "ส่งสรุปเข้า LINE" : "ส่งหลักฐานแก้ไข"}
              >
                <Field name="reason" label="รายละเอียดที่แก้ไข" />
                <label className="block text-xs font-semibold text-ink-muted">
                  หลักฐานใหม่ <span aria-hidden="true" className="text-danger">*</span>
                  <input
                    name="file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    required
                    className="mt-1 block min-h-11 w-full text-sm text-ink"
                  />
                </label>
              </CashForm>
            </div>
          </details>
        ) : (
          <InlineAlert tone="info" testId={`handover-disputed-readonly-${item.id}`}>
            รอผู้ถือเงิน ({displayCustodian}) หรือเจ้าของร้านส่งหลักฐานแก้ไข
          </InlineAlert>
        ))}

      {feedback && <InlineAlert tone={feedback.tone}>{feedback.text}</InlineAlert>}
    </article>
  );
}
