"use client";

import { Toaster } from "sonner";

// Success/warning auto-dismiss 4s; errors stay until dismissed (callers pass duration: Infinity + a "ลองใหม่" action).
export function AppToaster() {
  return (
    <Toaster
      position="bottom-center"
      duration={4000}
      closeButton
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-[min(420px,92vw)] items-center gap-3 rounded-2xl border border-border-control bg-surface px-4 py-3 text-sm font-semibold text-ink shadow-[var(--shadow-card)]",
          success: "!bg-success-bg !border-success/35 !text-success",
          warning: "!bg-warning-bg !border-warning/40 !text-warning",
          error: "!bg-danger-bg !border-danger/45 !text-danger",
          actionButton:
            "rounded-full bg-accent px-3 py-1 text-xs font-bold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus",
          closeButton:
            "text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus",
        },
      }}
    />
  );
}
