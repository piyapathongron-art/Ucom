import type { CartDraft, CartLine } from "./types";
import { lineTotal } from "./types";

const HELD_BILLS_KEY = "ucom-pos-held-bills-v1";
export const MAX_HELD_BILLS = 3;

export type HeldBill = {
  id: string;
  createdAt: string;
  lines: CartLine[];
  draft: CartDraft;
  total: number;
};

export function readHeldBills(): HeldBill[] {
  try {
    const raw = localStorage.getItem(HELD_BILLS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HeldBill =>
        Boolean(item) &&
        typeof item === "object" &&
        "id" in item &&
        typeof item.id === "string" &&
        "lines" in item &&
        Array.isArray(item.lines) &&
        "draft" in item &&
        Boolean(item.draft),
    );
  } catch {
    return [];
  }
}

function writeHeldBills(bills: HeldBill[]): HeldBill[] {
  try {
    localStorage.setItem(HELD_BILLS_KEY, JSON.stringify(bills));
  } catch {
    // Storage quota or private browsing; keep in-memory state consistent.
  }
  return bills;
}

export function addHeldBill(lines: CartLine[], draft: CartDraft): HeldBill[] {
  const existing = readHeldBills();
  if (existing.length >= MAX_HELD_BILLS || lines.length === 0) return existing;
  const itemsTotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const billDiscount = Number(draft.billDiscount) || 0;
  const nextBill: HeldBill = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    lines,
    draft: { ...draft, receivedAmount: "" },
    total: itemsTotal - billDiscount,
  };
  return writeHeldBills([...existing, nextBill]);
}

export function removeHeldBill(id: string): HeldBill[] {
  const next = readHeldBills().filter((bill) => bill.id !== id);
  return writeHeldBills(next);
}

export function heldBillTimeLabel(iso: string): string {
  try {
    return new Intl.DateTimeFormat("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Bangkok",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}
