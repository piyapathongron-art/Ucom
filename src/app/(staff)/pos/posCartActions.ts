import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import { applyQueueToCatalog, readQueue } from "./queue";
import type { CartLine, CatalogRow } from "./types";

export function appendCatalogLine(prev: CartLine[], item: CatalogRow): CartLine[] {
  if (!item.id) return prev;
  if (item.kind === "product") {
    const existing = prev.find((l) => l.kind === "product" && l.id === item.id);
    if (existing && existing.kind === "product") {
      return prev.map((l) =>
        l.uid === existing.uid && l.kind === "product"
          ? { ...l, qty: Math.min(l.maxQty, l.qty + 1) }
          : l,
      );
    }
    return [
      ...prev,
      {
        uid: crypto.randomUUID(),
        kind: "product",
        id: item.id,
        name: item.name ?? "",
        unitPrice: item.price ?? 0,
        qty: 1,
        maxQty: item.qty ?? 1,
        discount: 0,
        discountReason: "",
      },
    ];
  }
  if (prev.some((l) => l.kind === "device" && l.id === item.id)) return prev;
  return [
    ...prev,
    {
      uid: crypto.randomUUID(),
      kind: "device",
      id: item.id,
      name: item.name ?? "",
      unitPrice: item.price ?? 0,
      discount: 0,
      discountReason: "",
    },
  ];
}

export async function resolveDeviceAcquisition(
  supabase: SupabaseClient<Database>,
  item: CatalogRow,
): Promise<CatalogRow> {
  if (item.kind !== "device" || item.acquisition || !item.id) return item;
  const { data } = await supabase
    .from("v_pos_catalog")
    .select("acquisition")
    .eq("id", item.id)
    .eq("kind", "device")
    .maybeSingle();
  return { ...item, acquisition: data?.acquisition ?? null };
}

export type ScanResult =
  | { kind: "add"; item: CatalogRow; feedback: string }
  | { kind: "sf_choice"; item: CatalogRow; feedback: string }
  | { kind: "message"; feedback: string };

export async function lookupScannedItem({
  supabase,
  code,
  catalog,
  topProducts,
  lines,
}: {
  supabase: SupabaseClient<Database>;
  code: string;
  catalog: CatalogRow[];
  topProducts: CatalogRow[];
  lines: CartLine[];
}): Promise<ScanResult> {
  let item = [...catalog, ...topProducts].find((row) => row.code === code);
  if (!item || (item.kind === "device" && !item.acquisition)) {
    const { data, error } = await supabase
      .from("v_pos_catalog")
      .select("*")
      .eq("code", code)
      .limit(2);
    if (error) throw error;
    if ((data?.length ?? 0) > 1) {
      return { kind: "message", feedback: `รหัส ${code} ตรงกับหลายรายการ กรุณาเลือกสินค้าจากรายการ` };
    }
    item = applyQueueToCatalog((data ?? []) as CatalogRow[], readQueue())[0];
  }

  if (!item?.id) {
    return { kind: "message", feedback: `ไม่พบรหัส ${code} หรือสินค้าถูกขายในคิวแล้ว` };
  }
  if (item.kind === "product" && (item.qty ?? 0) <= 0) {
    return { kind: "message", feedback: `${item.name ?? code} สินค้าหมด` };
  }
  const existing = lines.find(
    (line) => line.kind !== "topup" && line.kind === item.kind && line.id === item.id,
  );
  if (
    existing?.kind === "device" ||
    (existing?.kind === "product" && existing.qty >= existing.maxQty)
  ) {
    return { kind: "message", feedback: `${item.name ?? code} อยู่ในตะกร้าครบจำนวนแล้ว` };
  }
  if (item.kind === "device" && item.acquisition === "sf_credit") {
    return {
      kind: "sf_choice",
      item,
      feedback: `เครื่อง SF+: เลือกผ่อน SF หรือขายสด (${item.name ?? code})`,
    };
  }
  return {
    kind: "add",
    item,
    feedback: `เพิ่ม ${item.name ?? code} ลงตะกร้าแล้ว`,
  };
}
