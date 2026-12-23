"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useSession } from "@/lib/auth/SessionProvider";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { SegmentedTabs, type SegmentedTabItem } from "@/app/_components/ui";
import { toSafeUserError } from "@/lib/errors";
import { orIlike, pageRange } from "@/lib/supabase/pagination";
import type { Tables } from "@/lib/types/database";
import { PendingList } from "./PendingList";
import { ReceiptsList } from "./ReceiptsList";
import { useSfCommissions } from "./useSfCommissions";
import { useSfDue } from "./useSfDue";
import { SfDueList } from "./SfDueList";
import { SfIntakeDialog, type SfDialogMode } from "./SfIntakeDialog";
import { todayInBangkok, formatDate } from "./utils";

type PendingRow = Tables<"v_sf_pending">;
type ReceiptRow = Tables<"v_sf_receipts">;
type SubTab = "due" | "pending" | "receipts";

// SF+ tab of the merged consignment page. The CTA (รับบิล SF) lives in the page header.
export function SfPlusTab({
  isCreateOpen,
  onCreateClose,
  onCountsChanged,
}: {
  isCreateOpen: boolean;
  onCreateClose: () => void;
  onCountsChanged?: () => Promise<void>;
}) {
  const supabase = createClient();
  const { role } = useSession();
  const isOwner = role === "owner";

  const [tab, setTab] = useState<SubTab>("due");
  const [editId, setEditId] = useState<string | null>(null);
  const [highlightOrderNo, setHighlightOrderNo] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [pendingSearch, setPendingSearch] = useState("");
  const deferredPendingSearch = useDeferredValue(pendingSearch);
  const [pendingPage, setPendingPage] = useState(1);
  const [pendingPageSize, setPendingPageSize] = useState(20);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [receiptsSearch, setReceiptsSearch] = useState("");
  const deferredReceiptsSearch = useDeferredValue(receiptsSearch);
  const [receiptsPage, setReceiptsPage] = useState(1);
  const [receiptsPageSize, setReceiptsPageSize] = useState(20);
  const [receiptsTotal, setReceiptsTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const fetchData = async () => {
    const requestId = ++requestRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const pendingRange = pageRange(pendingPage, pendingPageSize);
      const receiptsRange = pageRange(receiptsPage, receiptsPageSize);
      let pendingQuery = supabase.from("v_sf_pending").select("*", { count: "exact" });
      const pendingFilter = orIlike(["imei", "model_name"], deferredPendingSearch);
      if (pendingFilter) pendingQuery = pendingQuery.or(pendingFilter);
      let receiptsQuery = supabase.from("v_sf_receipts").select("*", { count: "exact" });
      const receiptsFilter = orIlike(["imei", "model_name"], deferredReceiptsSearch);
      if (receiptsFilter) receiptsQuery = receiptsQuery.or(receiptsFilter);

      const [rPending, rReceipts] = await Promise.all([
        pendingQuery.order("financed_at", { ascending: false }).order("device_unit_id", { ascending: true }).range(pendingRange.from, pendingRange.to),
        receiptsQuery.order("received_on", { ascending: false }).order("recorded_at", { ascending: false }).order("id", { ascending: false }).range(receiptsRange.from, receiptsRange.to),
      ]);
      if (rPending.error) throw rPending.error;
      if (rReceipts.error) throw rReceipts.error;
      if (requestId !== requestRef.current) return;

      const nextPending = rPending.data ?? [];
      const nextReceipts = rReceipts.data ?? [];
      const nextPendingTotal = rPending.count ?? nextPending.length;
      const nextReceiptsTotal = rReceipts.count ?? nextReceipts.length;
      if (nextPending.length === 0 && nextPendingTotal > 0 && pendingPage > 1) setPendingPage((c) => Math.max(1, c - 1));
      else setPending(nextPending);
      if (nextReceipts.length === 0 && nextReceiptsTotal > 0 && receiptsPage > 1) setReceiptsPage((c) => Math.max(1, c - 1));
      else setReceipts(nextReceipts);
      setPendingTotal(nextPendingTotal);
      setReceiptsTotal(nextReceiptsTotal);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(toSafeUserError(err));
    } finally {
      if (requestId === requestRef.current) setIsLoading(false);
    }
  };

  const refreshAll = async () => {
    await fetchData();
    await onCountsChanged?.();
  };

  const commissions = useSfCommissions(refreshAll);
  const due = useSfDue(refreshAll);

  useEffect(() => {
    Promise.resolve().then(() => fetchData());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPage, pendingPageSize, deferredPendingSearch, receiptsPage, receiptsPageSize, deferredReceiptsSearch]);

  useEffect(() => {
    Promise.resolve().then(() => due.loadDueList());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nDue = due.dueList.filter((o) => (o.unfinanced_count ?? 0) > 0).length;
  const editOrder = editId ? due.dueList.find((o) => o.sf_order_id === editId) : undefined;
  const dialogMode: SfDialogMode | null = isCreateOpen
    ? { type: "create" }
    : editOrder && due.devicesByOrder[editOrder.sf_order_id!]
      ? { type: "edit", order: editOrder, devices: due.devicesByOrder[editOrder.sf_order_id!] }
      : null;

  function openEdit(orderId: string) {
    setEditId(orderId);
    if (!due.devicesByOrder[orderId]) void due.loadDevicesForOrder(orderId);
  }

  async function onCreate(payload: Parameters<typeof due.createOrder>[0]) {
    const ok = await due.createOrder(payload);
    if (ok) {
      setTab("due");
      setHighlightOrderNo(payload.order_no);
    }
    return ok;
  }

  const subTabs: SegmentedTabItem<SubTab>[] = [
    { value: "due", label: "บิลค้าง", badge: nDue, testId: "sf-tab-due" },
    { value: "pending", label: "รอค่าคอม", badge: pendingTotal, testId: "sf-tab-pending" },
    { value: "receipts", label: "ยืนยันแล้ว", badge: receiptsTotal, testId: "sf-tab-receipts" },
  ];

  return (
    <>
      <SegmentedTabs
        items={subTabs}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setHighlightOrderNo(null);
        }}
        size="sm"
        ariaLabel="หมวดย่อย SF+"
      />

      {error && <ErrorPanel message={error} onRetry={() => void fetchData()} />}
      {(isLoading || due.isLoading) && tab !== "due" && <SkeletonRows cols={5} />}

      {tab === "due" &&
        (due.isLoading && due.dueList.length === 0 ? (
          <SkeletonRows cols={5} />
        ) : (
          <>
            {due.error && (
              <ErrorPanel message={due.error} onRetry={() => { due.setError(null); void due.loadDueList(); }} />
            )}
            <SfDueList dueList={due.dueList} highlightOrderNo={highlightOrderNo} onEdit={openEdit} deleteOrder={due.deleteOrder} />
          </>
        ))}

      {tab === "pending" && (
        <PendingList
          pending={pending}
          search={pendingSearch}
          onSearchChange={(value) => { setPendingSearch(value); setPendingPage(1); }}
          page={pendingPage}
          pageSize={pendingPageSize}
          total={pendingTotal}
          isLoading={isLoading}
          onPageChange={setPendingPage}
          onPageSizeChange={(value) => { setPendingPageSize(value); setPendingPage(1); }}
          recordingId={commissions.recordingId}
          recordAmount={commissions.recordAmount}
          recordDate={commissions.recordDate}
          recordSubmitting={commissions.recordSubmitting}
          recordError={commissions.recordError}
          onOpen={(id) => { commissions.setRecordingId(id); commissions.setRecordAmount(""); commissions.setRecordDate(todayInBangkok()); commissions.setRecordError(null); }}
          onCancel={() => { commissions.setRecordingId(null); commissions.setRecordError(null); }}
          onAmountChange={commissions.setRecordAmount}
          onDateChange={commissions.setRecordDate}
          onSubmit={commissions.handleRecord}
          formatDate={formatDate}
          todayInBangkok={todayInBangkok}
        />
      )}

      {tab === "receipts" && (
        <ReceiptsList
          receipts={receipts}
          search={receiptsSearch}
          onSearchChange={(value) => { setReceiptsSearch(value); setReceiptsPage(1); }}
          page={receiptsPage}
          pageSize={receiptsPageSize}
          total={receiptsTotal}
          isLoading={isLoading}
          onPageChange={setReceiptsPage}
          onPageSizeChange={(value) => { setReceiptsPageSize(value); setReceiptsPage(1); }}
          isOwner={isOwner}
          correctingId={commissions.correctingId}
          correctAmount={commissions.correctAmount}
          correctDate={commissions.correctDate}
          correctReason={commissions.correctReason}
          correctSubmitting={commissions.correctSubmitting}
          correctError={commissions.correctError}
          onOpen={(r) => { commissions.setCorrectingId(r.device_unit_id ?? null); commissions.setCorrectAmount(String(r.amount ?? "")); commissions.setCorrectDate(r.received_on ?? todayInBangkok()); commissions.setCorrectReason(""); commissions.setCorrectError(null); }}
          onCancel={() => { commissions.setCorrectingId(null); commissions.setCorrectError(null); }}
          onAmountChange={commissions.setCorrectAmount}
          onDateChange={commissions.setCorrectDate}
          onReasonChange={commissions.setCorrectReason}
          onSubmit={commissions.handleCorrect}
          formatDate={formatDate}
          todayInBangkok={todayInBangkok}
        />
      )}

      {dialogMode && (
        <SfIntakeDialog
          key={dialogMode.type + (editId ?? "")}
          mode={dialogMode}
          onClose={() => { onCreateClose(); setEditId(null); }}
          onCreate={onCreate}
          onEdit={due.saveOrder}
        />
      )}
    </>
  );
}
