"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { toSafeUserError } from "@/lib/errors";
import {
  applyQueueToCatalog,
  readCachedCatalog,
  readQueue,
  writeCachedCatalog,
} from "./queue";
import { iconForCategory } from "./CategoryIcon";
import type { CatalogTab, CatalogTabInfo } from "./Catalog";
import type { Carrier, CatalogRow, TopupWallet } from "./types";

type CachedCatalogPage = {
  page?: number;
  pageSize?: number;
  search?: string;
  kind?: CatalogTab;
  total?: number;
  catalog: CatalogRow[];
  topProducts: CatalogRow[];
};

type RpcTabCounts = {
  all?: number;
  device?: number;
  product?: number;
  topup?: number;
  categories?: Array<{ id?: string; name?: string; sortOrder?: number; count?: number }>;
};

const BASE_TABS: CatalogTabInfo[] = [
  { value: "all", label: "ทั้งหมด", icon: "all" },
  { value: "device", label: "โทรศัพท์", icon: "phone" },
  { value: "topup", label: "เติมเงิน", icon: "topup" },
];

export function usePosCatalog({
  page,
  pageSize,
  tab,
  deferredSearch,
}: {
  page: number;
  pageSize: number;
  tab: CatalogTab;
  deferredSearch: string;
}) {
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [topProducts, setTopProducts] = useState<CatalogRow[]>([]);
  const [catalogTabs, setCatalogTabs] = useState<CatalogTabInfo[]>(BASE_TABS);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [wallets, setWallets] = useState<TopupWallet[]>([]);
  const catalogRequestRef = useRef(0);

  const loadWallets = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("v_pos_topup_wallet_balance")
      .select("*")
      .order("name");
    if (!error && data) setWallets(data);
  }, []);

  const loadCatalog = useCallback(async () => {
    const supabase = createClient();
    const requestId = ++catalogRequestRef.current;
    setCatalogLoading(true);
    setCatalogError(null);
    const { from, to } = pageRange(page, pageSize);

    try {
      let catalogQuery = supabase.from("v_pos_catalog").select("*", { count: "exact" });
      if (tab === "device") catalogQuery = catalogQuery.eq("kind", "device");
      if (tab.startsWith("cat:")) {
        catalogQuery = catalogQuery.eq("kind", "product").eq("category_name", tab.slice(4));
      }
      const searchFilter = orIlike(["name", "code"], deferredSearch);
      if (searchFilter) catalogQuery = catalogQuery.or(searchFilter);

      const [catalogResult, topResult] = await Promise.all([
        catalogQuery
          .order("name", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to),
        supabase
          .from("v_pos_top_products")
          .select("*")
          .order("name", { ascending: true })
          .order("id", { ascending: true })
          .limit(8),
      ]);
      if (catalogResult.error) throw catalogResult.error;
      if (requestId !== catalogRequestRef.current) return;

      const nextCatalog = (catalogResult.data ?? []) as CatalogRow[];
      const catalogAcqById = new Map(
        nextCatalog
          .filter((row) => row.kind === "device" && row.id)
          .map((row) => [row.id!, row.acquisition] as const),
      );
      const nextTop: CatalogRow[] = topResult.error
        ? []
        : (topResult.data ?? []).map((row) => ({
            ...row,
            acquisition: row.kind === "device" && row.id ? (catalogAcqById.get(row.id) ?? null) : null,
          }));

      const nextTotal = catalogResult.count ?? nextCatalog.length;
      const activeQueue = readQueue();
      setCatalog(applyQueueToCatalog(nextCatalog, activeQueue));
      setTopProducts(applyQueueToCatalog(nextTop, activeQueue));
      setCatalogTotal(nextTotal);
      writeCachedCatalog({
        page,
        pageSize,
        search: deferredSearch,
        kind: tab,
        total: nextTotal,
        catalog: nextCatalog,
        topProducts: nextTop,
      });
    } catch (loadError) {
      if (requestId !== catalogRequestRef.current) return;
      const cached = readCachedCatalog<CachedCatalogPage>();
      if (cached && Array.isArray(cached.catalog) && Array.isArray(cached.topProducts)) {
        const activeQueue = readQueue();
        const filteredCatalog = applyQueueToCatalog(cached.catalog, activeQueue);
        setCatalog(filteredCatalog);
        setTopProducts(applyQueueToCatalog(cached.topProducts, activeQueue));
        setCatalogTotal(cached.total ?? filteredCatalog.length);
        setCatalogError("โหลดรายการล่าสุดไม่สำเร็จ กำลังแสดงหน้าที่โหลดไว้ก่อนหน้า");
      } else {
        setCatalog([]);
        setTopProducts([]);
        setCatalogTotal(0);
        setCatalogError(toSafeUserError(loadError));
      }
    } finally {
      if (requestId === catalogRequestRef.current) setCatalogLoading(false);
    }
  }, [page, pageSize, tab, deferredSearch]);

  useEffect(() => {
    Promise.resolve().then(() => void loadCatalog());
  }, [loadCatalog]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("v_pos_topup_carriers")
      .select("*")
      .then(({ data }) => {
        if (data) setCarriers(data);
      });
    Promise.resolve().then(() => void loadWallets());

    async function loadTabCounts() {
      const rpcResult = await supabase.rpc("rpc_pos_tab_counts");
      if (!rpcResult.error && rpcResult.data && typeof rpcResult.data === "object" && !Array.isArray(rpcResult.data)) {
        const parsed = rpcResult.data as RpcTabCounts;
        const categoryTabs: CatalogTabInfo[] = (parsed.categories ?? [])
          .filter((c) => typeof c.name === "string" && (c.count ?? 0) > 0)
          .map((c) => ({
            value: `cat:${c.name!}`,
            label: c.name!,
            icon: iconForCategory(c.name!),
            count: c.count ?? 0,
          }));
        setCatalogTabs([
          { ...BASE_TABS[0], count: parsed.all ?? 0 },
          { ...BASE_TABS[1], count: parsed.device ?? 0 },
          ...categoryTabs,
          { ...BASE_TABS[2], count: parsed.topup },
        ]);
        return;
      }

      // Graceful fallback if rpc_pos_tab_counts is not yet deployed.
      const [rows, categories] = await Promise.all([
        supabase.from("v_pos_catalog").select("kind, category_name"),
        supabase.from("categories").select("name, sort_order").order("sort_order").order("name"),
      ]);
      if (rows.error || categories.error) return;
      const counts = new Map<string, number>();
      rows.data.forEach((r) => {
        const key = r.kind === "device" ? "device" : `cat:${r.category_name ?? ""}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      });
      const categoryTabs = categories.data
        .filter((c) => counts.has(`cat:${c.name}`))
        .map(
          (c): CatalogTabInfo => ({
            value: `cat:${c.name}`,
            label: c.name,
            icon: iconForCategory(c.name),
            count: counts.get(`cat:${c.name}`),
          }),
        );
      setCatalogTabs([
        { ...BASE_TABS[0], count: rows.data.length },
        { ...BASE_TABS[1], count: counts.get("device") ?? 0 },
        ...categoryTabs,
        BASE_TABS[2],
      ]);
    }

    void loadTabCounts();
  }, [loadWallets]);

  return {
    catalog,
    topProducts,
    catalogTabs,
    catalogTotal,
    catalogLoading,
    catalogError,
    carriers,
    wallets,
    loadCatalog,
    loadWallets,
  };
}
