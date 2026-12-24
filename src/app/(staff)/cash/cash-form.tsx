"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Json } from "@/lib/types/database";
import { CASH_PAUSE_KEY, buildRebindDevicePayload, getReceivingDevice, getReceivingDeviceToken } from "@/lib/cash/client";
import { parseMoney } from "@/lib/cash/money";
import { cashActor, executeCash, prepareCashEvidence } from "./actions";
import { CASH_OPERATION_EVENT, assertStoredCashIntent, clearCashIntent, refreshCashOperations, saveCashIntent, withCashOperationLock, type CashIntent } from "@/lib/cash/operations";
import { createClient } from "@/lib/supabase/client";
import { CashUserError, toSafeUserError } from "@/lib/errors";
import { readQueue } from "../pos/queue";
import type { CashSource } from "@/lib/cash/types";
import { ALERT } from "./cash-styles";

const moneyKeys = new Set(["amount", "bank", "drawer", "pending", "returned", "minimum", "drawerBeforeDeparture"]);
const numberKeys = new Set(["version", "weekday", "overdueHours"]);
const boolKeys = new Set(["confirmed", "physicallyReturned", "queueDrained", "physicallyPaused", "enabled", "drawerPhysicallySeparated", "confirmNoPendingBills"]);

function bangkokNowInputValue(): string {
  // Rounded up to the next minute so it is never earlier than the handover (within the 5-minute future tolerance).
  const rounded = new Date(Math.ceil(Date.now() / 60_000) * 60_000);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(rounded);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

// Ref callback (client only) so the Bangkok "now" default cannot cause a hydration mismatch.
function fillBangkokNow(input: HTMLInputElement | null) {
  if (input && !input.value) input.value = bangkokNowInputValue();
}
export function Field({ name, label, type = "text", value, required = true, isNow = false }: { name: string; label: string; type?: string; value?: string; required?: boolean; isNow?: boolean }) {
  return <label className="flex flex-col gap-1.5 text-sm font-semibold">{label}<input className="ucom-field h-12 px-4 text-base font-normal tabular-nums" type={type} name={name} defaultValue={value} required={required} step={type === "number" ? "0.01" : undefined} ref={isNow ? fillBangkokNow : undefined} /></label>;
}
export function Check({ name, label }: { name: string; label: string }) {
  return <label className="flex min-h-10 cursor-pointer items-start gap-3 text-sm leading-relaxed"><input type="checkbox" name={name} value="true" required className="mt-0.5 size-5 shrink-0 accent-primary" />{label}</label>;
}

export default function CashForm({ action, epoch, fields = {}, children, label, uploadHandOver, isDisabled = false, disabledReason, check, sources, onSuccess }: {
  action: string; epoch: string | null; fields?: Record<string, Json>; children: ReactNode; label: string; uploadHandOver?: string; isDisabled?: boolean;
  disabledReason?: string; check?: (form: FormData) => string | null; sources?: CashSource[]; onSuccess?: () => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const scope = String(fields.handoverId ?? fields.id ?? fields.kind ?? "new");
  const [job, setJob] = useState<CashIntent | null>(null);
  // Blocked until the first localStorage check; only a confirmed block shows the warning, so it does not flash on load.
  const [hasBlockedIntent, setHasBlockedIntent] = useState(true);
  const [isChecking, setIsChecking] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  useEffect(() => {
    const refresh = () => {
      const entries = refreshCashOperations();
      const matched = entries.find(item => item.intent?.action === action && item.intent.payload && typeof item.intent.payload === "object" && !Array.isArray(item.intent.payload) && String(item.intent.payload.handoverId ?? item.intent.payload.id ?? item.intent.payload.kind ?? "new") === scope);
      setJob(matched?.intent ?? null); setHasBlockedIntent(entries.length > 0); setIsChecking(false);
    };
    Promise.resolve().then(refresh);
    window.addEventListener("storage", refresh); window.addEventListener(CASH_OPERATION_EVENT, refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener(CASH_OPERATION_EVENT, refresh); };
  }, [action, scope]);
  async function submit(form: FormData) {
    if (isBusy || (isDisabled && !job)) return;
    setIsBusy(true);
    try {
      await withCashOperationLock(job?.id ?? null, async () => {
      let pending = job;
      if (!pending) {
        if (refreshCashOperations().length) throw new CashUserError("มีรายการเดิมรอยืนยันผล กรุณาตรวจรายการเดิมก่อนทำรายการใหม่");
        const actorId = await cashActor();
        if (!actorId) throw new CashUserError("กรุณาเข้าสู่ระบบด้วยบัญชีร้าน");
        const problem = check?.(form);
        if (problem) throw new CashUserError(problem);
        const payload: Record<string, Json> = { ...fields };
        for (const [key, value] of form.entries()) {
          if (value instanceof File || key.startsWith("$ACTION") || key === "confirmedInput") continue;
          payload[key] = moneyKeys.has(key) ? parseMoney(value, action === "adjust") : numberKeys.has(key) ? Number(value) : boolKeys.has(key) ? value === "true" : value;
        }
        if (sources) {
          const source = sources.find(item => `${item.table}:${item.id}` === payload.sourceChoice);
          if (!source) throw new CashUserError("เลือกรายการต้นทางที่ต้องการแก้ไข");
          delete payload.sourceChoice;
          if (action === "correct") { payload.table = source.table; payload.id = source.id; }
          if (action === "adjust") payload.sourceOperationId = source.operationId;
        }
        if (action === "open") {
          if (!window.matchMedia("(min-width: 1024px)").matches) throw new CashUserError("เปิดยอดตั้งต้นบนเครื่องรับเงินหลักของร้านเท่านั้น");
          if (readQueue().length) throw new CashUserError("ยังมีบิลในคิวบนเครื่องนี้ ต้องซิงก์ให้เซิร์ฟเวอร์รับครบก่อนนับยอดตั้งต้น");
          payload.device = getReceivingDevice();
          payload.deviceToken = getReceivingDeviceToken();
        }
        if (action === "rebind_device") {
          if (payload.confirmNoPendingBills !== true) throw new CashUserError("ต้องยืนยันว่าไม่มีบิลค้างบนเครื่องเดิม");
          const rebind = buildRebindDevicePayload(String(payload.reason ?? ""), true);
          payload.reason = rebind.reason;
          payload.confirmNoPendingBills = rebind.confirmNoPendingBills;
          payload.deviceId = rebind.deviceId;
          payload.deviceToken = rebind.deviceToken;
        }
        if (uploadHandOver) {
          const file = form.get("file");
          if (!(file instanceof File)) throw new CashUserError("แนบหลักฐานก่อนบันทึก");
          const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
          const ascii = new TextDecoder().decode(head);
          const hasValidHeader = file.type === "image/jpeg" ? head[0] === 255 && head[1] === 216 && head[2] === 255
            : file.type === "image/png" ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => head[i] === byte)
            : file.type === "image/webp" ? ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP" : file.type === "application/pdf" && ascii.startsWith("%PDF-");
          if (!hasValidHeader) throw new CashUserError("ชนิดไฟล์ไม่ตรงกับเนื้อหา กรุณาเลือกภาพหรือ PDF ที่ถูกต้อง");
          const result = await prepareCashEvidence(uploadHandOver, crypto.randomUUID(), file.type, file.size);
          if (result.error || !result.path || !result.token) throw new CashUserError(result.error ?? "อัปโหลดไม่สำเร็จ");
          const { error: uploadError } = await createClient().storage.from("ucom-cash-evidence").uploadToSignedUrl(result.path, result.token, file, { contentType: file.type });
          if (uploadError) throw new CashUserError("อัปโหลดไม่สำเร็จ ยังไม่ได้บันทึกการฝากเงิน");
          payload.evidencePath = result.path;
          if (action === "settle") {
            const rawDepositedAt = typeof payload.depositedAt === "string" ? payload.depositedAt.trim() : "";
            const bangkokValue = rawDepositedAt || bangkokNowInputValue();
            const parsedDate = new Date(`${bangkokValue}+07:00`);
            if (Number.isNaN(parsedDate.getTime())) throw new CashUserError("วันและเวลาที่ฝากไม่ถูกต้อง");
            payload.depositedAt = parsedDate.toISOString();
          }
        }
        pending = { storageVersion: 2, id: crypto.randomUUID(), actorId, epoch, action, payload, status: "unresolved" };
        saveCashIntent(pending); setJob(pending);
      }
      if (!pending.actorId || await cashActor() !== pending.actorId) throw new CashUserError("ต้องใช้บัญชีผู้ทำรายการเดิมเพื่อยืนยันผล รายการเก่าต้องตรวจเจ้าของคำขอก่อน");
      assertStoredCashIntent(pending);
      const result = await executeCash(pending.id, pending.epoch, pending.action, pending.payload, pending.actorId);
      setMessage({ text: result.message, isError: !result.ok });
      if ((result.ok || ("rejected" in result && result.rejected)) && "actorId" in result && result.actorId === pending.actorId && "id" in result && result.id === pending.id) {
        if (result.ok && "notificationSent" in result && result.notificationSent === false) localStorage.setItem(`ucom-cash-notification-v1:${pending.id}`, pending.actorId);
        clearCashIntent(pending); setJob(null);
        // Keep what staff typed (and the attached slip) when the server rejects; they fix one field and resend.
        // Toast too: a finished card (e.g. cancelled handover) leaves the list, taking its inline message with it.
        if (result.ok) {
          if (pending.action === "rebind_device" && pending.epoch) localStorage.removeItem(CASH_PAUSE_KEY + pending.epoch);
          formRef.current?.reset();
          toast.success(result.message);
          onSuccess?.();
        }
        router.refresh();
      }
      if (result.ok) router.refresh();
      });
    } catch (error) { setMessage({ text: toSafeUserError(error, "ยังไม่ทราบผล กดลองอีกครั้งด้วยรายการเดิม"), isError: true }); }
    finally { setIsBusy(false); }
  }
  // onSubmit, not action={}: React 19 resets uncontrolled fields after a form action, which wiped everything a rejected submit should keep.
  return <form ref={formRef} onSubmit={event => { event.preventDefault(); void submit(new FormData(event.currentTarget)); }} className="flex flex-col gap-3">
    <fieldset disabled={isBusy || Boolean(job) || hasBlockedIntent} className="flex min-w-0 flex-col gap-4">{children}</fieldset>
    {hasBlockedIntent && !isChecking && <p className="rounded-xl bg-warning-bg px-4 py-3 text-sm font-semibold text-warning">มีรายการเงินเดิมรอยืนยัน ต้องใช้บัญชีผู้ทำรายการเดิมตรวจผลก่อนทำรายการใหม่</p>}
    {job && <p className="rounded-xl bg-warning-bg px-4 py-3 text-sm font-semibold text-warning">ลองซ้ำด้วยข้อมูลเดิมก่อนทำรายการอื่น</p>}
    <button className="ucom-primary h-12 w-full px-5 text-base" disabled={isBusy || (!job && (isDisabled || hasBlockedIntent))}>{isBusy ? "กำลังบันทึก…" : job ? "ลองรายการเดิมซ้ำ" : label}</button>
    {isDisabled && !job && !hasBlockedIntent && disabledReason && <p className="text-sm text-muted-foreground">{disabledReason}</p>}
    {message && (message.isError ? <p role="alert" className={ALERT}>{message.text}</p> : <p role="status" className="text-sm">{message.text}</p>)}
  </form>;
}
