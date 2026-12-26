// Pure helpers for the purchase bill form (ADR 0037). SQL checks all of this again.
export type PurchaseRow = {
  key: number;
  id: string | null; // saved line, when editing
  kind: "device" | "product";
  productId: string | null; // null with kind "product" = goods the shop has never sold
  code: string; // IMEI, or SKU / barcode
  name: string;
  qty: string;
  price: string; // cost per unit on the paper bill
  sell: string;
  isLocked: boolean;
};

/** "1250.50" → 1250.5; null for anything SQL would refuse ("", "-1", "1,250", "1.234"). */
export function money(raw: string): number | null {
  const text = raw.trim();
  return /^\d{1,10}(\.\d{1,2})?$/.test(text) ? Number(text) : null;
}

const quantity = (raw: string) => (/^[1-9]\d{0,5}$/.test(raw.trim()) ? Number(raw) : null);

export const isBlank = (row: PurchaseRow) => !row.id && !row.productId && !row.code.trim() && !row.name.trim() && !row.price.trim();

/** First problem of each row by index; blank new rows are skipped. */
export function rowProblems(rows: PurchaseRow[]): Record<number, string> {
  const out: Record<number, string> = {};
  const firstAt = new Map<string, number>();
  rows.forEach((row, index) => {
    if (isBlank(row)) return;
    const code = row.code.trim();
    const identity = row.productId ?? (code && `${row.kind}:${code}`);
    const first = identity ? firstAt.get(identity) : undefined;
    if (identity && first === undefined) firstAt.set(identity, index);
    if (row.isLocked) return;
    if (first !== undefined) out[index] = `${row.kind === "device" ? "IMEI " : "สินค้า"}ซ้ำกับแถว ${first + 1}`;
    else if (row.kind === "device" && !code) out[index] = "ต้องมี IMEI";
    else if (!row.name.trim()) out[index] = row.kind === "device" ? "ต้องมีรุ่นเครื่อง" : "ต้องมีชื่อสินค้า";
    else if (row.kind === "product" && quantity(row.qty) === null) out[index] = "จำนวนต้องเป็นจำนวนเต็มมากกว่า 0";
    else if (money(row.price) === null) out[index] = "ใส่ราคาซื้อต่อหน่วย";
    else if (!row.productId && money(row.sell) === null) out[index] = "ใส่ราคาขาย";
  });
  return out;
}

/** The amount that must match the paper bill. Counted in satang so 0.1 + 0.2 stays exact. */
export function billTotal(rows: PurchaseRow[], discount: string, shipping: string): number {
  const satang = (value: number | null) => Math.round((value ?? 0) * 100);
  const goods = rows.reduce((sum, row) => sum + satang(money(row.price)) * (row.kind === "device" ? 1 : quantity(row.qty) ?? 0), 0);
  return (goods - satang(money(discount || "0")) + satang(money(shipping || "0"))) / 100;
}

export function linePayload(row: PurchaseRow) {
  if (row.isLocked) return { id: row.id };
  const base = { ...(row.id ? { id: row.id } : {}), kind: row.kind, name: row.name.trim(), unit_price: row.price.trim() };
  if (row.kind === "device") return { ...base, imei: row.code.trim(), sell_price: row.sell.trim() };
  if (row.productId) return { ...base, product_id: row.productId, qty: Number(row.qty) };
  return { ...base, sku: row.code.trim(), qty: Number(row.qty), sell_price: row.sell.trim() };
}

/** Phones carry a 15-digit IMEI; shop barcodes are at most 14 digits. */
export const looksLikeImei = (code: string) => /^\d{15}$/.test(code);
