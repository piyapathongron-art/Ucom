"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { PageFrame } from "@/app/_components/PageFrame";
import { PaginationControls } from "@/app/_components/PaginationControls";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { cashWrite } from "@/lib/cash/client";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { escapedSearchTerm, pageRange } from "@/lib/supabase/pagination";
import { fmtMoney, formatDate } from "../sf-commissions/utils";
import { PurchaseBillDialog, type PurchaseBill, type PurchaseLine } from "./PurchaseBillDialog";
import { SupplierAccounts } from "./SupplierAccounts";

const PAGE_SIZE = 25;
const TABS = [{ key: "bills", label: "บิลซื้อเข้า" }, { key: "accounts", label: "ยอดค้างร้าน" }] as const;
export type PurchasesTabKey = (typeof TABS)[number]["key"];

// Bills the shop buys stock on (ADR 0037). Staff receive them; only the owner edits or cancels.
export default function PurchasesClient({ initialTab }: { initialTab: PurchasesTabKey }) {
  const supabase = createClient();
  const [tab, setTab] = useState<PurchasesTabKey>(initialTab);
  const [bills, setBills] = useState<PurchaseBill[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [dialog, setDialog] = useState<{ bill: PurchaseBill | null; lines: PurchaseLine[] } | null>(null);
  const [cancelling, setCancelling] = useState<PurchaseBill | null>(null);
  const [reason, setReason] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase.from("profiles").select("role").eq("id", auth.user.id).single();
      setIsOwner(data?.role === "owner");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const requestId = ++requestRef.current;
    void (async () => {
      const { from, to } = pageRange(page, PAGE_SIZE);
      let query = supabase.from("v_purchase_bills").select("*", { count: "exact" });
      if (deferredSearch.trim()) query = query.ilike("search_text", `%${escapedSearchTerm(deferredSearch)}%`);
      const result = await query.order("bill_date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to);
      if (requestId !== requestRef.current) return;
      setIsLoading(false);
      if (result.error) return setError(toSafeUserError(result.error, "โหลดบิลซื้อเข้าไม่สำเร็จ"));
      setError(null);
      setBills(result.data);
      setTotal(result.count ?? 0);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, deferredSearch, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  async function open(bill: PurchaseBill) {
    const { data, error: loadError } = await supabase.from("v_purchase_bill_lines").select("*").eq("bill_id", bill.id!).order("position");
    if (loadError) return void toast.error(toSafeUserError(loadError, "เปิดบิลไม่สำเร็จ"), { duration: Infinity });
    setDialog({ bill, lines: data });
  }

  async function cancelBill() {
    if (!cancelling) return;
    setIsBusy(true);
    setCancelError(null);
    const id = cancelling.id!;
    const { data: seller, error: sellerError } = await supabase.from("v_suppliers").select("type").eq("id", cancelling.supplier_id!).single();
    if (sellerError) { setIsBusy(false); return setCancelError(toSafeUserError(sellerError, "ยกเลิกบิลไม่สำเร็จ กรุณาลองใหม่")); }
    // A walk-in seller was paid in the same save, so the money comes back with the bill, through the cash book.
    const direct = () => supabase.rpc("rpc_cancel_purchase_bill", { p_id: id, p_reason: reason });
    const { error: rpcError } = seller.type === "person"
      ? await cashWrite(`supplier_cancel:${id}`, "supplier_cancel", { id, reason: reason.trim() }, direct)
      : await direct();
    setIsBusy(false);
    if (rpcError) return setCancelError(toSafeUserError(rpcError, "ยกเลิกบิลไม่สำเร็จ กรุณารีเฟรชแล้วตรวจอีกครั้ง"));
    toast.success("ยกเลิกบิลแล้ว สต็อกกลับเป็นเหมือนก่อนรับบิล");
    setCancelling(null);
    reload();
  }

  const contents = (bill: PurchaseBill) =>
    [bill.device_count ? `${bill.device_count} เครื่อง` : "", bill.product_qty ? `อุปกรณ์ ${bill.product_qty} ชิ้น` : ""].filter(Boolean).join(" · ");
  const cancelledChip = <span className="ml-2 rounded-full bg-danger-bg px-2 py-0.5 text-xs font-semibold text-danger">ยกเลิกแล้ว</span>;
  const actions = (bill: PurchaseBill) => (
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" onClick={() => void open(bill)} data-testid={`purchase-open-${bill.bill_no ?? bill.id}`} className="ucom-secondary min-h-10 px-4 text-sm">
        {isOwner && !bill.cancelled_at ? "ดู / แก้ไข" : "ดู"}
      </button>
      {isOwner && !bill.cancelled_at && (
        <button type="button" onClick={() => { setReason(""); setCancelError(null); setCancelling(bill); }} data-testid={`purchase-cancel-${bill.bill_no ?? bill.id}`} className="ucom-danger min-h-10 px-4 text-sm">ยกเลิกบิล</button>
      )}
    </div>
  );

  return (
    <PageFrame
      page="purchases"
      title="บิลซื้อเข้า"
      description="ของที่ซื้อจากร้านอื่นมาขาย ทั้งเครื่องและอุปกรณ์ — บิล SF อยู่ที่หน้าฝากขาย & SF+"
      dataLoading={isLoading}
      actions={<button type="button" onClick={() => setDialog({ bill: null, lines: [] })} data-testid="purchase-create" className="ucom-primary min-h-12 px-6">+ รับบิลซื้อเข้า</button>}
    >
      {isOwner && <div role="tablist" aria-label="ประเภท" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-card p-1 shadow-card">
        {TABS.map((t) => (
          <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} data-testid={`purchases-tab-${t.key}`} onClick={() => setTab(t.key)}
            className={`h-11 shrink-0 rounded-full px-5 text-sm font-semibold ${tab === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{t.label}</button>
        ))}
      </div>}
      {isOwner && tab === "accounts" ? <SupplierAccounts key={reloadKey} /> : <>
      <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="ค้นหาร้าน เลขที่บิล IMEI หรือชื่อสินค้า" aria-label="ค้นหาบิลซื้อเข้า" data-testid="purchase-search" className="ucom-field h-12 w-full px-4 text-base md:max-w-md" />
      {error ? <ErrorPanel message={error} onRetry={reload} />
        : isLoading ? <SkeletonRows cols={6} />
        : bills.length === 0 ? (deferredSearch.trim()
          ? <EmptyState title="ไม่พบบิลที่ค้นหา" onClearFilter={() => setSearch("")} />
          : <EmptyState title="ยังไม่มีบิลซื้อเข้า" hint="กด “รับบิลซื้อเข้า” เมื่อได้ของพร้อมบิลจากร้านที่ซื้อ" />)
        : <>
          <div className="ucom-table-wrap hidden md:block">
            <table className="ucom-table">
              <thead><tr><th scope="col">วันที่</th><th scope="col">ร้านที่ซื้อ</th><th scope="col">เลขที่บิล</th><th scope="col">ของในบิล</th><th scope="col" className="text-right">ยอดบิล</th><th scope="col"><span className="sr-only">จัดการ</span></th></tr></thead>
              <tbody>
                {bills.map((bill) => (
                  <tr key={bill.id} className={bill.cancelled_at ? "opacity-70" : undefined}>
                    <td className="text-sm text-muted-foreground">{formatDate(bill.bill_date)}</td>
                    <td className="text-sm font-semibold">{bill.supplier_name}{bill.cancelled_at && cancelledChip}</td>
                    <td className="text-sm">{bill.bill_no ?? "-"}</td>
                    <td className="text-sm">{contents(bill)}</td>
                    <td className="text-right text-sm font-semibold tabular-nums">฿{fmtMoney(bill.total ?? 0)}</td>
                    <td>{actions(bill)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {bills.map((bill) => (
              <li key={bill.id} className="ucom-surface space-y-2 p-4">
                <div className="flex justify-between gap-3">
                  <p className="font-semibold">{bill.supplier_name}{bill.cancelled_at && cancelledChip}</p>
                  <p className="font-bold tabular-nums">฿{fmtMoney(bill.total ?? 0)}</p>
                </div>
                <p className="text-sm text-muted-foreground">{formatDate(bill.bill_date)} · บิล {bill.bill_no ?? "-"} · {contents(bill)}</p>
                {actions(bill)}
              </li>
            ))}
          </ul>
          <PaginationControls page={page} pageSize={PAGE_SIZE} pageSizeOptions={[PAGE_SIZE]} total={total} label="บิล" testIdPrefix="purchases" onPageChange={setPage} />
        </>}
      </>}

      {dialog && (
        <PurchaseBillDialog
          bill={dialog.bill}
          lines={dialog.lines}
          isOwner={isOwner}
          canEdit={!dialog.bill || (isOwner && !dialog.bill.cancelled_at)}
          onClose={() => setDialog(null)}
          onSaved={() => { setDialog(null); setPage(1); reload(); }}
        />
      )}
      <ConfirmDialog
        open={!!cancelling}
        title={`ยกเลิกบิล ${cancelling?.bill_no ?? ""} ของ ${cancelling?.supplier_name ?? ""}`}
        confirmLabel="ยกเลิกบิลนี้"
        cancelLabel="ไม่ยกเลิก"
        isBusy={isBusy}
        canConfirm={reason.trim() !== ""}
        confirmTestId="purchase-cancel-confirm"
        onConfirm={() => void cancelBill()}
        onClose={() => setCancelling(null)}
      >
        <p className="text-sm text-muted-foreground">เครื่องในบิลจะถูกเอาออกจากสต็อก ส่วนจำนวนและทุนอุปกรณ์จะกลับเป็นเหมือนก่อนรับบิล ถ้าของขายหรือคืนร้านไปแล้วจะยกเลิกไม่ได้{isOwner && " เงินที่จ่ายร้านไปแล้วจะค้างเป็นเครดิตกับร้านนั้น ส่วนบิลที่ซื้อจากบุคคลทั่วไปจะยกเลิกการจ่ายให้ด้วย"}</p>
        <label className="block text-sm font-semibold">เหตุผล
          <input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="purchase-cancel-reason" className="ucom-field mt-1.5 h-12 w-full px-4 text-base font-normal" />
        </label>
        {cancelError && <p role="alert" data-testid="purchase-cancel-error" className="rounded-2xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger">{cancelError}</p>}
      </ConfirmDialog>
    </PageFrame>
  );
}
