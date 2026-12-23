"use client";

import { useEffect, useState } from "react";
import type { CashHandover, CashStatus } from "@/lib/cash/types";
import { lineDayLabel } from "@/lib/cash/day-selection";
import { Modal } from "@/app/_components/Modal";
import { Badge, Button, InlineAlert, formatBaht } from "@/app/_components/ui";
import CashForm, { Check, Field } from "./cash-form";
import { evidenceUrl } from "./actions";

function EvidencePreview({ handoverId, path }: { handoverId: string; path: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [isFailed, setIsFailed] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    if (path) {
      evidenceUrl(handoverId).then(
        (signed) => {
          if (isCancelled) return;
          if (signed) setUrl(signed);
          else setIsFailed(true);
        },
        () => {
          if (!isCancelled) setIsFailed(true);
        },
      );
    }
    return () => {
      isCancelled = true;
    };
  }, [handoverId, path]);

  if (!path) return <InlineAlert tone="warning">ยังไม่มีหลักฐาน</InlineAlert>;
  if (isFailed) return <InlineAlert tone="warning">เปิดสลิปไม่ได้ ลองรีเฟรชหน้านี้</InlineAlert>;
  if (!url) return <p className="text-sm text-ink-muted">กำลังโหลดสลิป…</p>;

  // ponytail: short-lived signed URL, so a plain <img> instead of next/image.
  return /\.pdf$/i.test(path) ? (
    <a className="text-sm font-semibold text-accent underline" href={url} target="_blank" rel="noopener noreferrer">
      เปิดสลิป (PDF)
    </a>
  ) : (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="สลิปฝากเงิน" className="max-h-96 w-full rounded-lg bg-sunken object-contain" />
    </a>
  );
}

// Parent keys this card by `${id}:${state}` so the popup closes itself once the review moves the handover on.
export default function ReviewCard({ item, status }: { item: CashHandover; status: CashStatus }) {
  const [decision, setDecision] = useState<"approve" | "dispute" | null>(null);
  const isWaitingStaff = item.state === "disputed";
  const displayCustodian = item.custodianName || item.custodian;
  const close = () => setDecision(null);

  return (
    <article className="ucom-surface space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="num font-bold text-ink">
            {displayCustodian} · {formatBaht(item.amount)}
          </h3>
          <p className="text-xs text-ink-muted">
            {new Date(item.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}
            {item.reporterName && item.reporterName !== displayCustodian
              ? ` · บันทึกโดย ${item.reporterName}`
              : ""}
          </p>
        </div>
        <Badge tone={isWaitingStaff ? "danger" : "info"} dot>
          {isWaitingStaff ? "รอพนักงานส่งหลักฐานใหม่" : "แจ้งฝากแล้ว รอตรวจ"}
        </Badge>
      </div>

      {item.selectedLines && (
        <p className="num text-xs text-ink-muted">
          {item.selectedLines
            .map(
              (line) =>
                `${line.receiptDay ? lineDayLabel({ receiptDay: line.receiptDay, kind: "date" }) : "ยอดไม่ทราบวัน"} ${formatBaht(line.amount)}`,
            )
            .join(" · ")}
        </p>
      )}
      {item.bank !== null && (
        <p className="num text-sm text-ink">
          ฝาก {formatBaht(item.bank)} · เข้าเก๊ะ {formatBaht(item.drawer ?? "0")} · คืนเงินรอฝาก{" "}
          {formatBaht(item.returned ?? "0")}
        </p>
      )}
      {item.reviewNote && <p className="text-sm text-ink-muted">หมายเหตุตรวจ: {item.reviewNote}</p>}
      <EvidencePreview handoverId={item.id} path={item.evidencePath} />

      {!isWaitingStaff && (
        <div className="flex gap-3">
          <Button variant="primary" size="lg" className="flex-1" onClick={() => setDecision("approve")}>
            ถูกต้อง
          </Button>
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => setDecision("dispute")}>
            ขอแก้หลักฐาน
          </Button>
        </div>
      )}

      {decision && (
        <Modal
          open
          onClose={close}
          title={decision === "approve" ? "ยืนยันว่าสลิปถูกต้อง" : "ขอให้แก้หลักฐาน"}
          footer={
            <Button variant="secondary" onClick={close}>
              ยกเลิก
            </Button>
          }
        >
          <p className="num text-sm text-ink">
            {displayCustodian} · ฝาก {formatBaht(item.bank ?? item.amount)}
          </p>
          <CashForm
            action="review"
            epoch={status.epoch}
            fields={
              decision === "approve"
                ? { handoverId: item.id, confirmed: true, reason: "ตรวจแล้วถูกต้อง" }
                : { handoverId: item.id, confirmed: false }
            }
            label={decision === "approve" ? "ยืนยันว่าถูกต้อง" : "ส่งกลับให้แก้"}
          >
            {decision === "dispute" && <Field name="reason" label="ต้องแก้อะไร (พนักงานจะเห็นข้อความนี้)" />}
            <Check name="confirmedInput" label="ตรวจสลิปและรายการธนาคารแล้ว" />
          </CashForm>
        </Modal>
      )}
    </article>
  );
}
