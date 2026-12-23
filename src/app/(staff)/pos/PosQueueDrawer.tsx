"use client";

import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import type { CashMeta } from "@/lib/cash/types";
import { OpeningCoveredQueue } from "./OpeningCoveredQueue";
import { QueueBanner } from "./QueueBanner";
import type { QueuedSale } from "./queue";

export function PosQueueDrawer({
  queueOpen,
  queue,
  cashMeta,
  isOwner,
  isSyncing,
  pendingRemoveUuid,
  onBusyChange,
  onCovered,
  onSync,
  onRequestRemove,
  onCloseRemove,
  onConfirmRemove,
}: {
  queueOpen: boolean;
  queue: QueuedSale[];
  cashMeta: CashMeta | null;
  isOwner: boolean;
  isSyncing: boolean;
  pendingRemoveUuid: string | null;
  onBusyChange: (isBusy: boolean) => void;
  onCovered: (id: string) => void;
  onSync: () => void;
  onRequestRemove: (clientUuid: string) => void;
  onCloseRemove: () => void;
  onConfirmRemove: () => void;
}) {
  return (
    <>
      {queueOpen && (
        <>
          <OpeningCoveredQueue
            queue={queue}
            status={cashMeta}
            isOwner={isOwner}
            onBusyChange={onBusyChange}
            onCovered={onCovered}
          />
          <QueueBanner
            queue={queue}
            isSyncing={isSyncing}
            onSync={onSync}
            onRemove={cashMeta && !cashMeta.epoch ? onRequestRemove : undefined}
          />
          {queue.length === 0 && (
            <div className="border-b border-border-subtle bg-surface px-5 py-2.5 text-xs text-ink-muted">
              ไม่มีบิลค้างในคิว
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={pendingRemoveUuid !== null}
        title="ลบบิลค้างนี้ทิ้ง?"
        confirmLabel="ลบบิลทิ้ง"
        confirmTestId="queue-remove-confirm"
        tone="danger"
        onClose={onCloseRemove}
        onConfirm={onConfirmRemove}
      >
        <p className="text-sm text-ink">ต้องการลบบิลค้างที่มีปัญหานี้ออกจากคิวใช่หรือไม่?</p>
        <p className="text-sm text-ink-muted">บิลที่ลบจะไม่ถูกส่งเข้าระบบและกู้คืนไม่ได้</p>
      </ConfirmDialog>
    </>
  );
}
