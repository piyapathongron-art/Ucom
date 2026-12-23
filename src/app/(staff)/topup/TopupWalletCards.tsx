"use client";

import { SkeletonKpiStrip } from "@/app/_components/Skeleton";
import { Badge, Button, Input, formatBaht } from "@/app/_components/ui";
import type { Tables } from "@/lib/types/database";

type Wallet = Tables<"v_pos_topup_wallet_balance">;

export function TopupWalletCards({
  wallets,
  isLoading,
  isOwner,
  selectedCarrier,
  openingAmounts,
  openingCarrier,
  onSelectCarrier,
  onChangeOpeningAmount,
  onOpenWallet,
}: {
  wallets: Wallet[];
  isLoading: boolean;
  isOwner: boolean;
  selectedCarrier: string;
  openingAmounts: Record<string, string>;
  openingCarrier: string | null;
  onSelectCarrier: (carrierId: string) => void;
  onChangeOpeningAmount: (carrierId: string, value: string) => void;
  onOpenWallet: (carrierId: string) => void;
}) {
  if (isLoading && wallets.length === 0) {
    return <SkeletonKpiStrip count={3} />;
  }

  if (!isLoading && wallets.length === 0) {
    return <p className="text-sm text-ink-muted">ยังไม่มีข้อมูลวอลเล็ต</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {wallets.map((wallet) => {
        const carrierId = wallet.carrier_id ?? "";
        const isSelected = Boolean(carrierId && selectedCarrier === carrierId);

        return (
          <div
            key={carrierId}
            data-testid={`wallet-balance-${carrierId}`}
            className={`ucom-surface flex flex-col rounded-card border transition-colors ${
              isSelected
                ? "border-accent bg-surface-elevated ring-1 ring-accent/40"
                : "border-border-subtle hover:border-border-control"
            }`}
          >
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => carrierId && onSelectCarrier(carrierId)}
              className="flex-1 rounded-card p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{wallet.name}</p>
                {isSelected ? (
                  <Badge tone="accent">เลือกอยู่</Badge>
                ) : !wallet.is_initialized ? (
                  <Badge tone="warning">ยังไม่ตั้งยอด</Badge>
                ) : null}
              </div>
              <p className="num mt-2 text-2xl font-bold text-ink">
                {wallet.is_initialized ? formatBaht(wallet.balance ?? 0) : "ยังไม่ตั้งยอด"}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {wallet.is_initialized
                  ? "คงเหลือพร้อมขาย · แตะเพื่อเลือกค่ายนี้"
                  : "ให้เจ้าของร้านบันทึกยอดจริงก่อนขาย"}
              </p>
              {isOwner && wallet.is_initialized && (
                <p className="num mt-2 text-xs font-semibold text-success">
                  ค่าคอมวันนี้ {formatBaht(wallet.commission_today ?? 0)}
                </p>
              )}
            </button>

            {isOwner && !wallet.is_initialized && carrierId && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  onOpenWallet(carrierId);
                }}
                className="flex items-center gap-2 border-t border-border-subtle px-4 py-3"
              >
                <Input
                  aria-label={`ยอดตั้งต้น ${wallet.name}`}
                  type="number"
                  numeric
                  min="0"
                  step="0.01"
                  placeholder="ยอดจริง ฿"
                  value={openingAmounts[carrierId] ?? ""}
                  onChange={(event) => onChangeOpeningAmount(carrierId, event.target.value)}
                  disabled={openingCarrier !== null}
                  className="!min-h-9 min-w-0 flex-1 !py-1.5 text-xs"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={openingCarrier !== null}
                >
                  ตั้งยอด
                </Button>
              </form>
            )}
          </div>
        );
      })}
    </div>
  );
}
