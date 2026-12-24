"use client";

import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { CloseJobDialog, type CloseJobPayload } from "./CloseJobDialog";
import { EditRepairDialog } from "./EditRepairDialog";
import type { RepairRow } from "./types";

// Shared by the desktop row and the mobile card. The abandon dialog and edit dialog deliberately
// show no part cost: staff cannot read it (ADR 0010, ADR 0026).
export function RepairDialogs({
  row,
  showClose,
  showAbandon,
  showEdit,
  onCloseClose,
  onCloseAbandon,
  onCloseEdit,
  onCloseJob,
  onAbandon,
  onEdited,
}: {
  row: RepairRow;
  showClose: boolean;
  showAbandon: boolean;
  showEdit: boolean;
  onCloseClose: () => void;
  onCloseAbandon: () => void;
  onCloseEdit: () => void;
  onCloseJob: (id: string, payload: CloseJobPayload) => Promise<boolean>;
  onAbandon: () => void;
  onEdited: () => void;
}) {
  return (
    <>
      {showEdit && <EditRepairDialog row={row} onClose={onCloseEdit} onSaved={onEdited} />}
      {showClose && <CloseJobDialog row={row} onClose={onCloseClose} onSubmit={(payload) => onCloseJob(row.id, payload)} />}
      <ConfirmDialog
        open={showAbandon}
        title="ลูกค้าทิ้งเครื่อง?"
        confirmLabel="ยืนยันทิ้งงาน"
        confirmTestId={`repair-abandon-confirm-${row.id}`}
        onClose={onCloseAbandon}
        onConfirm={() => { onAbandon(); onCloseAbandon(); }}
      >
        <p className="font-semibold">{row.customer_name} · {row.device_desc}</p>
        <p className="text-sm text-muted-foreground">ตัดงานทิ้งแล้วจะกดกลับเป็นสถานะอื่นไม่ได้ และแถวจะไม่ถูกลบ</p>
      </ConfirmDialog>
    </>
  );
}
