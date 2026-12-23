"use client";

import { useState } from "react";
import type { CashStatus } from "@/lib/cash/types";
import type { Json } from "@/lib/types/database";
import { Modal } from "@/app/_components/Modal";
import { Button, FormField, InlineAlert, SegmentedTabs, Select, formatBaht } from "@/app/_components/ui";
import { buildRebindDevicePayload } from "@/lib/cash/client";
import { parseMoney } from "@/lib/cash/money";
import { UserFacingError } from "@/lib/errors";
import CashForm, { Check, Field } from "./cash-form";

type ToolId = "reminder" | "correct" | "adjust" | "refund" | "rebind";

const TOOLS: { id: ToolId; title: string; hint: string }[] = [
  { id: "reminder", title: "ตั้งการเตือนนำฝาก", hint: "เปิด/ปิด วัน เวลา และยอดขั้นต่ำที่ให้เตือน" },
  { id: "correct", title: "แก้รายการต้นทาง", hint: "แก้ยอดหรือกองเงินของรายการที่บันทึกไปแล้ว" },
  { id: "adjust", title: "ปรับยอดจากการนับ", hint: "ปรับระบบให้ตรงกับเงินที่นับได้จริง" },
  { id: "refund", title: "คืนเงินจริงให้ลูกค้า", hint: "บันทึกการคืนเงินสดจากกองที่เลือก" },
  { id: "rebind", title: "ย้ายเครื่องรับเงินหลัก (Rebind)", hint: "กำหนดให้เครื่องนี้เป็นเครื่อง POS หลักแทนเครื่องเดิม" },
];

