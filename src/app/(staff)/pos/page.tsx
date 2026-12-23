"use client";

import { useCallback, useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { InlineAlert } from "@/app/_components/ui";
import { useSession } from "@/lib/auth/SessionProvider";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { Cart } from "./Cart";
import { Catalog, type CatalogTab } from "./Catalog";
import { addHeldBill, readHeldBills, removeHeldBill, type HeldBill } from "./holdBills";
import { appendCatalogLine, lookupScannedItem, resolveDeviceAcquisition } from "./posCartActions";
import { runPosCheckout } from "./posCheckout";
import { PosQueueDrawer } from "./PosQueueDrawer";
import { PosStatusBar } from "./PosStatusBar";
import { SfChoiceModal } from "./SfChoiceModal";
import {
  INITIAL_CART_DRAFT,
  type Carrier,
  type CartDraft,
  type CartLine,
  type CatalogRow,
} from "./types";
import { useBarcodeScanner } from "./useBarcodeScanner";
import { usePosCashQueue } from "./usePosCashQueue";
import { usePosCatalog } from "./usePosCatalog";
import { usePosShortcuts } from "./usePosShortcuts";

export default function PosPage() {
  const supabase = createClient();
  const { role } = useSession();
  const isOwner = role === "owner";

  const [catalogSearch, setCatalogSearch] = useState("");
  const deferredCatalogSearch = useDeferredValue(catalogSearch);
  const [catalogTab, setCatalogTab] = useState<CatalogTab>("all");
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogPageSize, setCatalogPageSize] = useState(24);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [draft, setDraft] = useState<CartDraft>(INITIAL_CART_DRAFT);
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [clientUuid, setClientUuid] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [sfChoiceItem, setSfChoiceItem] = useState<CatalogRow | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scanBusyRef = useRef(false);
  const moneyBusyRef = useRef(false);
  const clientUuidRef = useRef(clientUuid);
  useEffect(() => { clientUuidRef.current = clientUuid; }, [clientUuid]);

  const {
    catalog, topProducts, catalogTabs, catalogTotal, catalogLoading, catalogError,
    carriers, wallets, loadCatalog, loadWallets,
  } = usePosCatalog({
    page: catalogPage, pageSize: catalogPageSize, tab: catalogTab, deferredSearch: deferredCatalogSearch,
  });

  const resetCart = useCallback(() => {
    setLines([]);
    setDraft(INITIAL_CART_DRAFT);
    setClientUuid(crypto.randomUUID());
  }, []);

  const cashQueue = usePosCashQueue({
    moneyBusyRef,
    clientUuidRef,
    onSaleResolved: resetCart,
    onReloadCatalog: () => void loadCatalog(),
    onReloadWallets: () => void loadWallets(),
    onCheckoutError: setError,
  });

  useEffect(() => { Promise.resolve().then(() => setHeldBills(readHeldBills())); }, []);

  useEffect(() => {
    if (!scanFeedback) return;
    const timer = window.setTimeout(() => setScanFeedback(null), 4000);
    return () => window.clearTimeout(timer);
  }, [scanFeedback]);

  useEffect(() => {
    if (lines.length === 0) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [lines.length]);

  const addCatalogItemDirect = (item: CatalogRow) => setLines((prev) => appendCatalogLine(prev, item));

  async function selectCatalogItemWithSfGuard(item: CatalogRow) {
    if (!item.id) return;
    const resolved = await resolveDeviceAcquisition(supabase, item);
    if (resolved.kind === "device" && resolved.acquisition === "sf_credit") {
      setSfChoiceItem(resolved);
      return;
    }
    addCatalogItemDirect(resolved);
  }

  useBarcodeScanner((code) => {
    if (scanBusyRef.current) return;
    scanBusyRef.current = true;
    setScanFeedback(`กำลังค้นหารหัส ${code}`);
    void (async () => {
      try {
        const result = await lookupScannedItem({ supabase, code, catalog, topProducts, lines });
        if (result.kind === "sf_choice") setSfChoiceItem(result.item);
        else if (result.kind === "add") addCatalogItemDirect(result.item);
        setScanFeedback(result.feedback);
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
      { uid: crypto.randomUUID(), kind: "topup", carrierId: carrier.id!, carrierName: carrier.name ?? "", amount },
    ]);
  }

  async function financeDevice(item: CatalogRow): Promise<string | null> {
    const { error: rpcError } = await supabase.rpc("rpc_finance_device", { p_device_id: item.id! });
    if (rpcError) return toSafeUserError(rpcError);
    toast.success(`บันทึกผ่อน SF (${item.name ?? "เครื่อง"}) แล้ว`);
    await loadCatalog();
    return null;
  }

  async function submitCheckout() {
    if (lines.length === 0 || submitting) return;
    setSubmitting(true);
    moneyBusyRef.current = true;
    setError(null);
    try {
      await runPosCheckout({
        lines,
        draft,
        clientUuid,
        isBusy: cashQueue.ackBusyRef.current || cashQueue.syncBusyRef.current,
        onMetaUpdated: cashQueue.setCashMeta,
        onSuccess: (hasTopup) => {
          resetCart();
          void loadCatalog();
          if (hasTopup) void loadWallets();
        },
        onError: setError,
      });
    } finally {
      setSubmitting(false);
      moneyBusyRef.current = false;
    }
    if (navigator.onLine) void cashQueue.syncQueue();
  }

  usePosShortcuts({
    onFocusSearch: () => searchInputRef.current?.focus(),
    onClearSearch: () => { if (catalogSearch) { setCatalogSearch(""); setCatalogPage(1); } },
    onTogglePayment: () =>
      setDraft((prev) =>
        prev.paymentMethod === "cash"
          ? { ...prev, paymentMethod: "transfer", receivingAccount: "" }
          : { ...prev, paymentMethod: "cash", receivingAccount: "" },
      ),
    onSubmitCheckout: () => void submitCheckout(),
  });

  return (
    <main data-page="pos" className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background lg:h-dvh">
      <PosStatusBar
        cashMeta={cashQueue.cashMeta}
        deviceId={cashQueue.deviceId}
        queue={cashQueue.queue}
        isSyncing={cashQueue.isSyncing}
        isChangingReceiving={cashQueue.isChangingReceiving}
        submitting={submitting}
        queueOpen={cashQueue.queueOpen}
        onToggleQueue={() => cashQueue.setQueueOpen((open) => !open)}
        onChangeReceiving={(shouldPause) => void cashQueue.changeReceiving(shouldPause)}
      />

      {cashQueue.cashError && (
        <div className="border-b border-border-subtle px-4 py-2">
          <InlineAlert tone="danger" onDismiss={() => cashQueue.setCashError(null)}>
            {cashQueue.cashError}
          </InlineAlert>
        </div>
      )}

      <PosQueueDrawer
        queueOpen={cashQueue.queueOpen}
        queue={cashQueue.queue}
        cashMeta={cashQueue.cashMeta}
        isOwner={isOwner}
        isSyncing={cashQueue.isSyncing}
        pendingRemoveUuid={cashQueue.pendingRemoveUuid}
        onBusyChange={(isBusy) => { moneyBusyRef.current = isBusy; }}
        onCovered={cashQueue.handleCoveredSale}
        onSync={() => void cashQueue.syncQueue(true)}
        onRequestRemove={cashQueue.setPendingRemoveUuid}
        onCloseRemove={() => cashQueue.setPendingRemoveUuid(null)}
        onConfirmRemove={() => void cashQueue.confirmRemoveQueuedSale()}
      />

      {scanFeedback && (
        <div className="border-b border-border-subtle px-4 py-2">
          <InlineAlert tone="info" testId="scan-feedback" onDismiss={() => setScanFeedback(null)}>
            {scanFeedback}
          </InlineAlert>
        </div>
      )}

      <div className="flex flex-1 items-center justify-center px-8 py-16 text-center lg:hidden">
        <div className="max-w-sm">
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-ink">หน้าขายต้องใช้จอกว้างขึ้น</h1>
          <p className="mt-2 text-sm leading-6 text-ink-muted">กรุณาเปิดด้วยแท็บเล็ตหรือคอมพิวเตอร์</p>
        </div>
      </div>

      <div className="hidden min-h-0 flex-1 lg:flex">
        <Catalog
          catalog={catalog}
          topProducts={topProducts}
          carriers={carriers}
          wallets={wallets}
          searchInputRef={searchInputRef}
          onSelectCatalog={(item) => void selectCatalogItemWithSfGuard(item)}
          onAddCatalogDirect={addCatalogItemDirect}
          onAddTopup={addTopup}
          onFinanceDevice={financeDevice}
          search={catalogSearch}
          onSearchChange={(value) => {
            setCatalogSearch(value);
            setCatalogPage(1);
            if (catalogTab === "topup" && value) setCatalogTab("all");
          }}
          tabs={catalogTabs}
          tab={catalogTab}
          onTabChange={(value) => { setCatalogTab(value); setCatalogPage(1); }}
          page={catalogPage}
          pageSize={catalogPageSize}
          total={catalogTotal}
          isLoading={catalogLoading}
          catalogError={catalogError}
          onRetry={() => void loadCatalog()}
          onPageChange={setCatalogPage}
          onPageSizeChange={(value) => { setCatalogPageSize(value); setCatalogPage(1); }}
        />
        <Cart
          lines={lines}
          draft={draft}
          heldBills={heldBills}
          onDraftChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          onUpdateLine={(uid, patch) =>
            setLines((prev) => prev.map((l) => (l.uid === uid ? ({ ...l, ...patch } as CartLine) : l)))
          }
          onRemoveLine={(uid) => setLines((prev) => prev.filter((l) => l.uid !== uid))}
          onClearCart={() => { setLines([]); setDraft(INITIAL_CART_DRAFT); setError(null); }}
          onHoldBill={() => {
            if (lines.length === 0) return;
            setHeldBills(addHeldBill(lines, draft));
            resetCart();
            setError(null);
            toast.success("พักบิลไว้แล้ว");
          }}
          onResumeBill={(id) => {
            const target = heldBills.find((b) => b.id === id);
            if (!target) return;
            let nextHeld = removeHeldBill(id);
            if (lines.length > 0) nextHeld = addHeldBill(lines, draft);
            setHeldBills(nextHeld);
            setLines(target.lines);
            setDraft(target.draft);
            setClientUuid(crypto.randomUUID());
            setError(null);
          }}
          onDeleteHeldBill={(id) => setHeldBills(removeHeldBill(id))}
          onSubmit={() => void submitCheckout()}
          submitting={submitting}
          error={error}
        />
      </div>

      <SfChoiceModal item={sfChoiceItem} onClose={() => setSfChoiceItem(null)} onSellCash={addCatalogItemDirect} onFinance={financeDevice} />
    </main>
  );
}
