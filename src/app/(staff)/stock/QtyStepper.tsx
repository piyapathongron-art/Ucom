"use client";

export function QtyStepper({
  value,
  onChange,
  testId,
}: {
  value: string;
  onChange: (next: string) => void;
  testId?: string;
}) {
  const n = Number(value) || 0;
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(String(Math.max(0, n - 1)))}
        aria-label="ลดจำนวน"
        className="ucom-secondary grid h-9 w-9 shrink-0 place-items-center !rounded-full p-0 text-base leading-none"
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        aria-label="จำนวนคงเหลือ"
        className="ucom-field num min-h-9 w-20 px-2 py-1.5 text-center text-sm"
      />
      <button
        type="button"
        onClick={() => onChange(String(n + 1))}
        aria-label="เพิ่มจำนวน"
        className="ucom-secondary grid h-9 w-9 shrink-0 place-items-center !rounded-full p-0 text-base leading-none"
      >
        +
      </button>
    </div>
  );
}
