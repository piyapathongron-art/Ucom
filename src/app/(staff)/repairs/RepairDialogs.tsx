"use client";

import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { CloseJobDialog, type CloseJobPayload } from "./CloseJobDialog";
import { EditRepairModal, PartCostModal } from "./RepairEditModals";
import type { PartPaidFrom, RepairEditValues, RepairRow } from "./types";

// Page-level dialogs shared across desktop table and mobile cards (one Modal mount per action).
export function RepairDialogs({
  activeCloseJob,
  activeAbandonJob,
  activePartJob,
  activeEditJob,
  cashActive,
  cashReady,
  onCloseClose,
  onCloseAbandon,
  onClosePart,
  onCloseEdit,
  onCloseJob,
  onAbandon,
  onSetPartCost,
  onUpdateJob,
}: {
  activeCloseJob: RepairRow | null;
  activeAbandonJob: RepairRow | null;
  activePartJob: RepairRow | null;
  activeEditJob: RepairRow | null;
  cashActive: boolean;
  cashReady: boolean;
  onCloseClose: () => void;
  onCloseAbandon: () => void;
  onClosePart: () => void;
  onCloseEdit: () => void;
  onCloseJob: (id: string, payload: CloseJobPayload) => Promise<boolean>;
  onAbandon: (id: string) => Promise<void>;
  onSetPartCost: (id: string, cost: string, paidFrom: PartPaidFrom) => Promise<boolean>;
  onUpdateJob: (id: string, values: RepairEditValues) => Promise<boolean>;
}) {
  return (
    <>
      {activeCloseJob && (
        <CloseJobDialog
          key={activeCloseJob.id}
          row={activeCloseJob}
          onClose={onCloseClose}
          onSubmit={(payload) => onCloseJob(activeCloseJob.id, payload)}
        />
      )}
      {activePartJob && (
        <PartCostModal
          key={activePartJob.id}
          row={activePartJob}
          cashActive={cashActive}
          cashReady={cashReady}
          onClose={onClosePart}
          onSave={onSetPartCost}
        />
      )}
      {activeEditJob && (
        <EditRepairModal
          key={activeEditJob.id}
          row={activeEditJob}
          onClose={onCloseEdit}
          onSave={onUpdateJob}
        />
      )}
      <ConfirmDialog
        open={Boolean(activeAbandonJob)}
        title="ลูกค้าทิ้งเครื่อง?"
        confirmLabel="ยืนยันทิ้งงาน"
        tone="danger"
        confirmTestId={
          activeAbandonJob ? `repair-abandon-confirm-${activeAbandonJob.id}` : undefined
        }
        onClose={onCloseAbandon}
        onConfirm={() => {
          if (!activeAbandonJob) return;
          void onAbandon(activeAbandonJob.id);
          onCloseAbandon();
        }}
      >
        {activeAbandonJob && (
          <>
            <p className="text-sm font-medium text-ink">
              {activeAbandonJob.customer_name} · {activeAbandonJob.device_desc}
            </p>
            <p className="text-sm text-ink-muted">
              ตัดงานทิ้งแล้วจะกดกลับเป็นสถานะอื่นไม่ได้ และแถวจะไม่ถูกลบ
            </p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
