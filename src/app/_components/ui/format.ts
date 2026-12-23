export const MINUS_SIGN = "\u2212";

export type FormatBahtOptions = {
  decimals?: boolean;
  signed?: boolean;
};

const integerFormatter = new Intl.NumberFormat("th-TH", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const decimalFormatter = new Intl.NumberFormat("th-TH", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBaht(amount: number | string, options: FormatBahtOptions = {}): string {
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) {
    return options.decimals ? "฿0.00" : "฿0";
  }

  const useDecimals =
    options.decimals !== undefined
      ? options.decimals
      : Math.round(Math.abs(numeric) * 100) % 100 !== 0;

  const scale = useDecimals ? 100 : 1;
  const rounded = Math.round(numeric * scale) / scale;
  const absValue = Math.abs(rounded);
  const formatted = (useDecimals ? decimalFormatter : integerFormatter).format(absValue);

  if (rounded < 0) return `${MINUS_SIGN}฿${formatted}`;
  if (rounded > 0 && options.signed) return `+฿${formatted}`;
  return `฿${formatted}`;
}

export const ITEM_KIND_LABEL = {
  product: "สินค้า",
  device: "เครื่อง",
  topup: "เติมเงิน",
  service: "งานซ่อม",
  consignment: "ฝากขาย",
} as const;

export type ItemKind = keyof typeof ITEM_KIND_LABEL;

export function itemKindLabel(kind: string): string {
  return (ITEM_KIND_LABEL as Record<string, string>)[kind] ?? kind;
}
