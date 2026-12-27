"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { PageFrame } from "@/app/_components/PageFrame";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { toSafeUserError } from "@/lib/errors";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { useBarcodeScanner } from "../pos/useBarcodeScanner";
import { StockTable, StockTableHead } from "./StockTable";
import { StockDrawer } from "./StockDrawer";
import { STATUS_LABEL, type Carrier, type Category, type DeviceSave, type ProductSave, type StockKind, type StockRow } from "./types";

const STATUS_BY_KIND: Record<StockKind, string[]> = {
  product: ["active", "inactive"],
  device: ["in_stock", "consigned_out", "written_off", "returned"],
};

const LOW_STOCK_THRESHOLD = 3;
const chip = "ucom-field h-10 px-3.5 text-sm";

export default function StockPage() {
  const supabase = createClient();

  const [rows, setRows] = useState<StockRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [costById, setCostById] = useState<Record<string, number | null>>({});
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [kindFilter, setKindFilter] = useState<StockKind>("product");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [drawer, setDrawer] = useState<{ kind: StockKind; row: StockRow | null } | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const scanBusyRef = useRef(false);

  async function loadStock() {
    const requestId = ++requestRef.current;
    setIsLoading(true);
    try {
      const { from, to } = pageRange(page, pageSize);
      let query = supabase.from("v_pos_stock").select("*", { count: "exact" });
      const searchFilter = orIlike(["name", "code"], deferredSearch);
      if (searchFilter) query = query.or(searchFilter);
      query = query.eq("kind", kindFilter);
      if (kindFilter === "product" && categoryFilter !== "all") query = query.eq("category_name", categoryFilter);
      if (kindFilter === "product" && lowStockOnly) {
        query = query.lte("qty", LOW_STOCK_THRESHOLD);
        if (statusFilter === "all") query = query.eq("status", "active");
      }
      if (statusFilter !== "all") query = query.eq("status", statusFilter);
      const result = await query
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to);
      if (result.error) throw result.error;
      if (requestId !== requestRef.current) return;
      const nextRows = result.data ?? [];
      const nextTotal = result.count ?? nextRows.length;
      if (nextRows.length === 0 && nextTotal > 0 && page > 1) {
        setPage((current) => Math.max(1, current - 1));
        return;
      }
      setRows(nextRows);
      setCostById(
        Object.fromEntries(
          nextRows.filter((row) => row.id).map((row) => [row.id!, row.cost]),
        ),
      );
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
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("filter") === "low") {
      Promise.resolve().then(() => {
        setKindFilter("product");
        setLowStockOnly(true);
        setPage(1);
      });
    }
    supabase
      .from("categories")
      .select("*")
      .then(({ data }) => setCategories(data ?? []));
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase.from("profiles").select("role").eq("id", user.id).single().then(({ data }) => {
        if (data?.role !== "owner") return;
        setIsOwner(true);
        supabase.from("topup_carriers").select("id, name").order("name").then(({ data: carrierRows, error: carrierError }) => {
          if (carrierError) toast.error(toSafeUserError(carrierError));
          else setCarriers(carrierRows ?? []);
        });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => loadStock());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, kindFilter, statusFilter, categoryFilter, lowStockOnly, deferredSearch]);

  useBarcodeScanner((code) => {
    if (scanBusyRef.current) return;
    scanBusyRef.current = true;
    void (async () => {
      try {
        let found = rows.find((row) => row.code === code) ?? null;
        if (!found) {
          const { data, error: lookupError } = await supabase
            .from("v_pos_stock")
            .select("*")
            .eq("code", code)
            .limit(2);
          if (lookupError) throw lookupError;
          if ((data?.length ?? 0) > 1) {
            setSearch(code);
            setPage(1);
            toast.info(`พบรหัส ${code} หลายรายการ กรุณาเลือกจากรายการ`);
            return;
          }
          found = data?.[0] ?? null;
        }
        if (!found?.id || (found.kind !== "product" && found.kind !== "device")) {
          toast.warning(`ไม่พบรหัส ${code} ในสต็อก`);
          return;
        }
        setCostById((prev) => ({ ...prev, [found.id!]: found.cost }));
        setDrawer({ kind: found.kind, row: found });
      } catch (scanError) {
        toast.error(toSafeUserError(scanError, `ค้นหารหัส ${code} ไม่สำเร็จ`));
      } finally {
        scanBusyRef.current = false;
      }
    })();
  });

  // Runs one write RPC: Thai toast on failure, reload + optional success toast otherwise.
  async function run(call: PromiseLike<{ error: { code: string } | null }>, successMessage?: string, duplicateMessage?: string) {
    const { error } = await call;
    if (error) {
      toast.error(toSafeUserError(error, error.code === "23505" ? duplicateMessage : undefined), { duration: Infinity });
      return false;
    }
    if (successMessage) toast.success(successMessage);
    return true;
  }

  async function saveProduct(input: ProductSave) {
    const ok = await run(supabase.rpc("rpc_upsert_product", {
      payload: {
        id: input.id ?? null,
        name: input.name,
        sku: input.sku,
        category_id: input.category_id || null,
        price: input.price,
        // undefined keys are dropped from the JSON, so an untouched qty leaves stock as it is
        qty: input.qty,
        expected_qty: input.expected_qty,
        is_active: input.is_active,
        cost: input.cost ?? null,
        ...(input.carrier_id !== undefined ? { carrier_id: input.carrier_id } : {}),
      },
    }), input.id ? "บันทึกสินค้าแล้ว" : "เพิ่มสินค้าแล้ว", "รหัส/บาร์โค้ดนี้มีในระบบแล้ว");
    if (ok) void loadStock();
    return ok;
  }

  async function saveDevice(input: DeviceSave) {
    const ok = await run(supabase.rpc("rpc_upsert_device", {
      payload: {
        id: input.id ?? null,
        imei: input.imei,
        model_name: input.model_name,
        list_price: input.list_price,
        sale_price: input.sale_price ?? null,
        status: input.status,
        cost: input.cost ?? null,
      },
    }), input.id ? "บันทึกเครื่องแล้ว" : "เพิ่มเครื่องแล้ว", "IMEI นี้มีในระบบแล้ว");
    if (ok) void loadStock();
    return ok;
  }

  async function saveCost(kind: string, id: string, cost: number) {
    const ok = await run(supabase.rpc("rpc_set_stock_cost", { p_kind: kind, p_id: id, p_cost: cost }), "บันทึกต้นทุนแล้ว");
    if (ok) setCostById((prev) => ({ ...prev, [id]: cost }));
    return ok;
  }

  function pickKind(kind: StockKind) {
    setKindFilter(kind);
    setStatusFilter("all");
    if (kind === "device") setLowStockOnly(false);
    setPage(1);
  }

  const isProduct = kindFilter === "product";
  const isFiltered = statusFilter !== "all" || categoryFilter !== "all" || search !== "" || lowStockOnly;
  const drawerRow = drawer?.row ?? null;

  return (
    <PageFrame
      page="stock"
      title="สต็อก/เครื่อง"
      description={`${total.toLocaleString("th-TH")} ${isProduct ? "รายการสินค้า" : "เครื่อง"}ตามตัวกรอง`}
      actions={
        <>
          <button
            type="button"
            onClick={() => setDrawer({ kind: kindFilter, row: null })}
            data-testid={isProduct ? "open-add-product" : "open-add-device"}
            className="ucom-primary h-11 px-5"
          >
            + {isProduct ? "เพิ่มสินค้าใหม่" : "เพิ่มเครื่อง (ซื้อขาด)"}
          </button>
        </>
      }
    >
      {error && <ErrorPanel message={error} onRetry={() => void loadStock()} />}

      <div className="ucom-toolbar">
        <div className="flex gap-1 rounded-full bg-muted p-1">
          {(["product", "device"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => pickKind(kind)}
              data-testid={`stock-kind-${kind}`}
              aria-pressed={kindFilter === kind}
              className={`h-10 rounded-full px-4 text-sm font-semibold ${kindFilter === kind ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {kind === "product" ? "สินค้า (นับจำนวน)" : "เครื่อง (นับ IMEI)"}
            </button>
          ))}
        </div>
        {isProduct && (
          <button
            type="button"
            onClick={() => { setLowStockOnly((v) => !v); setPage(1); }}
            data-testid="stock-filter-low"
            aria-pressed={lowStockOnly}
            className={`h-10 rounded-full border px-4 text-sm font-semibold transition-colors ${
              lowStockOnly
                ? "border-warning bg-warning-bg text-warning"
                : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            ใกล้หมด / หมด (≤ 3)
          </button>
        )}
        {isProduct && (
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            aria-label="หมวด"
            data-testid="stock-category-filter"
            className={chip}
          >
            <option value="all">หมวด: ทั้งหมด</option>
            {categories.map((c) => <option key={c.id} value={c.name!}>{c.name}</option>)}
          </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          aria-label="สถานะ"
          data-testid="stock-status-filter"
          className={chip}
        >
          <option value="all">สถานะ: ทั้งหมด</option>
          {STATUS_BY_KIND[kindFilter].map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <label className="ml-auto flex w-full items-center gap-2 rounded-xl border border-input bg-card px-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25 md:w-80">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
          <span className="sr-only">ค้นหาในสต็อก</span>
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="ค้นหาสินค้า / เครื่อง / SKU / IMEI"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
      </div>

      {isLoading && rows.length === 0 ? (
        <SkeletonRows cols={isProduct ? 6 : 5} head={<StockTableHead kind={kindFilter} canEditCost />} />
      ) : rows.length > 0 ? (
        <StockTable rows={rows} kind={kindFilter} canEditCost costById={costById} onOpen={(row) => setDrawer({ kind: kindFilter, row })} />
      ) : !error && (
        isFiltered
          ? <EmptyState title="ไม่พบรายการตามตัวกรอง" onClearFilter={() => { setSearch(""); setStatusFilter("all"); setCategoryFilter("all"); setLowStockOnly(false); setPage(1); }} />
          : <EmptyState title={isProduct ? "ยังไม่มีสินค้าในคลัง" : "ยังไม่มีเครื่องในคลัง"} hint="กดปุ่มมุมขวาบนเพื่อเพิ่มรายการแรก" />
      )}
      <PaginationControls
        page={page}
        pageSize={pageSize}
        total={total}
        isLoading={isLoading}
        label="สต็อก"
        testIdPrefix="stock-pagination"
        onPageChange={setPage}
        onPageSizeChange={(value) => {
          setPageSize(value);
          setPage(1);
        }}
      />
      {drawer && (
        <StockDrawer
          key={`${drawer.kind}-${drawerRow?.id ?? "new"}`}
          kind={drawer.kind}
          row={drawerRow}
          categories={categories}
          carriers={carriers}
          canEditCarrier={isOwner && carriers.length > 0}
          canEditCost
          cost={drawerRow?.id ? costById[drawerRow.id] : undefined}
          onClose={() => setDrawer(null)}
          onSaveProduct={saveProduct}
          onSaveDevice={saveDevice}
          onSaveCost={saveCost}
        />
      )}
    </PageFrame>
  );
}
