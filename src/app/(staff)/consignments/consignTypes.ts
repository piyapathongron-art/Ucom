import type { Tables } from "@/lib/types/database";
import type { CashPaymentFund } from "@/lib/cash/types";
import type { BadgeTone } from "@/app/_components/ui";
import { formatBaht } from "@/app/_components/ui";

export type CaseRow = Tables<"v_pos_consignments">;
export type Direction = "out" | "in";
export type Action = "return" | "report" | "settle" | "sell" | "pay";
export type PayMethod = "cash" | "transfer";

export const statusLabel: Record<string, string> = {
  placed: "ฝากอยู่",
  reported_sold: "แจ้งขายแล้ว · รอรับเงิน",
  sold_unpaid: "ขายแล้ว · รอจ่ายเจ้าของ",
  settled: "รับเงินแล้ว",
  paid: "จ่ายเจ้าของแล้ว",
  returned: "คืนเครื่องแล้ว",
};

export const statusTone: Record<string, BadgeTone> = {
  placed: "info",
  reported_sold: "warning",
  sold_unpaid: "warning",
  settled: "success",
  paid: "success",
  returned: "neutral",
};

export const actionLabel: Record<Action, string> = {
  return: "ยืนยันคืนเครื่อง",
  report: "ยืนยันคู่ค้าแจ้งขาย",
  settle: "ยืนยันรับเงินเต็มยอด",
  sell: "ยืนยันขายและรับเงินลูกค้า",
  pay: "ยืนยันจ่ายเจ้าของเครื่อง",
};

export const money = (value: string) =>
  /^\d+(\.\d{1,2})?$/.test(value.trim()) ? Number(value.trim()) : NaN;

export const fmt = (value: number | null | undefined) =>
  formatBaht(Number(value ?? 0));

export type OpenValues = {
  imei: string;
  modelName: string;
  counterparty: string;
  listedPrice: number;
};

export type ActionValues = {
  salePrice: number;
  partnerShare: number;
  amountText: string;
  shareText: string;
  fund: CashPaymentFund;
  operationId: string;
  paymentMethod: PayMethod;
  receivingAccount: string;
};
