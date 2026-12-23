"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Json } from "@/lib/types/database";
import { getReceivingDevice, getReceivingDeviceToken } from "@/lib/cash/client";
import { parseMoney } from "@/lib/cash/money";
import { UserFacingError, toSafeUserError } from "@/lib/errors";
import { Button, InlineAlert } from "@/app/_components/ui";
import { cashActor, executeCash } from "./actions";
import {
  CASH_OPERATION_EVENT,
  assertStoredCashIntent,
  clearCashIntent,
  refreshCashOperations,
  saveCashIntent,
  withCashOperationLock,
  type CashIntent,
} from "@/lib/cash/operations";
import { readQueue } from "../pos/queue";
import type { CashSource } from "@/lib/cash/types";
import { bangkokNowLocal, uploadCashEvidenceFile } from "./cash-form-helpers";

export { Check, Field } from "./cash-form-helpers";

const moneyKeys = new Set(["amount", "bank", "drawer", "pending", "returned", "minimum", "drawerBeforeDeparture"]);
const numberKeys = new Set(["version", "weekday", "overdueHours"]);
const boolKeys = new Set([
  "confirmed",
  "physicallyReturned",
  "queueDrained",
  "physicallyPaused",
  "enabled",
  "drawerPhysicallySeparated",
  "confirmNoPendingBills",
]);

