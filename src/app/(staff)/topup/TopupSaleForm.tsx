"use client";

import {
  Button,
  FormField,
  InlineAlert,
  Input,
  PaymentMethodPicker,
  Select,
  formatBaht,
} from "@/app/_components/ui";
import type { Tables } from "@/lib/types/database";

type Wallet = Tables<"v_pos_topup_wallet_balance">;

const QUICK_AMOUNTS = [20, 50, 100, 200, 300, 500] as const;

export function TopupSaleForm({
  wallets,
  currentWallet,
  selectedCarrier,
  onSelectCarrier,
  amount,
  onAmountChange,
  isOwner,
  carrierRates,
  paymentMethod,
  receivingAccount,
  onPaymentChange,
  formError,
  isLoading,
  isSubmitting,
  onSubmit,
}: {
  wallets: Wallet[];
  currentWallet: Wallet | undefined;
  selectedCarrier: string;
  onSelectCarrier: (carrierId: string) => void;
  amount: string;
  onAmountChange: (value: string) => void;
  isOwner: boolean;
  carrierRates: Record<string, number>;
  paymentMethod: "cash" | "transfer";
  receivingAccount: string;
  onPaymentChange: (next: { paymentMethod: "cash" | "transfer"; receivingAccount: string }) => void;
  formError: string | null;
  isLoading: boolean;
  isSubmitting: boolean;
  onSubmit: () => void;
}) {
  const amountNum = Number(amount);
  const previewCost =
    Math.round(amountNum * (1 - (carrierRates[selectedCarrier] ?? 0)) * 100) / 100;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="ucom-surface space-y-4 rounded-card border border-border-subtle p-5"
    >
      <FormField
        label="ค่าย"
        hint={
          currentWallet
            ? currentWallet.is_initialized
              ? `วอลเล็ตค่ายนี้คงเหลือ ${formatBaht(currentWallet.balance ?? 0)}`
              : "วอลเล็ตค่ายนี้ยังไม่ตั้งยอด"
            : undefined
        }
      >
        <Select
          value={selectedCarrier}
          onChange={(event) => onSelectCarrier(event.target.value)}
          disabled={isLoading || isSubmitting}
        >
          {wallets.map((wallet) => (
            <option key={wallet.carrier_id} value={wallet.carrier_id ?? ""}>
              {wallet.name}
            </option>
          ))}
        </Select>
      </FormField>

      <FormField label="จำนวนเงินที่ลูกค้าจ่าย" required>
        <Input
          type="number"
          numeric
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(event) => onAmountChange(event.target.value)}
          disabled={isLoading || isSubmitting}
          placeholder="0.00"
        />
      </FormField>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ยอดเติมเงินด่วน">
        {QUICK_AMOUNTS.map((preset) => {
          const active = Number(amount) === preset;
          return (
            <button
              key={preset}
              type="button"
              disabled={isLoading || isSubmitting}
              onClick={() => onAmountChange(String(preset))}
              className={`num min-h-9 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus ${
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-border-control bg-sunken text-ink hover:border-ink-muted"
              }`}
            >
              {formatBaht(preset)}
            </button>
          );
        })}
      </div>

      {isOwner && amount && selectedCarrier in carrierRates && Number.isFinite(previewCost) && (
        <div className="space-y-1 border-t border-border-subtle pt-3 text-xs text-ink-muted">
          <p className="num">หักจากวอลเล็ตโดยประมาณ {formatBaht(previewCost)}</p>
          <p className="num font-semibold text-success">
            ค่าคอมของร้านโดยประมาณ {formatBaht(amountNum - previewCost)}
          </p>
        </div>
      )}

      <PaymentMethodPicker
        paymentMethod={paymentMethod}
        receivingAccount={receivingAccount}
        disabled={isLoading || isSubmitting}
        onChange={onPaymentChange}
      />

      {formError && <InlineAlert tone="danger">{formError}</InlineAlert>}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        isLoading={isSubmitting}
        loadingLabel="กำลังบันทึก..."
        disabled={isLoading || !currentWallet?.is_initialized}
        className="w-full"
      >
        {`ยืนยันขายเติมเงิน${amountNum > 0 ? ` · ${formatBaht(amountNum)}` : ""}`}
      </Button>
    </form>
  );
}
