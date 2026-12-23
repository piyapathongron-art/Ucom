import type { CashStatus } from "@/lib/cash/types";
import { PageFrame } from "@/app/_components/PageFrame";
import { InlineAlert, StatCard, formatBaht } from "@/app/_components/ui";
import CashRecovery from "./cash-recovery";
import DaySelection from "./day-selection";
import HandoverCard from "./handover-card";

export default function CashDeposit({
  status,
  userName,
  isCompact = false,
}: {
  status: CashStatus;
  userName?: string;
  isCompact?: boolean;
}) {
  const ongoing = status.handovers.filter((item) => ["handed_over", "disputed"].includes(item.state));
  const reported = status.handovers.filter((item) => item.state === "reported");
  const isMoneyOut = status.handovers.some((item) => item.state === "handed_over");

  const body = (
    <div className="space-y-5" data-testid="cash-deposit">
      <CashRecovery />
      {!status.epoch ? (
        <>
          <InlineAlert tone="info">
            <p className="font-bold">เจ้าของร้านกำลังเตรียมยอดเงินเริ่มต้น</p>
            <p className="mt-1 text-xs font-normal">
              ยังฝากเงินผ่านหน้านี้ไม่ได้ กรุณาติดต่อเจ้าของร้าน เมื่อเตรียมยอดเรียบร้อยแล้วจึงเริ่มได้
            </p>
          </InlineAlert>
          <ol className="space-y-4" aria-label="ขั้นตอนฝากเงิน">
            <li className="flex gap-3">
              <span className="ucom-surface flex h-8 w-8 shrink-0 items-center justify-center font-bold text-ink">
                1
              </span>
              <div>
                <h2 className="font-bold text-ink">เลือกวันและนำเงินออกไปฝาก</h2>
                <p className="text-sm text-ink-muted">
                  เลือกยอดค้างฝาก แยกเงินเข้าเก๊ะ และยืนยันก่อนหยิบเงินออก
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="ucom-surface flex h-8 w-8 shrink-0 items-center justify-center font-bold text-ink">
                2
              </span>
              <div>
                <h2 className="font-bold text-ink">แนบสลิปและส่งสรุปเข้า LINE</h2>
                <p className="text-sm text-ink-muted">แจ้งยอดที่ฝากจริง หลังฝากเงินเรียบร้อยแล้ว</p>
              </div>
            </li>
          </ol>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="เงินเก๊ะ" value={formatBaht(status.drawer)} className="p-4" />
            <StatCard label="เงินรอฝากในร้าน" value={formatBaht(status.available)} highlight className="p-4" />
          </div>

          {ongoing.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-bold text-ink">2 · แจ้งผลเงินที่นำออกไปฝาก</h2>
              <p className="text-sm text-ink-muted">ทำรายการที่ถือเงินอยู่ให้เรียบร้อยก่อนเริ่มรายการใหม่</p>
              {ongoing.map((item) => (
                <HandoverCard key={item.id} item={item} status={status} isCompact />
              ))}
            </section>
          )}

          {reported.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-bold text-ink">แจ้งฝากแล้ว รอเจ้าของตรวจ</h2>
              {reported.map((item) => (
                <HandoverCard key={item.id} item={item} status={status} isCompact />
              ))}
            </section>
          )}

          {!isMoneyOut && (
            <section className="ucom-surface space-y-3 p-4">
              <h2 className="text-lg font-bold text-ink">1 · เลือกวันและนำเงินออกไปฝาก</h2>
              <p className="text-sm text-ink-muted">
                ยืนยันรายการนี้ก่อนหยิบเงินออกจากร้าน หลังฝากแล้วจึงแนบสลิปในขั้นตอนที่ 2
              </p>
              {status.dayAllocationsEnabled ? (
                <DaySelection
                  key={`${status.epoch}:${status.version}`}
                  status={status}
                  userName={userName}
                  isCompact
                />
              ) : (
                <InlineAlert tone="info">
                  เจ้าของร้านกำลังเตรียมรายการวัน กรุณาติดต่อเจ้าของร้านก่อนนำเงินออก
                </InlineAlert>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );

  // ADR 0029: `/liff/deposit` stays full-bleed mobile-first without sidebar or extra nav chrome.
  if (isCompact) {
    return (
      <main className="mx-auto w-full max-w-lg space-y-5 p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <header>
          <p className="mb-1 text-xs font-semibold text-ink-muted">Ucom · บัญชีร้าน</p>
          <h1 className="text-2xl font-bold text-ink">ฝากเงินร้าน</h1>
        </header>
        {body}
      </main>
    );
  }

  return (
    <PageFrame page="cash" title="ฝากเงินร้าน" description="นำเงินออกไปฝาก แนบสลิป และติดตามสถานะการตรวจ">
      <div className="mx-auto w-full max-w-lg">{body}</div>
    </PageFrame>
  );
}
