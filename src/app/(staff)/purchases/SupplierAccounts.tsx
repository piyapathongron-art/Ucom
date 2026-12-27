"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/app/_components/ConfirmDialog";
import { EmptyState } from "@/app/_components/EmptyState";
import { ErrorPanel } from "@/app/_components/ErrorPanel";
import { SkeletonRows } from "@/app/_components/Skeleton";
import { cashWrite } from "@/lib/cash/client";
import { toSafeUserError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/pagination";
import type { Tables } from "@/lib/types/database";
import { fmtMoney, formatDate } from "../sf-commissions/utils";
import { SupplierEntryDialog, SupplierNameDialog, SupplierReturnDialog, type Supplier, type SupplierDebt } from "./SupplierDialogs";
import { dueStatus, METHOD_LABEL, SUPPLIER_KIND_LABEL, type SupplierEntryKind } from "./supplierAccount";

type LedgerRow = Tables<"v_supplier_ledger">;
type Open =
  | { type: "entry"; kind: SupplierEntryKind; supplier: Supplier | null; debt?: SupplierDebt }
  | { type: "return" | "name"; supplier: Supplier };

const signed = (n: number) => `${n < 0 ? "−" : ""}฿${fmtMoney(Math.abs(n))}`;
const balanceText = (n: number) => (n < 0 ? `เครดิต ฿${fmtMoney(-n)}` : `฿${fmtMoney(n)}`);

// What the shop owes each supplier (ADR 0037). Owner only: the views return nothing to staff.
export function SupplierAccounts() {
  const supabase = createClient();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [debts, setDebts] = useState<SupplierDebt[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Open | null>(null);
  const [voiding, setVoiding] = useState<LedgerRow | null>(null);
  const [reason, setReason] = useState("");
  const [voidError, setVoidError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    fetchAllPages((a, b) => supabase.from("v_supplier_summary").select("*").order("name").order("id").range(a, b))
      .then((data) => { if (isCurrent) { setSuppliers(data); setError(null); } })
      .catch((e: unknown) => { if (isCurrent) setError(toSafeUserError(e, "โหลดยอดค้างร้านไม่สำเร็จ")); })
      .finally(() => { if (isCurrent) setIsLoading(false); });
    return () => { isCurrent = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => {
    if (!selectedId) return;
    let isCurrent = true;
    Promise.all([
      fetchAllPages((a, b) => supabase.from("v_supplier_debts").select("*").eq("supplier_id", selectedId).gt("open_amount", 0)
        .order("due_date", { nullsFirst: false }).order("debt_date").order("id").range(a, b)),
      fetchAllPages((a, b) => supabase.from("v_supplier_ledger").select("*").eq("supplier_id", selectedId)
        .order("entry_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false }).range(a, b)),
    ])
      .then(([d, l]) => { if (isCurrent) { setDebts(d); setLedger(l); setError(null); } })
      .catch((e: unknown) => { if (isCurrent) setError(toSafeUserError(e, "โหลดประวัติร้านไม่สำเร็จ")); });
    return () => { isCurrent = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);
  const saved = () => { setDialog(null); reload(); };
  const select = (id: string | null) => { setLedger(null); setDebts([]); setSelectedId(id); };
  const supplier = suppliers.find((s) => s.id === selectedId);
  // Walk-in sellers are paid on the spot, so they only appear when something is left with them.
  const shown = suppliers.filter((s) => s.type === "shop" || s.balance !== 0);
  const owed = shown.reduce((sum, s) => sum + Math.max(Math.round((s.balance ?? 0) * 100), 0), 0) / 100;
  const overdue = shown.reduce((sum, s) => sum + Math.round((s.overdue_amount ?? 0) * 100), 0) / 100;

  async function confirmVoid() {
    if (!voiding?.id) return;
    const id = voiding.id;
    setIsBusy(true);
    setVoidError(null);
    const direct = () => supabase.rpc("rpc_supplier_void", { p_id: id, p_reason: reason });
    const { error: rpcError } = voiding.method === "cash"
      ? await cashWrite(`supplier_void:${id}`, "supplier_void", { id, reason: reason.trim() }, direct)
      : await direct();
    setIsBusy(false);
    if (rpcError) return setVoidError(toSafeUserError(rpcError, "ยกเลิกไม่สำเร็จ กรุณารีเฟรชแล้วตรวจอีกครั้ง"));
    toast.success("ยกเลิกรายการแล้ว");
    setVoiding(null);
    reload();
  }

  const dialogs = <>
    {dialog?.type === "entry" && <SupplierEntryDialog kind={dialog.kind} supplier={dialog.supplier} debt={dialog.debt} onClose={() => setDialog(null)} onSaved={saved} />}
    {dialog?.type === "return" && <SupplierReturnDialog supplier={dialog.supplier} onClose={() => setDialog(null)} onSaved={saved} />}
    {dialog?.type === "name" && <SupplierNameDialog supplier={dialog.supplier} onClose={() => setDialog(null)} onSaved={saved} />}
  </>;

  if (error) return <ErrorPanel message={error} onRetry={reload} />;
  if (isLoading) return <SkeletonRows cols={4} />;

  if (!supplier) return (
    <div className="space-y-4" data-testid="supplier-accounts">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-card p-5 shadow-card"><p className="text-sm text-muted-foreground">ค้างจ่ายทุกร้าน</p><p className="mt-1 text-2xl font-bold tabular-nums" data-testid="supplier-total">฿{fmtMoney(owed)}</p></div>
        <div className="rounded-xl bg-card p-5 shadow-card"><p className="text-sm text-muted-foreground">เกินกำหนดแล้ว</p><p className={`mt-1 text-2xl font-bold tabular-nums ${overdue > 0 ? "text-danger" : ""}`}>฿{fmtMoney(overdue)}</p></div>
      </div>
      <button type="button" onClick={() => setDialog({ type: "entry", kind: "opening", supplier: null })} data-testid="supplier-new-opening" className="ucom-secondary min-h-11 px-5">+ ยอดยกมาของร้านที่ยังไม่มีในระบบ</button>
      {shown.length === 0 ? <EmptyState title="ยังไม่มีร้านที่ซื้อของ" hint="ร้านจะขึ้นเองเมื่อรับบิลซื้อเข้าใบแรก" /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {shown.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => select(s.id)} data-testid={`supplier-open-${s.name}`} className="flex min-h-20 w-full items-center justify-between gap-3 rounded-xl bg-card p-5 text-left shadow-card hover:bg-accent">
                <span className="min-w-0"><span className="block truncate font-semibold">{s.name}</span>
                  <span className={`text-sm ${s.overdue_amount ? "font-semibold text-danger" : "text-muted-foreground"}`}>
                    {s.overdue_amount ? `เกินกำหนด ฿${fmtMoney(s.overdue_amount)}` : s.next_due_date ? `ครบกำหนด ${formatDate(s.next_due_date)}` : s.balance ? "ไม่ได้ระบุวันครบกำหนด" : "ไม่มียอดค้าง"}
                  </span></span>
                <span className={`shrink-0 text-lg font-bold tabular-nums ${(s.balance ?? 0) < 0 ? "text-success" : ""}`}>{balanceText(s.balance ?? 0)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {dialogs}
    </div>
  );

  const balance = supplier.balance ?? 0;
  return (
    <div className="space-y-4" data-testid="supplier-detail">
      <button type="button" onClick={() => select(null)} className="ucom-secondary min-h-11 px-5">← ทุกร้าน</button>
      <section className="space-y-4 rounded-xl bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="text-lg font-bold">{supplier.name}</h2>
            <p className="text-sm text-muted-foreground">{supplier.phone ?? "ยังไม่มีเบอร์โทร"}</p></div>
          <p className="text-right"><span className="block text-sm text-muted-foreground">{balance < 0 ? "ร้านนี้ติดเงินเรา" : "ค้างจ่าย"}</span>
            <b className={`text-2xl tabular-nums ${balance < 0 ? "text-success" : ""}`} data-testid="supplier-balance">฿{fmtMoney(Math.abs(balance))}</b></p>
        </div>
        <div className="flex flex-wrap gap-2">
          {balance > 0 && <button type="button" onClick={() => setDialog({ type: "entry", kind: "payment", supplier })} data-testid="supplier-pay" className="ucom-primary min-h-11 px-5">จ่ายเงิน</button>}
          {balance < 0 && <button type="button" onClick={() => setDialog({ type: "entry", kind: "refund", supplier })} data-testid="supplier-refund" className="ucom-primary min-h-11 px-5">รับเงินคืน</button>}
          <button type="button" onClick={() => setDialog({ type: "return", supplier })} data-testid="supplier-return" className="ucom-secondary min-h-11 px-5">คืนของ</button>
          {!supplier.has_opening && supplier.type === "shop" && <button type="button" onClick={() => setDialog({ type: "entry", kind: "opening", supplier })} className="ucom-secondary min-h-11 px-5">ยอดยกมา</button>}
          <button type="button" onClick={() => setDialog({ type: "entry", kind: "adjustment", supplier })} className="ucom-secondary min-h-11 px-5">ปรับยอด</button>
          <button type="button" onClick={() => setDialog({ type: "name", supplier })} data-testid="supplier-edit" className="ucom-secondary min-h-11 px-5">แก้ชื่อ / เบอร์</button>
        </div>
      </section>

      {ledger === null ? <SkeletonRows cols={4} /> : <>
        {debts.length > 0 && <section className="space-y-3 rounded-xl bg-card p-5 shadow-card" aria-labelledby="supplier-debts">
          <h3 id="supplier-debts" className="text-base font-bold">บิลที่ยังค้าง</h3>
          <ul className="divide-y">
            {debts.map((d) => {
              const due = dueStatus(d.days_overdue);
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div><p className="font-semibold">{d.kind === "bill" ? `บิล ${d.bill_no ?? "ไม่มีเลขที่"}` : SUPPLIER_KIND_LABEL[d.kind ?? ""]}</p>
                    <p className="text-sm text-muted-foreground">{formatDate(d.debt_date)}{due && <> · <span className={due.isLate ? "font-semibold text-danger" : ""}>{due.text}</span></>}</p></div>
                  <div className="flex items-center gap-3"><p className="text-right tabular-nums"><b>฿{fmtMoney(d.open_amount ?? 0)}</b>
                    <span className="block text-xs text-muted-foreground">จาก ฿{fmtMoney(d.total ?? 0)}</span></p>
                    {d.bill_id && <button type="button" onClick={() => setDialog({ type: "entry", kind: "payment", supplier, debt: d })} data-testid={`supplier-pay-${d.bill_no}`} className="ucom-secondary min-h-10 px-4 text-sm">จ่ายบิลนี้</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>}
        <section className="space-y-3 rounded-xl bg-card p-5 shadow-card" aria-labelledby="supplier-history">
          <h3 id="supplier-history" className="text-base font-bold">ประวัติ</h3>
          <ul className="divide-y" data-testid="supplier-history">
            {ledger.map((row) => (
              <li key={row.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 ${row.voided_at ? "text-muted-foreground" : ""}`}>
                <div className="min-w-0"><p className={`font-semibold ${row.voided_at ? "line-through" : ""}`}>
                  {[SUPPLIER_KIND_LABEL[row.kind ?? ""], row.method && METHOD_LABEL[row.method], row.bill_no && `บิล ${row.bill_no}`, row.item && `${row.item}${(row.qty ?? 1) > 1 ? ` × ${row.qty}` : ""}`].filter(Boolean).join(" · ")}</p>
                  <p className="text-sm text-muted-foreground">{[formatDate(row.entry_date), row.reference, row.note, row.voided_at && `ยกเลิก: ${row.void_reason}`].filter(Boolean).join(" · ")}</p></div>
                <div className="ml-auto flex items-center gap-3"><p className="text-right tabular-nums"><b className={row.voided_at ? "line-through" : (row.debt_change ?? 0) < 0 ? "text-success" : ""}>{signed(row.debt_change ?? 0)}</b>
                  {!row.voided_at && <span className="block text-xs text-muted-foreground">คงเหลือ {signed(row.balance ?? 0)}</span>}</p>
                  {row.kind !== "bill" && !row.voided_at && !(supplier.type === "person" && row.kind === "payment") && (
                    <button type="button" onClick={() => { setReason(""); setVoidError(null); setVoiding(row); }} className="ucom-danger min-h-10 px-4 text-sm">ยกเลิก</button>
                  )}</div>
              </li>
            ))}
          </ul>
        </section>
      </>}

      {dialogs}
      <ConfirmDialog
        open={!!voiding} title={`ยกเลิกรายการ${SUPPLIER_KIND_LABEL[voiding?.kind ?? ""] ?? ""} ฿${fmtMoney(Math.abs(voiding?.debt_change ?? 0))}`}
        confirmLabel="ยกเลิกรายการนี้" cancelLabel="ไม่ยกเลิก" isBusy={isBusy} canConfirm={reason.trim() !== ""} confirmTestId="supplier-void-confirm"
        onConfirm={() => void confirmVoid()} onClose={() => setVoiding(null)}
      >
        <p className="text-sm text-muted-foreground">
          {voiding?.kind === "return" ? "ของจะกลับเข้าสต็อก และยอดค้างจะเพิ่มกลับ" : voiding?.method === "cash" ? "เงินสดจะกลับเข้ากองเดิมในระบบ ต้องแน่ใจว่าได้เงินคืนจริง" : "ยอดค้างจะกลับเป็นเหมือนก่อนบันทึกรายการนี้"} ประวัติยังดูได้
        </p>
        <label className="block text-sm font-semibold">เหตุผล
          <input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="supplier-void-reason" className="ucom-field mt-1.5 h-12 w-full px-4 text-base font-normal" /></label>
        {voidError && <p role="alert" className="rounded-2xl bg-danger-bg px-4 py-3 text-sm font-semibold text-danger">{voidError}</p>}
      </ConfirmDialog>
    </div>
  );
}
