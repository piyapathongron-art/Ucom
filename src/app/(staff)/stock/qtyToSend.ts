import type { ProductSave } from "./types";

// Qty part of the save payload. shownQty is what the form opened with; null = new product.
// An unchanged qty is left out, so saving other fields never undoes a sale made meanwhile.
export function qtyToSend(shownQty: number | null, typedQty: string): Pick<ProductSave, "qty" | "expected_qty"> {
  const qty = Number(typedQty) || 0;
  if (shownQty === null) return { qty };
  return qty === shownQty ? {} : { qty, expected_qty: shownQty };
}
