"use client";

import { useEffect, useRef, type ReactNode } from "react";

const SIZE = {
  sm: "w-[min(480px,calc(100vw-2rem))]",
  md: "w-[min(640px,calc(100vw-2rem))]",
  lg: "w-[min(880px,calc(100vw-2rem))]",
} as const;

export function Modal({
  open,
  onClose,
  title,
  footer,
  size = "sm",
  preventBackdropClose = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  footer: ReactNode;
  size?: "sm" | "md" | "lg";
  preventBackdropClose?: boolean;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (!preventBackdropClose && event.target === dialogRef.current) {
          onClose();
        }
      }}
      className={`m-auto ${SIZE[size]} rounded-card border border-border-subtle bg-surface p-0 text-ink shadow-2xl backdrop:bg-background/80 backdrop:backdrop-blur-sm`}
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="ucom-secondary grid h-10 w-10 shrink-0 place-items-center text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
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
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-3">{children}</div>

        <div className="flex items-center justify-end gap-3 px-6 pt-3 pb-5">{footer}</div>
      </div>
    </dialog>
  );
}
