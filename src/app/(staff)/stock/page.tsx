"use client";

import { Suspense, useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { PageFrame } from "@/app/_components/PageFrame";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { Button } from "@/app/_components/ui";
import { useSession } from "@/lib/auth/SessionProvider";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { StockDrawer } from "./StockDrawer";
import { StockTable, StockTableHead } from "./StockTable";
import { StockToolbar } from "./StockToolbar";
import type { Carrier, Category, DeviceSave, ProductSave, StockKind, StockRow } from "./types";

function StockPageContent() {
  const supabase = createClient();
  const { role } = useSession();
  const isOwner = role === "owner";
  const searchParams = useSearchParams();
  const initialLow = searchParams.get("filter") === "low";

  const [rows, setRows] = useState<StockRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [costById, setCostById] = useState<Record<string, number | null>>({});
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [kindFilter, setKindFilter] = useState<StockKind>("product");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(initialLow);
  const [drawer, setDrawer] = useState<{ kind: StockKind; row: StockRow | null } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const scanBusyRef = useRef(false);

  const loadStock = useCallback(async () => {
    const requestId = ++requestRef.current;
    setIsLoading(true);
    try {
      const { from, to } = pageRange(page, pageSize);
      let query = supabase.from("v_pos_stock").select("*", { count: "exact" });
      const searchFilter = orIlike(["name", "code"], deferredSearch);
      if (searchFilter) query = query.or(searchFilter);
      query = query.eq("kind", kindFilter);
      if (kindFilter === "product" && categoryFilter !== "all") query = query.eq("category_name", categoryFilter);
      if (kindFilter === "product" && lowStockOnly) query = query.lte("qty", 3);
      if (statusFilter !== "all") query = query.eq("status", statusFilter);
      const result = await query.order("name", { ascending: true }).order("id", { ascending: true }).range(from, to);
      if (result.error) throw result.error;
      if (requestId !== requestRef.current) return;
      const nextRows = result.data ?? [];
      const nextTotal = result.count ?? nextRows.length;
      if (nextRows.length === 0 && nextTotal > 0 && page > 1) {
        setPage((current) => Math.max(1, current - 1));
        return;
      }
      setRows(nextRows);
      setCostById(Object.fromEntries(nextRows.filter((row) => row.id).map((row) => [row.id!, row.cost])));
      setTotal(nextTotal);
      setError(null);
    } catch (loadError) {
      if (requestId !== requestRef.current) return;
      setRows([]);
      setTotal(0);
      setError(toSafeUserError(loadError));
    } finally {
      if (requestId === requestRef.current) setIsLoading(false);
    }
  }, [supabase, page, pageSize, kindFilter, statusFilter, categoryFilter, lowStockOnly, deferredSearch]);

  useEffect(() => {
    supabase.from("categories").select("*").then(({ data }) => setCategories(data ?? []));
    if (isOwner) {
      supabase.from("topup_carriers").select("id, name").order("name").then(({ data, error: carrierError }) => {
        if (carrierError) toast.error(toSafeUserError(carrierError));
        else setCarriers(data ?? []);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  useEffect(() => {
    Promise.resolve().then(() => void loadStock());
  }, [loadStock]);

  useBarcodeScanner((code) => {
    if (scanBusyRef.current) return;
    scanBusyRef.current = true;
    void (async () => {
      try {
        let match = rows.find((r) => r.code === code);
        if (!match) {
          const { data, error: lookupError } = await supabase.from("v_pos_stock").select("*").eq("code", code).limit(2);
          if (lookupError) throw lookupError;
          if ((data?.length ?? 0) > 1) {
            setSearch(code);
            setPage(1);
            toast.info(`รหัส ${code} ตรงกับหลายรายการ กรุณาเลือกจากตาราง`);
            return;
          }
          match = data?.[0];
        }
        if (!match?.id || (match.kind !== "product" && match.kind !== "device")) {
          toast.warning(`ไม่พบรหัส ${code} ในคลัง`);
          return;
        }
        setCostById((prev) => ({ ...prev, [match.id!]: match.cost }));
        setDrawer({ kind: match.kind, row: match });
      } catch {
        toast.error(`ค้นหารหัส ${code} ไม่สำเร็จ`);
      } finally {
        scanBusyRef.current = false;
      }
    })();
  });

  async function run(call: PromiseLike<{ error: unknown }>, successMessage?: string) {
    const { error: rpcError } = await call;
    if (rpcError) {
      toast.error(toSafeUserError(rpcError), { duration: Infinity });
      return false;
    }
    if (successMessage) toast.success(successMessage);
    return true;
  }

  async function saveProduct(input: ProductSave, options?: { silent?: boolean }) {
    const ok = await run(
      supabase.rpc("rpc_upsert_product", {
        payload: {
          id: input.id ?? null, name: input.name, sku: input.sku,
          category_id: input.category_id || null, price: input.price, qty: input.qty,
          is_active: input.is_active, cost: input.cost ?? null,
          ...(input.carrier_id !== undefined ? { carrier_id: input.carrier_id } : {}),
        },
      }),
      options?.silent ? undefined : input.id ? "บันทึกสินค้าแล้ว" : "เพิ่มสินค้าแล้ว",
    );
    if (ok) void loadStock();
    return ok;
  }

  async function saveDevice(input: DeviceSave, options?: { silent?: boolean }) {
    const ok = await run(
      supabase.rpc("rpc_upsert_device", {
        payload: {
          id: input.id ?? null, imei: input.imei, model_name: input.model_name,
          list_price: input.list_price, sale_price: input.sale_price ?? null,
          status: input.status, cost: input.cost ?? null,
        },
      }),
      options?.silent ? undefined : input.id ? "บันทึกเครื่องแล้ว" : "เพิ่มเครื่องแล้ว",
    );
    if (ok) void loadStock();
    return ok;
  }

  async function saveCost(kind: string, id: string, cost: number, options?: { silent?: boolean }) {
    const ok = await run(
      supabase.rpc("rpc_set_stock_cost", { p_kind: kind, p_id: id, p_cost: cost }),
      options?.silent ? undefined : "บันทึกต้นทุนแล้ว",
    );
    if (ok) {
      setCostById((prev) => ({ ...prev, [id]: cost }));
      void loadStock();
    }
    return ok;
  }

  const isProduct = kindFilter === "product";
  const isFiltered = statusFilter !== "all" || categoryFilter !== "all" || lowStockOnly || search !== "";
  const drawerRow = drawer?.row ?? null;

  return (
    <PageFrame
      page="stock"
      title="สต็อก/เครื่อง"
      description={`${total.toLocaleString("th-TH")} ${isProduct ? "รายการสินค้า" : "เครื่อง"}ตามตัวกรอง · สแกน SKU/IMEI เพื่อเปิดแก้ไขทันที`}
      actions={
        <Button variant="primary" onClick={() => setDrawer({ kind: kindFilter, row: null })} data-testid={isProduct ? "open-add-product" : "open-add-device"}>
          + {isProduct ? "เพิ่มสินค้าใหม่" : "เพิ่มเครื่อง (ซื้อขาด)"}
        </Button>
      }
    >
      {error && <ErrorPanel message={error} onRetry={() => void loadStock()} />}

      <StockToolbar
        kindFilter={kindFilter}
        onPickKind={(kind) => { setKindFilter(kind); setStatusFilter("all"); if (kind === "device") setLowStockOnly(false); setPage(1); }}
        lowStockOnly={lowStockOnly}
        onToggleLowStock={() => { setLowStockOnly((prev) => !prev); setPage(1); }}
        categoryFilter={categoryFilter}
        onCategoryChange={(value) => { setCategoryFilter(value); setPage(1); }}
        categories={categories}
        statusFilter={statusFilter}
        onStatusChange={(value) => { setStatusFilter(value); setPage(1); }}
        search={search}
        onSearchChange={(value) => { setSearch(value); setPage(1); }}
      />

      {isLoading && rows.length === 0 ? (
        <SkeletonRows cols={isProduct ? 6 : 5} head={<StockTableHead kind={kindFilter} canEditCost />} />
      ) : rows.length > 0 ? (
        <StockTable rows={rows} kind={kindFilter} canEditCost costById={costById} onOpen={(row) => setDrawer({ kind: kindFilter, row })} />
      ) : !error && (
        isFiltered ? (
          <EmptyState
            title="ไม่พบรายการตามตัวกรอง"
            onClearFilter={() => { setSearch(""); setStatusFilter("all"); setCategoryFilter("all"); setLowStockOnly(false); setPage(1); }}
          />
        ) : (
          <EmptyState title={isProduct ? "ยังไม่มีสินค้าในคลัง" : "ยังไม่มีเครื่องในคลัง"} hint="กดปุ่มมุมขวาบนเพื่อเพิ่มรายการแรก" />
        )
      )}

      <PaginationControls
        page={page} pageSize={pageSize} total={total} isLoading={isLoading}
        label="สต็อก" testIdPrefix="stock-pagination"
        onPageChange={setPage}
        onPageSizeChange={(value) => { setPageSize(value); setPage(1); }}
      />

      {drawer && (
        <StockDrawer
          key={`${drawer.kind}-${drawerRow?.id ?? "new"}`}
          kind={drawer.kind} row={drawerRow} categories={categories} carriers={carriers}
          canEditCarrier={isOwner && carriers.length > 0} canEditCost
          cost={drawerRow?.id ? costById[drawerRow.id] : undefined}
          onClose={() => setDrawer(null)}
          onSaveProduct={saveProduct} onSaveDevice={saveDevice} onSaveCost={saveCost}
        />
      )}
    </PageFrame>
  );
}

export default function StockPage() {
  return (
    <Suspense fallback={<PageFrame page="stock" title="สต็อก/เครื่อง"><SkeletonRows cols={6} /></PageFrame>}>
      <StockPageContent />
    </Suspense>
  );
}
