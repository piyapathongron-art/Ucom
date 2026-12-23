"use client";

import { formatBaht } from "@/app/_components/ui";

const CASH_PRESETS = [100, 500, 1000] as const;

export function CartChangeCalculator({
  total,
  receivedAmount,
  onChangeReceived,
}: {
  total: number;
  receivedAmount: string;
  onChangeReceived: (value: string) => void;
}) {
  const receivedNum = Number(receivedAmount) || 0;
  const hasReceived = receivedAmount.trim() !== "" && receivedNum > 0;
  const changeDue = receivedNum - total;

  return (
    <div className="space-y-1.5 rounded-control border border-border-subtle bg-surface p-2.5">
      <div className="flex items-center gap-2">
        <label
          htmlFor="pos-cash-received"
          className="shrink-0 text-xs font-semibold text-ink-muted"
        >
          รับเงินมา
        </label>
        <input
          id="pos-cash-received"
          type="number"
          inputMode="decimal"
          min="0"
          value={receivedAmount}
          placeholder="0"
          onChange={(e) => onChangeReceived(e.target.value)}
          className="ucom-field num min-h-8 flex-1 px-2.5 py-1 text-xs"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={total <= 0}
          onClick={() => onChangeReceived(String(Math.max(0, total)))}
          className="min-h-7 rounded-full border border-border-control bg-sunken px-2.5 text-[11px] font-semibold text-ink-muted hover:text-ink disabled:opacity-40"
        >
          พอดี
        </button>
        {CASH_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onChangeReceived(String(preset))}
            className="num min-h-7 rounded-full border border-border-control bg-sunken px-2.5 text-[11px] font-semibold text-ink-muted hover:text-ink"
          >
            {formatBaht(preset)}
          </button>
        ))}
        {hasReceived && (
          <span
            className={`num ml-auto text-xs font-bold ${
              changeDue >= 0 ? "text-success" : "text-warning"
            }`}
          >
            {changeDue >= 0
              ? `ทอน ${formatBaht(changeDue)}`
              : `ขาด ${formatBaht(Math.abs(changeDue))}`}
          </span>
        )}
      </div>
    </div>
  );
}
