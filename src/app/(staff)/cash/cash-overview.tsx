"use client";

import Link from "next/link";
import type { CashStatus, CashHandover } from "@/lib/cash/types";
import { moneyCents } from "@/lib/cash/money";
import { PageFrame } from "@/app/_components/PageFrame";
import { InlineAlert, StatCard, formatBaht } from "@/app/_components/ui";
import DaySelection from "./day-selection";
import CashRecovery from "./cash-recovery";
import CashHistory from "./cash-history";
import OwnerControls from "./owner-controls";
import HandoverCard from "./handover-card";
import ReviewCard from "./review-card";

// Owner page, in the order the owner works: review slips → balances → money out → new deposit → history → tools.
export default function CashOverview({
  status,
  userName,
  focusedHandover,
  focusError,
  initialCorrect,
}: {
  status: CashStatus;
  userName?: string;
  focusedHandover?: CashHandover | null;
  focusError?: string;
  initialCorrect?: string;
}) {
  const isReviewable = (item: CashHandover) => item.state === "reported" || item.state === "disputed";
  const toReview = status.handovers.filter(isReviewable);
  if (focusedHandover && isReviewable(focusedHandover) && !toReview.some((item) => item.id === focusedHandover.id)) {
    toReview.unshift(focusedHandover);
  }
  const moneyOut = status.handovers.filter((item) => item.state === "handed_over");
  const hasReserved = moneyCents(status.reserved) > BigInt(0);

  return (
    <PageFrame
      page="cash"
      title="เงินสดร้าน"
      description={
        status.epoch
          ? `ยอด ณ ${new Date(status.asOf).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}`
          : "ระบบสองกองเงิน (เงินเก๊ะและเงินรอฝาก)"
      }
      actions={
        <Link href="/close-day" className="ucom-secondary min-h-10 px-4 py-2 text-sm">
          ไปหน้าปิดร้าน
        </Link>
      }
    >
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <CashRecovery />
        {focusError && <InlineAlert tone="danger">{focusError}</InlineAlert>}
        {focusedHandover && !isReviewable(focusedHandover) && (
          <section className="space-y-2">
            <h2 className="font-bold text-ink">รายการจากลิงก์ LINE</h2>
            <HandoverCard item={focusedHandover} status={status} />
          </section>
        )}

        {status.epoch ? (
          <>
            {toReview.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-bold text-ink">ต้องตรวจ ({toReview.length})</h2>
                {toReview.map((item) => (
                  <ReviewCard key={`${item.id}:${item.state}`} item={item} status={status} />
                ))}
              </section>
            )}

            <section aria-label="ยอดเงิน">
              <div className={`grid gap-3 ${hasReserved ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
                <StatCard label="เงินเก๊ะ" value={formatBaht(status.drawer)} />
                <StatCard label="เงินรอฝากในร้าน" value={formatBaht(status.available)} highlight />
                {hasReserved && <StatCard label="กำลังไปฝาก" value={formatBaht(status.reserved)} />}
              </div>
            </section>

            {moneyOut.length > 0 && (
              <section className="space-y-3">
                <h2 className="font-bold text-ink">แจ้งผลเงินที่นำออกไปฝาก</h2>
                {moneyOut.map((item) => (
                  <HandoverCard key={item.id} item={item} status={status} />
                ))}
              </section>
            )}

            {moneyOut.length === 0 && (
              <details className="ucom-surface p-4">
                <summary className="min-h-11 flex cursor-pointer items-center font-bold text-ink">
                  นำเงินไปฝาก
                </summary>
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-ink-muted">
                    บันทึกก่อนหยิบเงินออกจากร้าน ระบบกันยอดนี้ไว้จนแจ้งฝากหรือคืนเงินจริง
                  </p>
                  {status.dayAllocationsEnabled ? (
                    <DaySelection key={`${status.epoch}:${status.version}`} status={status} userName={userName} />
                  ) : (
                    <InlineAlert tone="warning">
                      ยังไม่เปิดระบบเลือกวัน กรุณาให้เจ้าของตรวจการย้ายยอดก่อนนำเงินออก
                    </InlineAlert>
                  )}
                </div>
              </details>
            )}

            <CashHistory movements={status.movements} handovers={status.handovers} />
          </>
        ) : (
          <InlineAlert tone="info">
            ยังไม่เปิดระบบสองกองเงิน เจ้าของต้องตรวจคิวและนับยอดตั้งต้นก่อน
          </InlineAlert>
        )}

        <OwnerControls status={status} initialCorrect={initialCorrect} />
      </div>
    </PageFrame>
  );
}
