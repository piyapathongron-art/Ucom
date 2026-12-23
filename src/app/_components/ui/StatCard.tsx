import type { ReactNode } from "react";

export type StatCardProps = {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  highlight?: boolean;
  badge?: ReactNode;
  testId?: string;
  className?: string;
  valueClassName?: string;
};

export function StatCard({
  label,
  value,
  subtext,
  highlight = false,
  badge,
  testId,
  className = "",
  valueClassName,
}: StatCardProps) {
  const valueTone = valueClassName || (highlight ? "text-accent" : "text-ink");

  return (
    <div
      data-testid={testId}
      className={`ucom-surface border p-5 ${
        highlight ? "border-accent/45" : "border-border-subtle"
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-ink-muted">{label}</p>
        {badge}
      </div>
      <p className={`num mt-2 text-2xl font-bold tracking-tight ${valueTone}`}>
        {value}
      </p>
      {subtext && <p className="mt-1 text-xs text-ink-faint">{subtext}</p>}
    </div>
  );
}
