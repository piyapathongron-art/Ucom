"use client";

export type PaymentMethod = "cash" | "transfer";

export type PaymentSelection = {
  paymentMethod: PaymentMethod;
  receivingAccount: string;
};

export const THAI_CHOY_THAI_ACCOUNT = "ไทยช่วยไทย";

export const DEFAULT_SHOP_TRANSFER_ACCOUNTS = [
  "กสิกรไทย",
  "ไทยพาณิชย์",
  "กรุงไทย",
  "พร้อมเพย์",
] as const;

export type PaymentMethodPickerProps = {
  paymentMethod: PaymentMethod;
  receivingAccount: string;
  onChange: (next: PaymentSelection) => void;
  allowThaiChoyThai?: boolean;
  shopAccounts?: readonly string[];
  disabled?: boolean;
  compact?: boolean;
  testIdPrefix?: string;
  accountPlaceholder?: string;
  accountError?: string | null;
};

export function PaymentMethodPicker({
  paymentMethod,
  receivingAccount,
  onChange,
  allowThaiChoyThai = false,
  shopAccounts = DEFAULT_SHOP_TRANSFER_ACCOUNTS,
  disabled = false,
  compact = false,
  testIdPrefix,
  accountPlaceholder = "บัญชีที่รับเงิน",
  accountError,
}: PaymentMethodPickerProps) {
  const trimmedAccount = receivingAccount.trim();
  const isThaiAid =
    allowThaiChoyThai &&
    paymentMethod === "transfer" &&
    trimmedAccount === THAI_CHOY_THAI_ACCOUNT;

  const activeMode: "cash" | "transfer" | "thai-aid" =
    paymentMethod === "cash" ? "cash" : isThaiAid ? "thai-aid" : "transfer";

  const idCash = testIdPrefix ? `${testIdPrefix}-cash` : "pay-cash";
  const idTransfer = testIdPrefix ? `${testIdPrefix}-transfer` : "pay-transfer";
  const idThaiAid = testIdPrefix ? `${testIdPrefix}-thai-aid` : "pay-thai-aid";
  const idAccount = testIdPrefix ? `${testIdPrefix}-receiving-account` : "receiving-account";

  const buttonBase = `rounded-full border font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:bg-border-strong disabled:text-ink-muted disabled:border-border-subtle disabled:cursor-not-allowed ${
    compact ? "min-h-9 px-2.5 py-1.5 text-xs" : "min-h-10 px-3 py-2 text-sm"
  }`;
  const activeStyle = "border-accent bg-accent text-on-accent";
  const inactiveStyle =
    "border-border-control bg-surface text-ink-muted hover:enabled:bg-surface-elevated hover:enabled:text-ink";

  function selectCash() {
    onChange({ paymentMethod: "cash", receivingAccount: "" });
  }

  function selectTransfer() {
    onChange({ paymentMethod: "transfer", receivingAccount: "" });
  }

  function selectThaiAid() {
    onChange({ paymentMethod: "transfer", receivingAccount: THAI_CHOY_THAI_ACCOUNT });
  }

  function selectChip(account: string) {
    onChange({ paymentMethod: "transfer", receivingAccount: account.trim() });
  }

  const visibleChips = shopAccounts
    .map((account) => account.trim())
    .filter((account) => account.length > 0 && account !== THAI_CHOY_THAI_ACCOUNT);

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      <div
        role="group"
        aria-label="ช่องทางชำระเงิน"
        className={`grid gap-2 ${allowThaiChoyThai ? "grid-cols-3" : "grid-cols-2"}`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-pressed={activeMode === "cash"}
          data-testid={idCash}
          onClick={selectCash}
          className={`${buttonBase} ${activeMode === "cash" ? activeStyle : inactiveStyle}`}
        >
          เงินสด
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={activeMode === "transfer"}
          data-testid={idTransfer}
          onClick={selectTransfer}
          className={`${buttonBase} ${activeMode === "transfer" ? activeStyle : inactiveStyle}`}
        >
          โอน
        </button>
        {allowThaiChoyThai && (
          <button
            type="button"
            disabled={disabled}
            aria-pressed={activeMode === "thai-aid"}
            data-testid={idThaiAid}
            onClick={selectThaiAid}
            className={`${buttonBase} ${activeMode === "thai-aid" ? activeStyle : inactiveStyle}`}
          >
            {THAI_CHOY_THAI_ACCOUNT}
          </button>
        )}
      </div>

      {paymentMethod === "transfer" && (
        <div className="space-y-2">
          {!isThaiAid && visibleChips.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="บัญชีร้านที่ใช้ประจำ">
              {visibleChips.map((account) => {
                const selected = trimmedAccount === account;
                return (
                  <button
                    key={account}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => selectChip(account)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:cursor-not-allowed disabled:bg-border-strong disabled:text-ink-muted ${
                      selected
                        ? "border-accent bg-accent/15 text-accent"
                        : "border-border-control bg-sunken text-ink-muted hover:enabled:border-ink-muted hover:enabled:text-ink"
                    }`}
                  >
                    {account}
                  </button>
                );
              })}
            </div>
          )}

          <input
            type="text"
            value={receivingAccount}
            disabled={disabled}
            data-testid={idAccount}
            aria-label={accountPlaceholder}
            aria-invalid={Boolean(accountError) || undefined}
            placeholder={accountPlaceholder}
            onChange={(event) =>
              onChange({
                paymentMethod: "transfer",
                receivingAccount: event.target.value,
              })
            }
            onBlur={() => {
              if (receivingAccount !== trimmedAccount) {
                onChange({
                  paymentMethod: "transfer",
                  receivingAccount: trimmedAccount,
                });
              }
            }}
            className={`ucom-field w-full placeholder:text-ink-faint ${
              compact ? "min-h-9 px-3 py-1.5 text-xs" : "min-h-10 px-3.5 py-2 text-sm"
            } ${accountError ? "!border-danger focus-visible:!border-danger" : ""}`}
          />

          {accountError && (
            <p role="alert" className="text-xs font-medium text-danger">
              {accountError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
