import type { ButtonHTMLAttributes, Ref } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "danger"
  | "warning"
  | "ghost"
  | "ghost-danger";

export type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingLabel?: string;
  ref?: Ref<HTMLButtonElement>;
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-accent text-on-accent hover:enabled:brightness-95 disabled:bg-border-strong disabled:text-ink-muted disabled:border-border-subtle",
  secondary:
    "border border-border-control bg-surface text-ink hover:enabled:bg-surface-elevated hover:enabled:border-ink-muted disabled:bg-border-strong disabled:text-ink-muted disabled:border-border-subtle",
  danger:
    "border border-danger/45 bg-danger-bg text-danger hover:enabled:border-danger disabled:bg-border-strong disabled:text-ink-muted disabled:border-border-subtle",
  warning:
    "border border-transparent bg-warning text-on-accent hover:enabled:brightness-95 disabled:bg-border-strong disabled:text-ink-muted disabled:border-border-subtle",
  ghost:
    "border border-transparent bg-transparent text-ink-muted hover:enabled:bg-surface-elevated hover:enabled:text-ink disabled:bg-transparent disabled:text-ink-faint",
  "ghost-danger":
    "border border-transparent bg-transparent text-danger hover:enabled:bg-danger-bg disabled:bg-transparent disabled:text-ink-faint",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3.5 py-1.5 text-xs",
  md: "min-h-10 px-5 py-2.5 text-[13.5px]",
  lg: "min-h-11 px-6 py-3 text-sm",
};

export function Button({
  variant = "secondary",
  size = "md",
  isLoading = false,
  loadingLabel,
  disabled,
  type = "button",
  className = "",
  children,
  ref,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || isLoading);

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus active:enabled:translate-y-px disabled:cursor-not-allowed disabled:opacity-100 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {isLoading && (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
        />
      )}
      {isLoading && loadingLabel ? loadingLabel : children}
    </button>
  );
}
