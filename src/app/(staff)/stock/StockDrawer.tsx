"use client";

import Link from "next/link";
import { Drawer } from "@/app/_components/Drawer";
import { Badge, Button, FormField, Input, Select } from "@/app/_components/ui";
import { QtyStepper } from "./QtyStepper";
import { useStockRowEdit } from "./useStockRowEdit";
import {
  ACQUISITION_LABEL,
  STATUS_LABEL,
  type Carrier,
  type Category,
  type DeviceSave,
  type ProductSave,
  type StockKind,
  type StockRow,
} from "./types";

const DEVICE_STATUSES = ["in_stock", "written_off"];

type DrawerProps = {
  kind: StockKind;
  row: StockRow | null; // null = create
  categories: Category[];
  carriers: Carrier[];
  canEditCarrier: boolean;
  canEditCost: boolean;
  cost: number | null | undefined;
  onClose: () => void;
  onSaveProduct: (input: ProductSave, options?: { silent?: boolean }) => Promise<boolean>;
  onSaveDevice: (input: DeviceSave, options?: { silent?: boolean }) => Promise<boolean>;
  onSaveCost: (kind: string, id: string, cost: number, options?: { silent?: boolean }) => Promise<boolean>;
};

// One right drawer for add + edit. Mounted per open (parent keys it) so form state always starts fresh.
export function StockDrawer(props: DrawerProps) {
  const { kind, row, categories, carriers, canEditCarrier, canEditCost, onClose } = props;
  const f = useStockRowEdit(props);
  const isProduct = kind === "product";
  const isConsignedIn = row?.acquisition === "consigned_in";
  const showCost = canEditCost && !isConsignedIn;
  const statusLocked =
    !isProduct && (isConsignedIn || (row != null && !DEVICE_STATUSES.includes(row.status ?? "")));
  const statusOptions = isProduct
    ? ["active", "inactive"]
    : DEVICE_STATUSES.includes(f.status)
      ? DEVICE_STATUSES
      : [f.status, ...DEVICE_STATUSES];

  const canConsignOut =
    !isProduct &&
    row != null &&
    row.acquisition === "purchased" &&
    row.status === "in_stock" &&
    Boolean(row.code);

  async function submit() {
    if (await f.save()) onClose();
  }

  const title = row
    ? isProduct
      ? "แก้ไขสินค้า"
      : "แก้ไขเครื่อง"
    : isProduct
      ? "เพิ่มสินค้าใหม่"
      : "เพิ่มเครื่อง (ซื้อขาด)";
  const id = row?.id ?? "new";

  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={f.saving}>
            ยกเลิก
          </Button>
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={!f.dirty || !f.canSubmit}
            isLoading={f.saving}
            loadingLabel="กำลังบันทึก..."
            data-testid={
              row ? `stock-save-${id}` : isProduct ? "add-product-submit" : "add-device-submit"
            }
          >
            {row ? "บันทึก" : isProduct ? "เพิ่มสินค้า" : "เพิ่มเครื่อง"}
          </Button>
        </>
      }
    >
      <FormField label={isProduct ? "ชื่อสินค้า" : "รุ่นเครื่อง"} required>
        <Input
          value={f.name}
          onChange={(e) => f.setName(e.target.value)}
          data-testid={
            row ? `stock-name-input-${id}` : isProduct ? "add-product-name" : "add-device-model"
          }
        />
      </FormField>

      <FormField label={isProduct ? "SKU" : "IMEI"} required={!isProduct}>
        <Input
          value={f.code}
          onChange={(e) => f.setCode(e.target.value)}
          data-testid={row ? undefined : isProduct ? "add-product-sku" : "add-device-imei"}
          className="num"
        />
      </FormField>

      {isProduct ? (
        <FormField label="หมวดหมู่">
          <Select value={f.categoryId} onChange={(e) => f.setCategoryId(e.target.value)}>
            <option value="">ไม่มีหมวดหมู่</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id!}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>
      ) : (
        row && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border-subtle bg-sunken px-3.5 py-2.5 text-xs">
            <span className="text-ink-muted">
              ที่มา:{" "}
              <Badge tone={row.acquisition === "sf_credit" ? "warning" : "neutral"}>
                {ACQUISITION_LABEL[row.acquisition ?? ""] ?? row.acquisition}
              </Badge>
            </span>
            {canConsignOut && (
              <Link
                href={`/consignments?action=out&imei=${encodeURIComponent(row.code!)}`}
                data-testid="stock-drawer-consign-out"
                className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 font-semibold text-accent hover:bg-accent/20"
              >
                ฝากออก →
              </Link>
            )}
          </div>
        )
      )}

      {isProduct && canEditCarrier && (
        <FormField label="ค่ายซิม">
          <Select
            value={f.carrierId}
            onChange={(e) => f.setCarrierId(e.target.value)}
            data-testid="stock-sim-carrier"
          >
            <option value="">ไม่ระบุค่าย</option>
            {carriers.map((carrier) => (
              <option key={carrier.id} value={carrier.id}>
                {carrier.name}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      <FormField
        label={
          isProduct
            ? "ราคาขาย"
            : row?.acquisition === "sf_credit"
              ? "ราคาขายหน้าร้าน"
              : "ราคาป้าย"
        }
      >
        <Input
          type="number"
          numeric
          value={f.price}
          onChange={(e) => f.setPrice(e.target.value)}
          data-testid={row ? undefined : isProduct ? "add-product-price" : "add-device-price"}
        />
      </FormField>

      {isProduct && (
        <FormField label="คงเหลือ">
          {row ? (
            <QtyStepper value={f.qty} onChange={f.setQty} testId={`stock-qty-${id}`} />
          ) : (
            <Input
              type="number"
              numeric
              inputMode="numeric"
              value={f.qty}
              onChange={(e) => f.setQty(e.target.value)}
              data-testid="add-product-qty"
            />
          )}
        </FormField>
      )}

      {showCost && (
        <FormField
          label="ต้นทุน"
          hint={row ? "ต้นทุนจะบันทึกพร้อมกันเมื่อกดปุ่ม “บันทึก”" : undefined}
        >
          <Input
            type="number"
            numeric
            value={f.costDraft}
            onChange={(e) => f.setCostDraft(e.target.value)}
            data-testid={
              row ? `stock-cost-${id}` : isProduct ? "add-product-cost" : "add-device-cost"
            }
          />
        </FormField>
      )}

      {row && (
        <FormField label="สถานะ">
          <Select
            value={f.status}
            onChange={(e) => f.setStatus(e.target.value)}
            disabled={statusLocked}
          >
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s] ?? s}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      {!row && !isProduct && <p className="ucom-info">เครื่องใหม่จะมีสถานะ “อยู่ในคลัง” เสมอ</p>}
    </Drawer>
  );
}
