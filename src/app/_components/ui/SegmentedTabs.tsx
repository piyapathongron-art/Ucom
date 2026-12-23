"use client";

import { useRef, type KeyboardEvent } from "react";

export type SegmentedTabItem<T extends string> = {
  value: T;
  label: string;
  badge?: number;
  testId?: string;
  disabled?: boolean;
};

export type SegmentedTabsProps<T extends string> = {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "surface" | "accent";
  ariaLabel?: string;
  size?: "sm" | "md";
  className?: string;
};

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  variant = "surface",
  ariaLabel,
  size = "md",
  className = "",
}: SegmentedTabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabledIndexes = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx !== -1);
    if (enabledIndexes.length === 0) return;

    const currentPos = enabledIndexes.indexOf(index);
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = enabledIndexes[(currentPos + 1) % enabledIndexes.length];
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        enabledIndexes[(currentPos - 1 + enabledIndexes.length) % enabledIndexes.length];
    } else if (event.key === "Home") {
      nextIndex = enabledIndexes[0];
    } else if (event.key === "End") {
      nextIndex = enabledIndexes[enabledIndexes.length - 1];
    }

    if (nextIndex !== null) {
      event.preventDefault();
      onChange(items[nextIndex].value);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  const sizeClass = size === "sm" ? "min-h-8 px-3 py-1 text-xs" : "min-h-9 px-4 py-1.5 text-sm";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 rounded-full border border-border-subtle bg-sunken p-1 ${className}`}
    >
      {items.map((item, index) => {
        const active = item.value === value;
        const activeClass =
          variant === "accent"
            ? "bg-accent text-on-accent"
            : "bg-surface-elevated text-ink shadow-sm";
        const badgeClass =
          active && variant === "accent"
            ? "bg-on-accent/15 text-on-accent"
            : active
              ? "bg-surface text-ink"
              : "bg-surface text-ink-muted";

        return (
          <button
            key={item.value}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={item.disabled}
            data-testid={item.testId}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:cursor-not-allowed disabled:text-ink-faint ${sizeClass} ${
              active ? activeClass : "text-ink-muted hover:text-ink"
            }`}
          >
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className={`num rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${badgeClass}`}>
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
