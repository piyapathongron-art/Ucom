import type { ReactNode } from "react";

// Placeholder rows reuse the real table grid: pass the real header via `head` and column count via `cols`.
export function SkeletonRows({
  cols,
  rows = 5,
  head,
}: {
  cols: number;
  rows?: number;
  head?: ReactNode;
}) {
  return (
    <div className="ucom-table-wrap" aria-busy="true" aria-label="กำลังโหลด">
      <table className="ucom-table">
        {head}
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c}>
                  <div
                    className="h-4 animate-pulse rounded-full bg-border-strong motion-reduce:animate-none"
                    style={{ width: `${55 + ((r + c) % 3) * 15}%` }}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SkeletonCardGrid({
  count = 6,
  columnsClass = "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
}: {
  count?: number;
  columnsClass?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลด"
      className={`grid gap-4 ${columnsClass}`}
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="ucom-surface space-y-3 border border-border-subtle p-5"
        >
          <div className="h-4 w-2/3 animate-pulse rounded-full bg-border-strong motion-reduce:animate-none" />
          <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-border-subtle motion-reduce:animate-none" />
          <div className="flex items-center justify-between pt-2">
            <div className="h-5 w-20 animate-pulse rounded-full bg-border-strong motion-reduce:animate-none" />
            <div className="h-8 w-20 animate-pulse rounded-full bg-border-subtle motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonKpiStrip({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลด"
      className="grid grid-cols-2 gap-4 lg:grid-cols-4"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="ucom-surface space-y-3 border border-border-subtle p-5"
        >
          <div className="h-3.5 w-24 animate-pulse rounded-full bg-border-subtle motion-reduce:animate-none" />
          <div className="h-7 w-32 animate-pulse rounded-full bg-border-strong motion-reduce:animate-none" />
          <div className="h-3 w-20 animate-pulse rounded-full bg-border-subtle motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonPanel({
  lines = 4,
  className = "",
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลด"
      className={`ucom-surface space-y-3 border border-border-subtle p-6 ${className}`}
    >
      <div className="h-5 w-40 animate-pulse rounded-full bg-border-strong motion-reduce:animate-none" />
      <div className="space-y-2.5 pt-1">
        {Array.from({ length: lines }, (_, idx) => (
          <div
            key={idx}
            className="h-3.5 animate-pulse rounded-full bg-border-subtle motion-reduce:animate-none"
            style={{ width: `${90 - (idx % 3) * 18}%` }}
          />
        ))}
      </div>
    </div>
  );
}
