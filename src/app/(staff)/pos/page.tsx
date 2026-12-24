"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import { toSafeUserError } from "@/lib/errors";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Json } from "@/lib/types/database";
import {
  CASH_PAUSE_KEY,
  RECEIPT_OFFLINE_MESSAGE,
  cashMeta,
  getReceivingDevice,
  isCashQueueReadable,
  isDefiniteCashError,
  isReceivingLocallyPaused,
  pauseReceivingPos,
  resumeReceivingPos,
  withReceivingMeta,
} from "@/lib/cash/client";
import { useCashMeta } from "@/lib/cash/useCashStatus";
import { clearReceipt, prepareReceipt, sendReceipt } from "@/lib/cash/receipt";
import {
  PENDING_CASH_EVENTS,
  type PendingCashBusyDetail,
  type PendingCashQueuedIdsDetail,
  type PendingCashResolvedDetail,
} from "@/lib/cash/pendingEvents";
import { Catalog, type CatalogTab, type CatalogTabInfo, type TopupWalletSummary } from "./Catalog";
import { Cart, type CartHandle, type CheckoutInput } from "./Cart";
import { QueueBanner } from "./QueueBanner";
import { OpeningCoveredQueue } from "./OpeningCoveredQueue";
import { iconForCategory } from "./CategoryIcon";
import { useBarcodeScanner } from "./useBarcodeScanner";
import { usePosShortcuts } from "./usePosShortcuts";
import { useIsLarge } from "./useIsLarge";
import {
  holdCurrentBill,
  readHeldBills,
  removeHeldBill,
  resumeHeldBill,
  type HeldBill,
} from "./holdBills";
import {
  applyQueueToCatalog,
  markFailed,
  readCachedCatalog,
  readQueue,
  removeFromQueue,
  writeCachedCatalog,
  type QueuedSale,
} from "./queue";
import { lineTotal, type CartLine, type CatalogRow, type Carrier } from "./types";

type CachedCatalogPage = {
  page?: number;
  pageSize?: number;
  search?: string;
  kind?: CatalogTab;
  total?: number;
  catalog: CatalogRow[];
  topProducts: CatalogRow[];
};

type TabCountsPayload = {
  all?: number;
  device?: number;
  product?: number;
  topup?: number;
  categories?: { id?: string; name?: string; sortOrder?: number; count?: number }[];
};

const BASE_TABS: CatalogTabInfo[] = [
  { value: "all", label: "ทั้งหมด", icon: "all" },
  { value: "device", label: "โทรศัพท์", icon: "phone" },
  { value: "topup", label: "เติมเงิน", icon: "topup" },
];

