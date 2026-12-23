"use client";

import { Button } from "@/app/_components/ui";
import type { QueuedSale } from "./queue";

export function QueueBanner({
  queue,
  isSyncing,
  onSync,
  onRemove,
}: {
  queue: QueuedSale[];
  isSyncing: boolean;
  onSync: () => void;
  onRemove?: (clientUuid: string) => void;
}) {
  if (queue.length === 0) return null;

  const rejected = queue.filter((s) => s.lastError);

  return (
    <div
      data-testid="queue-banner"
      className={
        rejected.length > 0
          ? "border-b border-danger/35 bg-danger-bg px-4 py-2.5 text-sm font-semibold text-danger"
          : "border-b border-warning/35 bg-warning-bg px-4 py-2.5 text-sm font-semibold text-warning"
      }
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3">
        <span className="num font-semibold" data-testid="queue-count">
          บิลค้าง {queue.length} ใบ
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={onSync}
          isLoading={isSyncing}
          loadingLabel="กำลังส่ง"
          data-testid="queue-sync"
          className="!min-h-8"
        >
          ส่งบิลค้าง
        </Button>
      </div>

      {rejected.length > 0 && (
        <ul
          data-testid="queue-rejected"
          className="mx-auto mt-2 max-w-[1440px] list-disc space-y-1.5 pl-5 text-xs"
        >
          {rejected.map((s) => (
            <li key={s.clientUuid} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-danger">{s.lastError}</span>
              {onRemove && (
                <button
                  type="button"
                  data-testid={`queue-remove-${s.clientUuid}`}
                  onClick={() => onRemove(s.clientUuid)}
                  className="inline-flex min-h-8 items-center rounded-full bg-danger px-3 py-1 text-xs font-bold text-on-accent transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
                >
                  ลบบิลนี้ทิ้ง
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
