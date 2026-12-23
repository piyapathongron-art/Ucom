import { useState } from "react";
import type { Category, DeviceSave, ProductSave, StockKind, StockRow } from "./types";

type Args = {
  kind: StockKind;
  row: StockRow | null; // null = create
  categories: Category[];
  canEditCarrier: boolean;
  canEditCost: boolean;
  cost: number | null | undefined;
  onSaveProduct: (input: ProductSave, options?: { silent?: boolean }) => Promise<boolean>;
  onSaveDevice: (input: DeviceSave, options?: { silent?: boolean }) => Promise<boolean>;
  onSaveCost: (kind: string, id: string, cost: number, options?: { silent?: boolean }) => Promise<boolean>;
};

// Form state for the stock drawer, for both create (row = null) and edit.
export function useStockRowEdit({
  kind,
  row,
  categories,
  canEditCarrier,
  canEditCost,
  cost,
  onSaveProduct,
  onSaveDevice,
  onSaveCost,
}: Args) {
  const initialCategory = categories.find((c) => c.name === row?.category_name)?.id ?? "";
  const initialCost = String(cost ?? (row ? "" : 0));
  const isConsignedIn = row?.acquisition === "consigned_in";
  const costEditable = canEditCost && !isConsignedIn;

  const [name, setName] = useState(row?.name ?? "");
  const [code, setCode] = useState(row?.code ?? "");
  const [categoryId, setCategoryId] = useState(initialCategory);
  const [carrierId, setCarrierId] = useState(row?.carrier_id ?? "");
  const [price, setPrice] = useState(String(row?.price ?? 0));
  const [qty, setQty] = useState(String(row?.qty ?? 0));
  const [status, setStatus] = useState(row?.status ?? (kind === "product" ? "active" : "in_stock"));
  const [costDraft, setCostDraft] = useState(initialCost);
  const [saving, setSaving] = useState(false);

  const baseDirty =
    !row ||
    name !== (row.name ?? "") ||
    code !== (row.code ?? "") ||
    price !== String(row.price ?? 0) ||
    qty !== String(row.qty ?? 0) ||
    status !== (row.status ?? "") ||
    (kind === "product" &&
      (categoryId !== initialCategory || (canEditCarrier && carrierId !== (row.carrier_id ?? ""))));

  const costDirty = Boolean(row?.id && costEditable && costDraft !== initialCost);
  const dirty = baseDirty || costDirty;
  const canSubmit = name.trim() !== "" && (kind === "product" || code.trim() !== "");

  async function save() {
    if (saving || !canSubmit || !dirty) return false;
    setSaving(true);
    try {
      const id = row?.id ?? undefined;
      let ok = true;

      if (!row || baseDirty) {
        if (kind === "product") {
          ok = await onSaveProduct(
            {
              id,
              name,
              sku: code,
              category_id: categoryId,
              ...(canEditCarrier ? { carrier_id: carrierId || null } : {}),
              price: Number(price) || 0,
              qty: Number(qty) || 0,
              is_active: status === "active",
              ...(row ? {} : { cost: Number(costDraft) || 0 }),
            },
            { silent: costDirty },
          );
        } else if (row?.acquisition === "sf_credit") {
          ok = await onSaveDevice(
            { id, imei: code, model_name: name, sale_price: Number(price) || 0, status },
            { silent: costDirty },
          );
        } else {
          ok = await onSaveDevice(
            {
              id,
              imei: code,
              model_name: name,
              list_price: Number(price) || 0,
              status,
              ...(row ? {} : { cost: Number(costDraft) || 0 }),
            },
            { silent: costDirty },
          );
        }
      }

      if (ok && row?.id && costDirty) {
        ok = await onSaveCost(kind, row.id, Number(costDraft) || 0);
      }

      return ok;
    } finally {
      setSaving(false);
    }
  }

  return {
    name,
    setName,
    code,
    setCode,
    categoryId,
    setCategoryId,
    carrierId,
    setCarrierId,
    price,
    setPrice,
    qty,
    setQty,
    status,
    setStatus,
    costDraft,
    setCostDraft,
    saving,
    dirty,
    canSubmit,
    save,
  };
}