export default function PosPage() {
  const supabase = createClient();

  const [pendingRemoveUuid, setPendingRemoveUuid] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [topProducts, setTopProducts] = useState<CatalogRow[]>([]);
  const [catalogSearch, setCatalogSearch] = useState("");
  const deferredCatalogSearch = useDeferredValue(catalogSearch);
  const [catalogTab, setCatalogTab] = useState<CatalogTab>("all");
  const [catalogTabs, setCatalogTabs] = useState<CatalogTabInfo[]>(BASE_TABS);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState(24);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [walletByCarrierId, setWalletByCarrierId] = useState<Record<string, TopupWalletSummary>>({});
  const [lines, setLines] = useState<CartLine[]>([]);
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [clientUuid, setClientUuid] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLarge = useIsLarge();
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [queue, setQueue] = useState<QueuedSale[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);

  const catalogRequestRef = useRef(0);
  const scanBusyRef = useRef(false);
  const moneyBusyRef = useRef(false);
  const syncBusyRef = useRef(false);
  const ackBusyRef = useRef(false);
  const clientUuidRef = useRef(clientUuid);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const cartActionsRef = useRef<CartHandle | null>(null);

  const { meta: cashBook, error: cashMetaError, refresh: refreshCashMeta } = useCashMeta();
  const [deviceId, setDeviceId] = useState("");
  const [cashActionError, setCashActionError] = useState<string | null>(null);
  const [isChangingReceiving, setIsChangingReceiving] = useState(false);

  useEffect(() => {
    clientUuidRef.current = clientUuid;
  }, [clientUuid]);

  useEffect(() => {
    Promise.resolve().then(() => {
      setHeldBills(readHeldBills());
      setDeviceId(getReceivingDevice());
    });
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (moneyBusyRef.current || syncBusyRef.current || ackBusyRef.current) return;
      void refreshCashMeta();
    };
    const storageChanged = (event: StorageEvent) => {
      if (event.key?.startsWith(CASH_PAUSE_KEY)) refresh();
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("online", refresh);
    window.addEventListener("storage", storageChanged);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", storageChanged);
    };
  }, [refreshCashMeta]);

  // Bridge queue IDs and pending-cash resolution events with GlobalPendingCash in the layout.
  useEffect(() => {
    const ids = queue.map((sale) => sale.clientUuid);
    window.dispatchEvent(
      new CustomEvent<PendingCashQueuedIdsDetail>(PENDING_CASH_EVENTS.QUEUED_IDS, {
        detail: { ids },
      }),
    );
  }, [queue]);

  useEffect(() => {
    const onBusy = (event: Event) => {
      const custom = event as CustomEvent<PendingCashBusyDetail>;
      moneyBusyRef.current = Boolean(custom.detail?.isBusy);
    };
    const onResolved = (event: Event) => {
      const custom = event as CustomEvent<PendingCashResolvedDetail>;
      const action = custom.detail?.action;
      const id = custom.detail?.id;
      if (action === "sale" && id === clientUuidRef.current) {
        setLines([]);
        setClientUuid(crypto.randomUUID());
        setIsCartOpen(false);
      }
      if (action === "covered_sale" && id) {
        setQueue(removeFromQueue(id));
        clearReceipt(id);
      }
      void loadCatalog();
      void refreshCashMeta();
    };
    window.addEventListener(PENDING_CASH_EVENTS.BUSY, onBusy);
    window.addEventListener(PENDING_CASH_EVENTS.RESOLVED, onResolved);
    return () => {
      window.removeEventListener(PENDING_CASH_EVENTS.BUSY, onBusy);
      window.removeEventListener(PENDING_CASH_EVENTS.RESOLVED, onResolved);
      window.dispatchEvent(
        new CustomEvent<PendingCashQueuedIdsDetail>(PENDING_CASH_EVENTS.QUEUED_IDS, {
          detail: { ids: [] },
        }),
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshCashMeta]);

  useEffect(() => {
    if (!scanFeedback) return;
    const timer = window.setTimeout(() => setScanFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [scanFeedback]);

  useEffect(() => {
    if (lines.length === 0) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [lines.length]);

  usePosShortcuts({
    onFocusSearch: () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    },
    onClearSearch: () => {
      if (catalogSearch) {
        setCatalogSearch("");
        setCatalogPage(1);
      }
      if (document.activeElement === searchInputRef.current) {
        searchInputRef.current?.blur();
      }
    },
    onTogglePayment: () => {
      cartActionsRef.current?.togglePayment();
    },
    onCheckout: () => {
      cartActionsRef.current?.submit();
    },
  });

  async function changeReceiving(shouldPause: boolean) {
    if (ackBusyRef.current || syncBusyRef.current || moneyBusyRef.current) return;
    ackBusyRef.current = true;
    setIsChangingReceiving(true);
    setCashActionError(null);
    try {
      await (shouldPause ? pauseReceivingPos() : resumeReceivingPos());
      await refreshCashMeta();
    } catch (failure) {
      setCashActionError(toSafeUserError(failure, "ยืนยันสถานะเครื่องรับเงินไม่ได้ กรุณาลองอีกครั้ง"));
      void refreshCashMeta();
    } finally {
      ackBusyRef.current = false;
      setIsChangingReceiving(false);
    }
  }

  async function loadTopupWallets() {
    const { data, error: walletError } = await supabase
      .from("v_pos_topup_wallet_balance")
      .select("carrier_id, balance, is_initialized");
    if (walletError || !data) return;
    const map: Record<string, TopupWalletSummary> = {};
    for (const row of data) {
      if (row.carrier_id) map[row.carrier_id] = row;
    }
    setWalletByCarrierId(map);
  }

  async function loadCatalog() {
    const requestId = ++catalogRequestRef.current;
    setCatalogLoading(true);
    setCatalogError(null);
    const { from, to } = pageRange(catalogPage, catalogPageSize);

    try {
      let catalogQuery = supabase
        .from("v_pos_catalog")
        .select("*", { count: "exact" });
      if (catalogTab === "device") catalogQuery = catalogQuery.eq("kind", "device");
      if (catalogTab.startsWith("cat:")) {
        catalogQuery = catalogQuery.eq("kind", "product").eq("category_name", catalogTab.slice(4));
      }
      const searchFilter = orIlike(["name", "code"], deferredCatalogSearch);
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

      const rawCatalog = (catalogResult.data ?? []) as CatalogRow[];
      const rawTop = topResult.error ? [] : ((topResult.data ?? []) as CatalogRow[]);

      // Skip redundant v_pos_stock waterfall when v_pos_catalog already carries acquisition.
      const missingDeviceIds = Array.from(
        new Set(
          [...rawCatalog, ...rawTop]
            .filter((row) => row.kind === "device" && row.id && row.acquisition === undefined)
            .map((row) => row.id!),
        ),
      );
      let acquisitionById = new Map<string, string | null>();
      if (missingDeviceIds.length > 0) {
        const stockResult = await supabase
          .from("v_pos_stock")
          .select("id, acquisition")
          .in("id", missingDeviceIds);
        if (stockResult.error) throw stockResult.error;
        acquisitionById = new Map(
          (stockResult.data ?? []).filter((row) => row.id).map((row) => [row.id!, row.acquisition] as const),
        );
      }
      if (requestId !== catalogRequestRef.current) return;

      const enrichDevices = (rows: CatalogRow[]): CatalogRow[] =>
        rows.map((row) =>
          row.kind === "device" && row.acquisition === undefined
            ? { ...row, acquisition: acquisitionById.get(row.id ?? "") ?? null }
            : row,
        );
      const nextCatalog = enrichDevices(rawCatalog);
      const nextTop = enrichDevices(rawTop);
      const nextTotal = catalogResult.count ?? nextCatalog.length;
      const activeQueue = readQueue();
      setCatalog(applyQueueToCatalog(nextCatalog, activeQueue));
      setTopProducts(applyQueueToCatalog(nextTop, activeQueue));
      setCatalogTotal(nextTotal);
      writeCachedCatalog({
        page: catalogPage,
        pageSize: catalogPageSize,
        search: deferredCatalogSearch,
        kind: catalogTab,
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
  }

  useEffect(() => {
    Promise.resolve().then(() => loadCatalog());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogPage, catalogPageSize, catalogTab, deferredCatalogSearch]);

  useEffect(() => {
    supabase
      .from("v_pos_topup_carriers")
      .select("*")
      .then(({ data }) => setCarriers(data ?? []));
    Promise.resolve().then(() => loadTopupWallets());

    async function loadTabCounts() {
      const rpcRes = await supabase.rpc("rpc_pos_tab_counts");
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === "object" && !Array.isArray(rpcRes.data)) {
        const data = rpcRes.data as TabCountsPayload;
        const categoryTabs: CatalogTabInfo[] = (Array.isArray(data.categories) ? data.categories : [])
          .filter((c) => typeof c.name === "string" && (c.count ?? 0) > 0)
          .map((c) => ({
            value: `cat:${c.name!}`,
            label: c.name!,
            icon: iconForCategory(c.name!),
            count: c.count,
          }));
        setCatalogTabs([
          { ...BASE_TABS[0], count: data.all ?? 0 },
          { ...BASE_TABS[1], count: data.device ?? 0 },
          ...categoryTabs,
          BASE_TABS[2],
        ]);
        return;
      }
      if (rpcRes.error && rpcRes.error.code !== "PGRST202") return;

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
        .map((c): CatalogTabInfo => ({
          value: `cat:${c.name}`,
          label: c.name,
          icon: iconForCategory(c.name),
          count: counts.get(`cat:${c.name}`),
        }));
      setCatalogTabs([
        { ...BASE_TABS[0], count: rows.data.length },
        { ...BASE_TABS[1], count: counts.get("device") ?? 0 },
        ...categoryTabs,
        BASE_TABS[2],
      ]);
    }
    void loadTabCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onOnline = () => {
      syncQueue();
    };
    window.addEventListener("online", onOnline);
    Promise.resolve().then(() => syncQueue());
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addCatalogItem(item: CatalogRow) {
    if (!item.id) return;
    setLines((prev) => {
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
            id: item.id!,
            name: item.name ?? "",
            unitPrice: item.price ?? 0,
            qty: 1,
            maxQty: item.qty ?? 1,
            discount: 0,
            discountReason: "",
          },
        ];
      }
      if (prev.some((l) => l.kind === "device" && l.id === item.id)) {
        return prev;
      }
      return [
        ...prev,
        {
          uid: crypto.randomUUID(),
          kind: "device",
          id: item.id!,
          name: item.name ?? "",
          unitPrice: item.price ?? 0,
          discount: 0,
          discountReason: "",
        },
      ];
    });
  }

  function handleSelectTopProduct(item: CatalogRow) {
    if (item.kind === "device" && item.acquisition === "sf_credit") {
      setCatalogTab("all");
      setCatalogSearch(item.code ?? item.name ?? "");
      setCatalogPage(1);
      setScanFeedback(`${item.name ?? item.code} เป็นเครื่อง SF+ กรุณาเลือก “ขายสด” หรือ “ผ่อน SF” ที่การ์ด`);
      return;
    }
    if (item.kind === "device" && item.acquisition === undefined && item.id) {
      void (async () => {
        const { data: stock } = await supabase.from("v_pos_stock").select("acquisition").eq("id", item.id!).maybeSingle();
        if (stock?.acquisition === "sf_credit") {
          setCatalogTab("all");
          setCatalogSearch(item.code ?? item.name ?? "");
          setCatalogPage(1);
          setScanFeedback(`${item.name ?? item.code} เป็นเครื่อง SF+ กรุณาเลือก “ขายสด” หรือ “ผ่อน SF” ที่การ์ด`);
          return;
        }
        addCatalogItem({ ...item, acquisition: stock?.acquisition ?? null });
      })();
      return;
    }
    addCatalogItem(item);
  }

  useBarcodeScanner((code) => {
    if (scanBusyRef.current) return;
    scanBusyRef.current = true;
    setScanFeedback(`กำลังค้นหารหัส ${code}`);
    void (async () => {
      try {
        let item = [...catalog, ...topProducts].find((row) => row.code === code);
        if (!item) {
          const { data, error: lookupError } = await supabase
            .from("v_pos_catalog")
            .select("*")
            .eq("code", code)
            .limit(2);
          if (lookupError) throw lookupError;
          if ((data?.length ?? 0) > 1) {
            setScanFeedback(`รหัส ${code} ตรงกับหลายรายการ กรุณาเลือกสินค้าจากรายการ`);
            return;
          }
          item = applyQueueToCatalog((data ?? []) as CatalogRow[], readQueue())[0];
        }

        if (!item?.id) {
          setScanFeedback(`ไม่พบรหัส ${code} หรือสินค้าถูกขายในคิวแล้ว`);
          return;
        }
        if (item.kind === "product" && (item.qty ?? 0) <= 0) {
          setScanFeedback(`${item.name ?? code} สินค้าหมด`);
          return;
        }
        if (item.kind === "device" && item.acquisition === undefined) {
          const { data: stock, error: stockError } = await supabase.from("v_pos_stock").select("acquisition").eq("id", item.id).maybeSingle();
          if (stockError) throw stockError;
          item = { ...item, acquisition: stock?.acquisition ?? null };
        }
        if (item.kind === "device" && item.acquisition === "sf_credit") {
          setCatalogTab("all");
          setCatalogSearch(code);
          setCatalogPage(1);
          setScanFeedback(`${item.name ?? code} เป็นเครื่อง SF+ กรุณาเลือก “ขายสด” หรือ “ผ่อน SF” ที่การ์ด`);
          return;
        }
        const existing = lines.find((line) => line.kind !== "topup" && line.kind === item.kind && line.id === item.id);
        if (existing?.kind === "device" || (existing?.kind === "product" && existing.qty >= existing.maxQty)) {
          setScanFeedback(`${item.name ?? code} อยู่ในตะกร้าครบจำนวนแล้ว`);
          return;
        }
        addCatalogItem(item);
        setScanFeedback(`เพิ่ม ${item.name ?? code} ลงตะกร้าแล้ว`);
      } catch {
        setScanFeedback(`ค้นหารหัส ${code} ไม่สำเร็จ กรุณาลองอีกครั้ง`);
      } finally {
        scanBusyRef.current = false;
      }
    })();
  });

  function addTopup(carrier: Carrier, amount: number) {
    if (!carrier.id) return;
    setLines((prev) => [
      ...prev,
      {
        uid: crypto.randomUUID(),
        kind: "topup",
        carrierId: carrier.id!,
        carrierName: carrier.name ?? "",
        amount,
      },
    ]);
  }

  function updateLine(uid: string, patch: Partial<CartLine>) {
    setLines((prev) =>
      prev.map((l) => (l.uid === uid ? ({ ...l, ...patch } as CartLine) : l)),
    );
  }

  function removeLine(uid: string) {
    setLines((prev) => prev.filter((l) => l.uid !== uid));
  }

  function clearCartImmediate() {
    setLines([]);
    setClientUuid(crypto.randomUUID());
    setError(null);
    setConfirmClearOpen(false);
  }

  function handleClearCartClick() {
    if (lines.length === 0) return;
    if (lines.length >= 2) {
      setConfirmClearOpen(true);
      return;
    }
    clearCartImmediate();
  }

  function handleHoldBill() {
    const next = holdCurrentBill(lines, heldBills);
    if (!next) {
      toast.warning("พักบิลได้สูงสุด 3 บิล");
      return;
    }
    setHeldBills(next);
    setLines([]);
    setClientUuid(crypto.randomUUID());
    setError(null);
    toast.success("พักบิลไว้ชั่วคราวแล้ว");
  }

  function handleResumeBill(id: string) {
    const result = resumeHeldBill(id, lines, heldBills);
    if (!result) return;
    setLines(result.resumedLines);
    setHeldBills(result.nextHeld);
    setClientUuid(crypto.randomUUID());
    setError(null);
    toast.success("เรียกคืนบิลที่พักไว้แล้ว");
  }

  function handleDeleteHeldBill(id: string) {
    setHeldBills(removeHeldBill(id, heldBills));
  }

  async function financeDevice(item: CatalogRow): Promise<string | null> {
    const { error: financeError } = await supabase.rpc("rpc_finance_device", {
      p_device_id: item.id!,
    });
    if (financeError) return toSafeUserError(financeError);
    setLines((prev) => prev.filter((l) => !(l.kind === "device" && l.id === item.id)));
    await loadCatalog();
    return null;
  }

  async function syncQueue(shouldRetryRejected = false) {
    if (syncBusyRef.current || ackBusyRef.current || moneyBusyRef.current) return;
    const stored = readQueue();
    setQueue(stored);

    const pending = stored.filter((s) => shouldRetryRejected || !s.lastError);
    if (pending.length === 0) return;

    syncBusyRef.current = true;
    setIsSyncing(true);
    let latest = readQueue();

    for (const sale of pending) {
      const { error: rpcError } = await sendReceipt(sale.payload as Json);
      if (!rpcError) {
        latest = removeFromQueue(sale.clientUuid);
        continue;
      }
      if (isDefiniteCashError(rpcError)) {
        latest = markFailed(sale.clientUuid, toSafeUserError(rpcError));
        break;
      }
      break;
    }

    setQueue(latest);
    setIsSyncing(false);
    syncBusyRef.current = false;
    void loadCatalog();
    void refreshCashMeta();
  }

  async function submit(input: CheckoutInput) {
    if (!isCashQueueReadable()) {
      setError("อ่านคิวบิลเดิมไม่ได้ กรุณาให้เจ้าของตรวจสอบก่อนรับเงินต่อ");
      return;
    }
    if (ackBusyRef.current || syncBusyRef.current || moneyBusyRef.current) {
      setError("กำลังยืนยันคิวรับเงิน กรุณารอสักครู่แล้วลองใหม่");
      return;
    }
    const itemsNet = lines.reduce((sum, l) => sum + lineTotal(l), 0);
    const netTotal = itemsNet - input.billDiscount;
    if (netTotal < 0) {
      setError("ส่วนลดมากกว่ายอดสินค้า ยอดสุทธิต้องไม่ติดลบ");
      return;
    }
    const hasTopup = lines.some((line) => line.kind === "topup");
    if (!navigator.onLine) {
      setError(RECEIPT_OFFLINE_MESSAGE);
      return;
    }
    setSubmitting(true);
    moneyBusyRef.current = true;
    setError(null);

    const receivingAccount = input.paymentMethod === "transfer" ? (input.receivingAccount.trim() || null) : null;
    const draft = {
      client_uuid: clientUuid,
      sold_at: new Date().toISOString(),
      payment_method: input.paymentMethod,
      receiving_account: receivingAccount,
      bill_discount: input.billDiscount,
      bill_discount_reason: input.billDiscountReason || null,
      note: input.note || null,
      items: lines.map((l) =>
        l.kind === "product"
          ? {
              kind: "product",
              product_id: l.id,
              qty: l.qty,
              unit_price: l.unitPrice,
              item_discount: l.discount,
              item_discount_reason: l.discountReason || null,
            }
          : l.kind === "device"
            ? {
                kind: "device",
                device_unit_id: l.id,
                unit_price: l.unitPrice,
                item_discount: l.discount,
                item_discount_reason: l.discountReason || null,
              }
            : {
                kind: "topup",
                topup_carrier_id: l.carrierId,
                unit_price: l.amount,
              },
      ),
    };

    try {
      await withReceivingMeta(async (meta) => {
        const payload = prepareReceipt(draft, meta);
        const { error: receiptError } = await sendReceipt(payload, meta);

        if (receiptError && isDefiniteCashError(receiptError)) {
          setError(toSafeUserError(receiptError));
          return;
        }
        if (receiptError) {
          if (hasTopup) {
            setError("ยังยืนยันยอดวอลเล็ตไม่ได้ กรุณาตรวจการเชื่อมต่อแล้วลองปิดบิลเดิมอีกครั้ง");
            return;
          }
          setError("ยังยืนยันผลบิลไม่ได้ กรุณาตรวจการเชื่อมต่อแล้วลองยืนยันบิลเดิมอีกครั้ง ไม่ต้องรับเงินซ้ำ");
          return;
        }
        const payLabel = input.paymentMethod === "cash"
          ? "เงินสด"
          : receivingAccount === "ไทยช่วยไทย"
            ? "ไทยช่วยไทย"
            : "โอน";
        toast.success(`ปิดบิลสำเร็จ ฿${netTotal.toLocaleString("th-TH")} · ${payLabel}`);
        setLines([]);
        setClientUuid(crypto.randomUUID());
        setIsCartOpen(false);
        void loadCatalog();
        if (hasTopup) void loadTopupWallets();
        void refreshCashMeta();
      });
    } catch (failure) {
      setError(toSafeUserError(failure, "ตรวจสถานะเงินสดไม่สำเร็จ"));
    } finally {
      setSubmitting(false);
      moneyBusyRef.current = false;
    }
    if (navigator.onLine) void syncQueue();
  }

  async function confirmRemoveQueuedSale() {
    if (!pendingRemoveUuid) return;
    if (!isCashQueueReadable()) {
      setError("อ่านคิวบิลเดิมไม่ได้ ยังลบบิลค้างไม่ได้");
      return;
    }
    let meta;
    try {
      meta = await cashMeta();
    } catch {
      setError("ตรวจสถานะเงินสดไม่ได้ ยังลบบิลค้างไม่ได้");
      return;
    }
    if (meta.epoch) {
      setError("ต้องให้เจ้าของตรวจสอบบิลค้าง ห้ามลบบิลเพื่อยืนยันคิวรับเงิน");
      setPendingRemoveUuid(null);
      return;
    }
    const nextQueue = removeFromQueue(pendingRemoveUuid);
    setPendingRemoveUuid(null);
    setQueue(nextQueue);
    void loadCatalog();
  }

  const isPaused = cashBook ? isReceivingLocallyPaused(cashBook) : false;
  const isOtherDevice = Boolean(cashBook?.epoch && cashBook.receivingDevice !== deviceId);
  const cashError = cashActionError ?? cashMetaError;
  const billCount = lines.length;
  const billItemsTotal = lines.reduce((sum, l) => sum + lineTotal(l), 0);

  const cart = (compact: boolean) => (
    <Cart
      key={clientUuid}
      lines={lines}
      heldBills={heldBills}
      onUpdateLine={updateLine}
      onRemoveLine={removeLine}
      onClearCart={handleClearCartClick}
      onHoldBill={handleHoldBill}
      onResumeBill={handleResumeBill}
      onDeleteHeldBill={handleDeleteHeldBill}
      onSubmit={submit}
      submitting={submitting}
      error={error}
      compact={compact}
      actionsRef={cartActionsRef}
    />
  );

  return (
    <main data-page="pos" className="flex min-h-0 flex-1 flex-col gap-3 pb-28 lg:h-[calc(100dvh-2rem)] lg:overflow-hidden lg:pb-0">
      <div className="mx-4 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-card px-4 py-2.5 shadow-card lg:mx-0 lg:mt-0">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${isOtherDevice || isPaused ? "bg-warning" : "bg-success"}`} />
        <p className="min-w-0 flex-1 text-sm text-foreground" data-testid="cash-pos-device">
          เครื่องรับเงิน: {deviceId || "กำลังตรวจสอบ"} · คิวค้าง {queue.length} บิล · ออกบิลเมื่อเชื่อมต่อระบบเท่านั้น
          {cashBook?.epoch && ` · ${isPaused ? cashBook.isReceivingPaused && cashBook.ackVersion === cashBook.version ? "หยุดรับเงินและยืนยันยอดล่าสุดแล้ว" : "หยุดรับเงินในเครื่อง รอยืนยันยอดล่าสุด" : "กำลังรับเงิน"}`}
          {isOtherDevice && " · เครื่องนี้ไม่ใช่เครื่องรับเงินหลัก"}
        </p>
        {cashBook?.epoch && cashBook.receivingDevice === deviceId && (
          <div className="hidden gap-2 lg:flex">
            <button type="button" data-testid="cash-pos-pause" disabled={isChangingReceiving || submitting || isSyncing} onClick={() => void changeReceiving(true)} className="h-10 rounded-full border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-50">
              {isPaused ? "ยืนยันหยุดและยอดล่าสุด" : "หยุดรับเงินเพื่อปิดยอด/ส่งมอบ"}
            </button>
            {isPaused && (
              <button type="button" data-testid="cash-pos-resume" disabled={isChangingReceiving || submitting || isSyncing} onClick={() => void changeReceiving(false)} className="h-10 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/85 disabled:opacity-50">
                กลับมารับเงิน
              </button>
            )}
          </div>
        )}
      </div>
      {cashError && <p role="alert" className="mx-4 rounded-xl bg-danger-bg p-3 text-sm text-danger lg:mx-0">{cashError}</p>}
      <div className="flex flex-col gap-3 px-4 empty:hidden lg:px-0">
        <OpeningCoveredQueue
          queue={queue}
          epoch={cashBook?.epoch ?? null}
          onBusyChange={(isBusy) => { moneyBusyRef.current = isBusy; }}
          onCovered={(id) => { setQueue(removeFromQueue(id)); clearReceipt(id); void loadCatalog(); }}
        />
        <QueueBanner
          queue={queue}
          isSyncing={isSyncing}
          onSync={() => syncQueue(true)}
          onRemove={cashBook && !cashBook.epoch ? setPendingRemoveUuid : undefined}
        />
      </div>
      <ConfirmDialog
        open={pendingRemoveUuid !== null}
        title="ลบบิลค้างนี้ทิ้ง?"
        confirmLabel="ลบบิลทิ้ง"
        confirmTestId="queue-remove-confirm"
        onClose={() => setPendingRemoveUuid(null)}
        onConfirm={() => void confirmRemoveQueuedSale()}
      >
        <p className="text-sm text-foreground">ต้องการลบบิลค้างที่มีปัญหานี้ออกจากคิวใช่หรือไม่?</p>
        <p className="text-sm text-muted-foreground">บิลที่ลบจะไม่ถูกส่งเข้าระบบและกู้คืนไม่ได้</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmClearOpen}
        title="ล้างตะกร้าทั้งหมด?"
        confirmLabel="ล้างตะกร้า"
        confirmTestId="clear-cart-confirm"
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={clearCartImmediate}
      >
        <p className="text-sm text-foreground">ต้องการลบทั้ง {lines.length} รายการออกจากบิลปัจจุบันใช่หรือไม่?</p>
      </ConfirmDialog>
      {scanFeedback && (
        <div role="status" data-testid="scan-feedback" className="mx-4 flex items-center justify-between gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm text-foreground lg:mx-0">
          <span>{scanFeedback}</span>
          <button
            type="button"
            onClick={() => setScanFeedback(null)}
            aria-label="ปิดข้อความ"
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      <div className="flex min-h-0 flex-1 gap-4">
        <Catalog
          catalog={catalog}
          topProducts={topProducts}
          carriers={carriers}
          walletByCarrierId={walletByCarrierId}
          onAddCatalog={addCatalogItem}
          onSelectTopProduct={handleSelectTopProduct}
          onAddTopup={addTopup}
          onFinanceDevice={financeDevice}
          canFinance={isLarge}
          search={catalogSearch}
          searchInputRef={searchInputRef}
          onSearchChange={(value) => {
            setCatalogSearch(value);
            setCatalogPage(1);
            if (catalogTab === "topup") setCatalogTab("all");
          }}
          tabs={catalogTabs}
          tab={catalogTab}
          onTabChange={(value) => {
            setCatalogTab(value);
            setCatalogPage(1);
          }}
          page={catalogPage}
          pageSize={catalogPageSize}
          total={catalogTotal}
          isLoading={catalogLoading}
          catalogError={catalogError}
          onRetry={() => void loadCatalog()}
          onPageChange={setCatalogPage}
          onPageSizeChange={(value) => {
            setCatalogPageSize(value);
            setCatalogPage(1);
          }}
        />
        {isLarge && (
          <aside aria-label="บิลปัจจุบัน" className="w-[22rem] shrink-0 overflow-hidden rounded-xl bg-card shadow-card xl:w-[25rem]">
            {cart(false)}
          </aside>
        )}
      </div>

      {/* Below lg (ADR 0033 decision 7): the catalogue fills the screen, and the bill opens as a sheet. */}
      {!isLarge && (
        <>
          <div className="fixed inset-x-0 bottom-0 z-30 bg-card px-4 pt-3 shadow-[0_-4px_16px_rgb(16_24_40/0.08)]" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              data-testid="mobile-cart-open"
              className="flex h-14 w-full items-center justify-between rounded-full bg-primary px-6 text-base font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>ดูบิล · {billCount} รายการ</span>
              <span className="font-mono">฿{billItemsTotal.toLocaleString("th-TH")}</span>
            </button>
          </div>
          <Sheet open={isCartOpen} onOpenChange={setIsCartOpen}>
            <SheetContent side="bottom" className="h-[92dvh] gap-0 rounded-t-xl p-0">
              <SheetTitle className="sr-only">บิลปัจจุบัน</SheetTitle>
              <SheetDescription className="sr-only">รายการในบิล วิธีชำระเงิน และปุ่มปิดบิล</SheetDescription>
              {cart(true)}
            </SheetContent>
          </Sheet>
        </>
      )}
    </main>
  );
}
