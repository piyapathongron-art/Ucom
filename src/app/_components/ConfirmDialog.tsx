"use client";

import type { ReactNode } from "react";
import { Modal } from "./Modal";
import { Button } from "./ui/Button";

// Yellow confirm = irreversible action (design "States" board). Reversible per-row actions use inline confirm instead.
export function ConfirmDialog({
  open,
  title,
  confirmLabel,
  cancelLabel = "ยกเลิก",
  isBusy,
  canConfirm = true,
  tone = "warning",
  confirmTestId,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  cancelLabel?: string;
  isBusy?: boolean;
  canConfirm?: boolean;
  tone?: "warning" | "danger";
  confirmTestId?: string;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      preventBackdropClose={Boolean(isBusy)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isBusy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone}
            onClick={onConfirm}
            data-testid={confirmTestId}
            isLoading={isBusy}
            disabled={!canConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
