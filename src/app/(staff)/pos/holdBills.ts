import { lineTotal, type CartLine } from "./types";

export const MAX_HELD_BILLS = 3;
const HELD_BILLS_KEY = "ucom-pos-held-bills-v1";

export type HeldBill = {
  id: string;
  createdAt: string;
  lines: CartLine[];
  itemCount: number;
  total: number;
};

function countItems(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + (line.kind === "product" ? line.qty : 1), 0);
}

function sumLines(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0);
}

function isHeldBill(value: unknown): value is HeldBill {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.createdAt === "string" &&
    Array.isArray(candidate.lines) &&
    candidate.lines.length > 0 &&
    typeof candidate.itemCount === "number" &&
    typeof candidate.total === "number"
  );
}

export function readHeldBills(): HeldBill[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HELD_BILLS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isHeldBill).slice(0, MAX_HELD_BILLS);
  } catch {
    return [];
  }
}

function writeHeldBills(bills: HeldBill[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HELD_BILLS_KEY, JSON.stringify(bills.slice(0, MAX_HELD_BILLS)));
  } catch {
    // Ignore storage quota errors so cashier flow never crashes.
  }
}

export function holdCurrentBill(lines: CartLine[], existing: HeldBill[]): HeldBill[] | null {
  if (lines.length === 0 || existing.length >= MAX_HELD_BILLS) return null;
  const entry: HeldBill = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    lines,
    itemCount: countItems(lines),
    total: sumLines(lines),
  };
  const next = [...existing, entry];
  writeHeldBills(next);
  return next;
}

export function removeHeldBill(id: string, existing: HeldBill[]): HeldBill[] {
  const next = existing.filter((bill) => bill.id !== id);
  writeHeldBills(next);
  return next;
}

export function resumeHeldBill(
  id: string,
  currentLines: CartLine[],
  existing: HeldBill[],
): { resumedLines: CartLine[]; nextHeld: HeldBill[] } | null {
  const target = existing.find((bill) => bill.id === id);
  if (!target) return null;

  let nextHeld: HeldBill[];
  if (currentLines.length > 0) {
    const swapped: HeldBill = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      lines: currentLines,
      itemCount: countItems(currentLines),
      total: sumLines(currentLines),
    };
    nextHeld = existing.map((bill) => (bill.id === id ? swapped : bill));
  } else {
    nextHeld = existing.filter((bill) => bill.id !== id);
  }

  writeHeldBills(nextHeld);
  return { resumedLines: target.lines, nextHeld };
}