export default function CashForm({
  action,
  epoch,
  fields = {},
  children,
  label,
  uploadHandOver,
  isDisabled = false,
  disabledReason,
  check,
  sources,
  preparePayload,
  onSuccess,
}: {
  action: string;
  epoch: string | null;
  fields?: Record<string, Json>;
  children: ReactNode;
  label: string;
  uploadHandOver?: string;
  isDisabled?: boolean;
  disabledReason?: string;
  check?: (form: FormData) => string | null;
  sources?: CashSource[];
  preparePayload?: (form: FormData, base: Record<string, Json>) => Record<string, Json>;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const scope = String(fields.handoverId ?? fields.id ?? fields.kind ?? "new");
  const [job, setJob] = useState<CashIntent | null>(null);
  const [hasBlockedIntent, setHasBlockedIntent] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  // Pending jobs persist in localStorage via refreshCashOperations / saveCashIntent (survives LINE/Safari reloads).
  useEffect(() => {
    const refresh = () => {
      const entries = refreshCashOperations();
      const matched = entries.find(
        (item) =>
          item.intent?.action === action &&
          item.intent.payload &&
          typeof item.intent.payload === "object" &&
          !Array.isArray(item.intent.payload) &&
          String(item.intent.payload.handoverId ?? item.intent.payload.id ?? item.intent.payload.kind ?? "new") === scope,
      );
      setJob(matched?.intent ?? null);
      setHasBlockedIntent(entries.length > 0);
    };
    Promise.resolve().then(refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener(CASH_OPERATION_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CASH_OPERATION_EVENT, refresh);
    };
  }, [action, scope]);

  async function submit(form: FormData) {
    if (isBusy || (isDisabled && !job)) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      await withCashOperationLock(job?.id ?? null, async () => {
        let pending = job;
        if (!pending) {
          if (refreshCashOperations().length) {
            throw new UserFacingError("มีรายการเดิมรอยืนยันผล กรุณาตรวจรายการเดิมก่อนทำรายการใหม่");
          }
          const actorId = await cashActor();
          if (!actorId) throw new UserFacingError("กรุณาเข้าสู่ระบบด้วยบัญชีร้าน");
          const problem = check?.(form);
          if (problem) throw new UserFacingError(problem);

          let payload: Record<string, Json> = { ...fields };
          for (const [key, value] of form.entries()) {
            if (value instanceof File || key.startsWith("$ACTION") || key === "confirmedInput") continue;
            if (key === "custodianId" && String(value).trim() === "") continue;
            payload[key] = moneyKeys.has(key)
              ? parseMoney(value, action === "adjust")
              : numberKeys.has(key)
                ? Number(value)
                : boolKeys.has(key)
                  ? value === "true"
                  : value;
          }
          if (sources) {
            const source = sources.find((item) => `${item.table}:${item.id}` === payload.sourceChoice);
            if (!source) throw new UserFacingError("เลือกรายการต้นทางที่ต้องการแก้ไข");
            delete payload.sourceChoice;
            if (action === "correct") {
              payload.table = source.table;
              payload.id = source.id;
            }
            if (action === "adjust") payload.sourceOperationId = source.operationId;
          }
          if (preparePayload) payload = preparePayload(form, payload);
          if (action === "open") {
            if (!window.matchMedia("(min-width: 1024px)").matches) {
              throw new UserFacingError("เปิดยอดตั้งต้นบนเครื่องรับเงินหลักของร้านเท่านั้น");
            }
            if (readQueue().length) {
              throw new UserFacingError("ยังมีบิลในคิวบนเครื่องนี้ ต้องซิงก์ให้เซิร์ฟเวอร์รับครบก่อนนับยอดตั้งต้น");
            }
            payload.device = getReceivingDevice();
            payload.deviceToken = getReceivingDeviceToken();
          }
          if (uploadHandOver) {
            payload.evidencePath = await uploadCashEvidenceFile(uploadHandOver, form.get("file"));
            if (action === "settle") {
              const rawTime = String(payload.depositedAt ?? "").trim() || bangkokNowLocal();
              payload.depositedAt = new Date(`${rawTime}+07:00`).toISOString();
            }
          }
          pending = {
            storageVersion: 2,
            id: crypto.randomUUID(),
            actorId,
            epoch,
            action,
            payload,
            status: "unresolved",
          };
          saveCashIntent(pending);
          setJob(pending);
        }

        if (!pending.actorId || (await cashActor()) !== pending.actorId) {
          throw new UserFacingError("ต้องใช้บัญชีผู้ทำรายการเดิมเพื่อยืนยันผล รายการเก่าต้องตรวจเจ้าของคำขอก่อน");
        }
        assertStoredCashIntent(pending);
        const result = await executeCash(pending.id, pending.epoch, pending.action, pending.payload, pending.actorId);
        setFeedback({ tone: result.ok ? "success" : "danger", text: result.message });
        if (
          (result.ok || ("rejected" in result && result.rejected)) &&
          "actorId" in result &&
          result.actorId === pending.actorId &&
          "id" in result &&
          result.id === pending.id
        ) {
          if (result.ok && "notificationSent" in result && result.notificationSent === false) {
            localStorage.setItem(`ucom-cash-notification-v1:${pending.id}`, pending.actorId);
          }
          clearCashIntent(pending);
          setJob(null);
          if (result.ok) {
            formRef.current?.reset();
            toast.success(result.message);
            onSuccess?.();
          }
          router.refresh();
        }
        if (result.ok) router.refresh();
      });
    } catch (error) {
      setFeedback({
        tone: "danger",
        text: toSafeUserError(error, "ยังไม่ทราบผล กดลองอีกครั้งด้วยรายการเดิม"),
      });
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        void submit(new FormData(event.currentTarget));
      }}
      className="flex flex-col gap-3"
    >
      <fieldset disabled={isBusy || Boolean(job) || hasBlockedIntent} className="flex flex-col gap-3">
        {children}
      </fieldset>
      {hasBlockedIntent && (
        <InlineAlert tone="warning">
          มีรายการเงินเดิมรอยืนยัน ต้องใช้บัญชีผู้ทำรายการเดิมตรวจผลก่อนทำรายการใหม่
        </InlineAlert>
      )}
      {job && <InlineAlert tone="warning">ลองซ้ำด้วยข้อมูลเดิมก่อนทำรายการอื่น</InlineAlert>}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        isLoading={isBusy}
        loadingLabel="กำลังบันทึก…"
        disabled={!job && (isDisabled || hasBlockedIntent)}
        className="w-full"
      >
        {job ? "ลองรายการเดิมซ้ำ" : label}
      </Button>
      {isDisabled && !job && !hasBlockedIntent && disabledReason && (
        <p className="text-sm text-ink-muted">{disabledReason}</p>
      )}
      {feedback && <InlineAlert tone={feedback.tone}>{feedback.text}</InlineAlert>}
    </form>
  );
}
