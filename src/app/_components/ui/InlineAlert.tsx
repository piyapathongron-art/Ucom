import type { ReactNode } from "react";

export type InlineAlertTone = "danger" | "warning" | "success" | "info";

export type InlineAlertProps = {
  tone: InlineAlertTone;
  children: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
  testId?: string;
};

const TONE_CLASSES: Record<InlineAlertTone, string> = {
  danger: "border-danger/45 bg-danger-bg text-danger",
  warning: "border-warning/40 bg-warning-bg text-warning",
  success: "border-success/35 bg-success-bg text-success",
  info: "border-info/35 bg-info-bg text-info",
};

export function InlineAlert({
  tone,
  children,
  onRetry,
  retryLabel = "ลองใหม่",
  onDismiss,
  className = "",
  testId,
}: InlineAlertProps) {
  const role = tone === "danger" || tone === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      data-testid={testId}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-control border px-4 py-3 text-sm font-semibold ${TONE_CLASSES[tone]} ${className}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {(onRetry || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="ucom-secondary min-h-8 px-3.5 py-1 text-xs text-ink"
            >
              {retryLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="ปิดการแจ้งเตือน"
              className="grid h-8 w-8 place-items-center rounded-full text-current hover:bg-surface/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
