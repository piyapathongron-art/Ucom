"use client";

import { formatBaht } from "@/app/_components/ui";
import { heldBillTimeLabel, type HeldBill } from "./holdBills";

export function CartHeldBillsBar({
  heldBills,
  onResume,
  onDelete,
}: {
  heldBills: HeldBill[];
  onResume: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  if (heldBills.length === 0) return null;

  return (
    <div
      className="flex flex-wrap items-center gap-1.5 border-b border-border-subtle bg-sunken px-4 py-2"
      aria-label="บิลที่พักไว้"
    >
      {heldBills.map((bill, index) => (
        <div
          key={bill.id}
          className="inline-flex items-center overflow-hidden rounded-full border border-border-control bg-surface text-xs"
        >
          <button
            type="button"
            onClick={() => onResume(bill.id)}
            data-testid={`held-bill-resume-${index}`}
            className="px-2.5 py-1 font-semibold text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-border-focus"
          >
            บิล #{index + 1} · {heldBillTimeLabel(bill.createdAt)} ·{" "}
            <span className="num">{formatBaht(bill.total)}</span>
          </button>
          <button
            type="button"
            aria-label={`ลบบิลที่พักไว้ #${index + 1}`}
            onClick={() => onDelete(bill.id)}
            className="grid h-7 w-7 place-items-center border-l border-border-subtle text-ink-muted hover:bg-danger-bg hover:text-danger"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
