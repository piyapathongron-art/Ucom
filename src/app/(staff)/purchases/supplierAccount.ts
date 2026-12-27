import type { CashPaymentFund } from "@/lib/cash/types";

// Where the money for a supplier comes from. Only drawer and pending cash touch the cash book (ADR 0037).
export type PaySource = CashPaymentFund | "owner";
export type SupplierEntryKind = "opening" | "payment" | "refund" | "adjustment";

export const PAY_SOURCES: { value: PaySource; label: string }[] = [
  { value: "transfer", label: "โอนจากบัญชีร้าน" },
  { value: "drawer", label: "เงินสดในเก๊ะ" },
  { value: "pending", label: "เงินสดรอฝาก" },
  { value: "owner", label: "เงินส่วนตัวเจ้าของ" },
];

export const METHOD_LABEL: Record<string, string> = { cash: "เงินสด", transfer: "โอนจากบัญชีร้าน", owner: "เงินส่วนตัวเจ้าของ" };
export const SUPPLIER_KIND_LABEL: Record<string, string> = {
  bill: "บิลซื้อเข้า", opening: "ยอดยกมา", payment: "จ่ายเงิน", return: "คืนของ", refund: "รับเงินคืน", adjustment: "ปรับยอด",
};

export const isCash = (source: PaySource): source is "drawer" | "pending" => source === "drawer" || source === "pending";
export const payMethod = (source: PaySource) => (isCash(source) ? "cash" : source);

/** Typed amount as the plain text the database reads, or null when it is not money. */
export function amountText(text: string): string | null {
  const plain = text.replace(/,/g, "").trim();
  return /^-?\d+(\.\d{1,2})?$/.test(plain) ? plain : null;
}

/** Mirrors rpc_supplier_record. `limit` is what is owed (payment) or the credit left (refund). */
export function entryProblem(kind: SupplierEntryKind, amount: string, note: string, date: string, today: string, limit: number): string | null {
  const plain = amountText(amount);
  if (plain === null) return "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง";
  if (!date || date > today) return "วันที่ต้องไม่เกินวันนี้";
  const value = Number(plain);
  if (kind === "adjustment") {
    if (value === 0) return "ยอดปรับต้องไม่เป็น 0";
    return note.trim() ? null : "การปรับยอดต้องมีเหตุผล";
  }
  if (value <= 0) return "จำนวนเงินต้องมากกว่า 0";
  if (kind === "payment" && value > limit) return "จ่ายเกินยอดที่ค้างอยู่";
  if (kind === "refund" && value > limit) return "รับเงินคืนเกินเครดิตที่มีกับร้านนี้";
  return null;
}

/** Text and tone for a due date. */
export function dueStatus(daysOverdue: number | null): { text: string; isLate: boolean } | null {
  if (daysOverdue === null) return null;
  if (daysOverdue > 0) return { text: `เกินกำหนด ${daysOverdue} วัน`, isLate: true };
  return { text: daysOverdue === 0 ? "ครบกำหนดวันนี้" : `อีก ${-daysOverdue} วัน`, isLate: false };
}
