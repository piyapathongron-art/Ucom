import { toast } from "sonner";
import { THAI_CHOY_THAI_ACCOUNT, formatBaht } from "@/app/_components/ui";
import {
  RECEIPT_OFFLINE_MESSAGE,
  isCashQueueReadable,
  isDefiniteCashError,
  withReceivingMeta,
} from "@/lib/cash/client";
import { prepareReceipt, sendReceipt } from "@/lib/cash/receipt";
import type { CashMeta } from "@/lib/cash/types";
import { toSafeUserError } from "@/lib/errors";
import { lineTotal, type CartDraft, type CartLine } from "./types";

export async function runPosCheckout({
  lines,
  draft,
  clientUuid,
  isBusy,
  onMetaUpdated,
  onSuccess,
  onError,
}: {
  lines: CartLine[];
  draft: CartDraft;
  clientUuid: string;
  isBusy: boolean;
  onMetaUpdated: (meta: CashMeta) => void;
  onSuccess: (hasTopup: boolean) => void;
  onError: (message: string) => void;
}): Promise<boolean> {
  if (lines.length === 0) return false;
  const itemsTotal = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const billDiscountNum = Number(draft.billDiscount) || 0;
  const netTotal = itemsTotal - billDiscountNum;
  if (netTotal < 0) {
    onError("ยอดสุทธิต้องไม่ติดลบ กรุณาปรับส่วนลดก่อนปิดบิล");
    return false;
  }
  if (!isCashQueueReadable()) {
    onError("อ่านคิวบิลเดิมไม่ได้ กรุณาให้เจ้าของตรวจสอบก่อนรับเงินต่อ");
    return false;
  }
  if (isBusy) {
    onError("กำลังยืนยันคิวรับเงิน กรุณารอสักครู่แล้วลองใหม่");
    return false;
  }
  const hasTopup = lines.some((line) => line.kind === "topup");
  if (!navigator.onLine) {
    onError(RECEIPT_OFFLINE_MESSAGE);
    return false;
  }

  const receivingAccount =
    draft.paymentMethod === "transfer" ? draft.receivingAccount.trim() || null : null;

  const receiptDraft = {
    client_uuid: clientUuid,
    sold_at: new Date().toISOString(),
    payment_method: draft.paymentMethod,
    receiving_account: receivingAccount,
    bill_discount: billDiscountNum,
    bill_discount_reason: draft.billDiscountReason.trim() || null,
    note: draft.note.trim() || null,
    items: lines.map((l) =>
      l.kind === "product"
        ? {
            kind: "product",
            product_id: l.id,
            qty: l.qty,
            unit_price: l.unitPrice,
            item_discount: l.discount,
            item_discount_reason: l.discountReason || null,
          }
        : l.kind === "device"
          ? {
              kind: "device",
              device_unit_id: l.id,
              unit_price: l.unitPrice,
              item_discount: l.discount,
              item_discount_reason: l.discountReason || null,
            }
          : {
              kind: "topup",
              topup_carrier_id: l.carrierId,
              unit_price: l.amount,
            },
    ),
  };

  try {
    let succeeded = false;
    await withReceivingMeta(async (meta) => {
      const payload = prepareReceipt(receiptDraft, meta);
      onMetaUpdated({ ...meta, ackVersion: null });
      const { error: receiptError } = await sendReceipt(payload, meta);

      if (receiptError && isDefiniteCashError(receiptError)) {
        onError(toSafeUserError(receiptError));
        return;
      }
      if (receiptError) {
        onError(
          hasTopup
            ? "ยังยืนยันยอดวอลเล็ตไม่ได้ กรุณาตรวจการเชื่อมต่อแล้วลองปิดบิลเดิมอีกครั้ง"
            : "ยังยืนยันผลบิลไม่ได้ กรุณาตรวจการเชื่อมต่อแล้วลองยืนยันบิลเดิมอีกครั้ง ไม่ต้องรับเงินซ้ำ",
        );
        return;
      }

      const payLabel =
        draft.paymentMethod === "cash"
          ? "เงินสด"
          : receivingAccount === THAI_CHOY_THAI_ACCOUNT
            ? THAI_CHOY_THAI_ACCOUNT
            : receivingAccount
              ? `โอน (${receivingAccount})`
              : "โอน";
      toast.success(`ปิดบิลสำเร็จ ${formatBaht(netTotal)} · ${payLabel}`);
      onSuccess(hasTopup);
      succeeded = true;
    });
    return succeeded;
  } catch (failure) {
    onError(toSafeUserError(failure, "ตรวจสถานะเงินสดไม่สำเร็จ"));
    return false;
  }
}