export default function OwnerControls({
  status,
  initialCorrect,
}: {
  status: CashStatus;
  initialCorrect?: string;
}) {
  const matchedInitialCorrect =
    initialCorrect && status.sources?.some((s) => `${s.table}:${s.id}` === initialCorrect)
      ? initialCorrect
      : "";
  const [tool, setTool] = useState<ToolId | null>(matchedInitialCorrect ? "correct" : null);
  const [adjustDirection, setAdjustDirection] = useState<"add" | "sub">("add");

  if (!status.isOwner) return null;

  if (!status.epoch && !status.activationReady) {
    return (
      <section className="ucom-surface p-4">
        <h2 className="font-bold text-ink">ระบบสองกองเงิน</h2>
        <p className="mt-2 text-sm text-ink-muted">ยังไม่เปิดใช้งานจนกว่าจะตรวจครบและอนุมัติ</p>
      </section>
    );
  }

  if (!status.epoch) {
    return (
      <section className="ucom-surface p-4">
        <h2 className="mb-3 font-bold text-ink">เปิดยอดตั้งต้นบนเครื่องรับเงินหลัก</h2>
        <p className="mb-3 text-sm text-ink-muted">
          หยุดรับ/จ่ายเงิน ซิงก์คิวทุกบิลจนเซิร์ฟเวอร์รับครบ แล้วนับเงินสองกองบนเครื่อง POS หลัก
          ข้อมูลเก่าที่ยังไม่ซิงก์ต้องจัดประเภทก่อนเปิดใช้
        </p>
        <CashForm action="open" epoch={null} label="ยืนยันยอดตั้งต้น">
          <Field name="drawer" label="เงินเก๊ะที่นับจริง (บาท)" type="number" />
          <Field name="pending" label="เงินรอฝากที่นับจริง (บาท)" type="number" />
          <Field name="reason" label="บันทึกการตรวจยอด" />
          <Check name="queueDrained" label="ตรวจบนเครื่องรับเงินหลักแล้วว่าคิวซิงก์ว่างและเซิร์ฟเวอร์รับครบ" />
          <Check name="physicallyPaused" label="หยุดการรับ/จ่ายเงินและนับสองกองเรียบร้อย ไม่มีเงินอยู่ระหว่างนำฝาก" />
        </CashForm>
      </section>
    );
  }

  const sales = status.sources?.filter((item) => item.table === "sales" || item.table === "shop_income") ?? [];
  const current = TOOLS.find((item) => item.id === tool);

  return (
    <section className="ucom-surface p-4">
      <h2 className="mb-1 font-bold text-ink">เครื่องมือเจ้าของ</h2>
      <ul className="divide-y divide-border">
        {TOOLS.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              data-testid={`owner-tool-${item.id}`}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-accent"
              onClick={() => setTool(item.id)}
            >
              <span>
                <span className="block text-sm font-semibold text-ink">{item.title}</span>
                <span className="block text-xs text-ink-muted">{item.hint}</span>
              </span>
              <span aria-hidden="true" className="text-ink-muted">›</span>
            </button>
          </li>
        ))}
      </ul>

      {current && (
        <Modal
          open
          onClose={() => setTool(null)}
          title={current.title}
          size="md"
          footer={<Button variant="secondary" onClick={() => setTool(null)}>ปิด</Button>}
        >
          {tool === "reminder" && (
            <CashForm action="reminder" epoch={status.epoch} label="บันทึกการเตือน" onSuccess={() => setTool(null)}>
              <FormField label="สถานะ">
                <Select name="enabled" defaultValue={String(status.reminder?.enabled ?? false)}>
                  <option value="false">ปิด</option>
                  <option value="true">เปิด</option>
                </Select>
              </FormField>
              <FormField label="วัน">
                <Select name="weekday" defaultValue={String(status.reminder?.weekday ?? 5)}>
                  {["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"].map((day, i) => (
                    <option key={day} value={i}>{day}</option>
                  ))}
                </Select>
              </FormField>
              <Field name="time" type="time" label="เวลาไทย" value={status.reminder?.time ?? "10:00"} />
              <Field name="minimum" type="number" label="ยอดขั้นต่ำที่ให้เตือน (บาท)" value={status.reminder?.minimum ?? "0"} />
              <Field name="overdueHours" type="number" label="แจ้งเงินที่กำลังไปฝากเกิน (ชั่วโมง)" value={String(status.reminder?.overdueHours ?? 24)} />
            </CashForm>
          )}

          {tool === "correct" && (
            <CashForm
              action="correct"
              epoch={status.epoch}
              sources={status.sources ?? []}
              isDisabled={!status.sources?.length}
              disabledReason="ยังไม่มีรายการหลังเปิดระบบให้แก้"
              label="ยืนยันการแก้ไข"
              onSuccess={() => setTool(null)}
            >
              <SourceChoice status={status} defaultValue={matchedInitialCorrect} />
              <Field name="amount" type="number" min="0" label="ยอดที่ถูกต้อง (บาท)" />
              <Fund />
              <Field name="reason" label="เหตุผลที่แก้" />
              <Check name="confirmedInput" label="ตรวจรายการต้นทางและยอดที่ถูกต้องแล้ว" />
            </CashForm>
          )}

          {tool === "adjust" && (
            <CashForm
              action="adjust"
              epoch={status.epoch}
              fields={{ kind: "reconciliation" }}
              isDisabled={!status.movements.length}
              disabledReason="ยังไม่มีรายการเงินสดให้อ้างอิง"
              label="ยืนยันปรับยอดจากการนับ"
              preparePayload={(form, base): Record<string, Json> => {
                const parsed = parseMoney(String(form.get("amount") ?? "").trim(), false);
                if (parsed === "0.00") throw new UserFacingError("กรอกยอดปรับมากกว่า 0 บาท");
                return { ...base, amount: adjustDirection === "sub" ? `-${parsed}` : parsed };
              }}
              onSuccess={() => setTool(null)}
            >
              <FormField label="อ้างอิงรายการเงินสด" required>
                <Select name="sourceOperationId" required defaultValue="">
                  <option value="" disabled>เลือกรายการอ้างอิง</option>
                  {[...new Map(status.movements.map((item) => [item.operationId, item])).values()].map((item) => (
                    <option key={item.operationId} value={item.operationId}>
                      {new Date(item.createdAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })} · ยอดตั้งต้น/รายการเงินสด · {formatBaht(item.amount)}
                    </option>
                  ))}
                </Select>
              </FormField>
              <Fund cashOnly />
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-ink-muted">ทิศทางการปรับยอด</span>
                <SegmentedTabs
                  items={[
                    { value: "add", label: "เพิ่ม (+)", testId: "cash-adjust-add" },
                    { value: "sub", label: "ลด (−)", testId: "cash-adjust-sub" },
                  ]}
                  value={adjustDirection}
                  onChange={setAdjustDirection}
                  size="sm"
                  ariaLabel="ทิศทางการปรับยอด"
                />
              </div>
              <Field name="amount" type="number" min="0.01" label="จำนวนเงินที่ปรับ (บาท)" />
              <Field name="reason" label="เหตุผล" />
              <Check name="confirmedInput" label="ยืนยันการเปลี่ยนเงินจริงและแหล่งเงินแล้ว" />
            </CashForm>
          )}

          {tool === "refund" && (
            <CashForm
              action="adjust"
              epoch={status.epoch}
              fields={{ kind: "refund" }}
              sources={sales}
              isDisabled={!sales.length}
              disabledReason="ยังไม่มีรายการขายหรือรายรับให้คืนเงิน"
              label="ยืนยันคืนเงินจริง"
              preparePayload={(form, base): Record<string, Json> => {
                const parsed = parseMoney(String(form.get("amount") ?? "").trim().replace(/^-/, ""), false);
                if (parsed === "0.00") throw new UserFacingError("กรอกยอดคืนเงินมากกว่า 0 บาท");
                return { ...base, amount: `-${parsed}` };
              }}
              onSuccess={() => setTool(null)}
            >
              <SourceChoice status={{ ...status, sources: sales }} />
              <Fund cashOnly />
              <Field name="amount" type="number" min="0.01" label="ยอดคืนให้ลูกค้า (บาท · ระบบหักออกอัตโนมัติ)" />
              <Field name="reason" label="เหตุผลที่คืน" />
              <Check name="confirmedInput" label="คืนเงินจริงให้ลูกค้าจากกองที่เลือกแล้ว" />
            </CashForm>
          )}

          {tool === "rebind" && (
            <CashForm
              action="rebind_device"
              epoch={status.epoch}
              label="ยืนยันย้ายเครื่องรับเงินหลัก"
              preparePayload={(form): Record<string, Json> => {
                if (form.get("confirmNoPendingBills") !== "true") {
                  throw new UserFacingError("กรุณายืนยันว่าไม่มีบิลค้างบนเครื่องเดิม");
                }
                const p = buildRebindDevicePayload(String(form.get("reason") ?? ""), true);
                return { deviceId: p.deviceId, deviceToken: p.deviceToken, reason: p.reason, confirmNoPendingBills: p.confirmNoPendingBills };
              }}
              onSuccess={() => setTool(null)}
            >
              <InlineAlert tone="warning">
                การย้ายเครื่องรับเงินหลักจะให้เครื่องนี้รับเงินและออกบิลแทนเครื่องเดิมทันที และแจ้งเตือนเข้า LINE
              </InlineAlert>
              <Field name="reason" label="เหตุผลในการย้ายเครื่อง (จำเป็น)" />
              <Check name="confirmNoPendingBills" label="ยืนยันว่าไม่มีบิลค้างบนเครื่องเดิม" />
            </CashForm>
          )}
        </Modal>
      )}
    </section>
  );
}

function Fund({ cashOnly = false }: { cashOnly?: boolean }) {
  return (
    <FormField label="กองเงิน">
      <Select name="fund">
        <option value="drawer">เงินเก๊ะ</option>
        <option value="pending">เงินรอฝาก</option>
        {!cashOnly && <option value="transfer">บัญชีร้าน</option>}
      </Select>
    </FormField>
  );
}

function SourceChoice({ status, defaultValue = "" }: { status: CashStatus; defaultValue?: string }) {
  return (
    <FormField label="รายการต้นทาง" required hint={!status.sources?.length ? "ยังไม่มีรายการหลังเปิดระบบที่เลือกได้" : undefined}>
      <Select name="sourceChoice" required defaultValue={defaultValue}>
        <option value="" disabled>เลือกรายการ</option>
        {status.sources?.map((item) => (
          <option key={`${item.table}:${item.id}`} value={`${item.table}:${item.id}`}>
            {new Date(item.movedAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" })} · {item.label} · {formatBaht(item.amount)} · {item.fund === "drawer" ? "เก๊ะ" : item.fund === "pending" ? "รอฝาก" : "โอน"}
          </option>
        ))}
      </Select>
    </FormField>
  );
}
