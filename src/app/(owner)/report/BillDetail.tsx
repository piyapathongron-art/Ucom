"use client";

import { useEffect, useState } from "react";
import { SkeletonPanel } from "@/app/_components/Skeleton";
import { Button, InlineAlert, formatBaht } from "@/app/_components/ui";
import { createClient } from "@/lib/supabase/client";
import { billLabel, channelOf } from "./summary";

type Line = {
  id: string;
  name_snapshot: string | null;
  qty: number | null;
  unit_price: number | null;
  unit_cost: number | null;
  item_discount: number | null;
};

type Bill = {
  billNo: number | null;
  soldAt: string | null;
  channel: string;
  staff: string;
  billDiscount: number;
  lines: Line[];
};

const lineTotal = (l: Line) => (l.unit_price ?? 0) * (l.qty ?? 0) - (l.item_discount ?? 0);
const lineProfit = (l: Line) => lineTotal(l) - (l.unit_cost ?? 0) * (l.qty ?? 0);

// One bill as the design board shows it: header, lines with profit, discounts, net.
// The printed receipt is this same panel (see the @media print rule in globals.css).
export function BillDetail({ saleId, netProfit }: { saleId: string; netProfit: number }) {
  const supabase = createClient();
  const [bill, setBill] = useState<Bill | null>(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isStale = false;
    Promise.resolve().then(async () => {
      if (isStale) return;
      setFailed(false);
      try {
        const [sale, items] = await Promise.all([
          supabase
            .from("sales")
            .select("bill_no, sold_at, payment_method, receiving_account, bill_discount, created_by")
            .eq("id", saleId)
            .single(),
          supabase
            .from("sale_items")
            .select("id, name_snapshot, qty, unit_price, unit_cost, item_discount")
            .eq("sale_id", saleId)
            .order("id"),
        ]);
        if (sale.error || items.error) throw new Error("bill load failed");
        const person = sale.data.created_by
          ? await supabase.from("profiles").select("display_name").eq("id", sale.data.created_by).maybeSingle()
          : null;
        if (isStale) return;
        setBill({
          billNo: sale.data.bill_no,
          soldAt: sale.data.sold_at,
          channel: channelOf(sale.data.payment_method, sale.data.receiving_account),
          staff: person?.data?.display_name ?? "-",
          billDiscount: sale.data.bill_discount ?? 0,
          lines: items.data ?? [],
        });
      } catch {
        if (!isStale) setFailed(true);
      }
    });
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saleId, retryKey]);

  if (failed) {
    return (
      <div className="px-5 py-4">
        <InlineAlert tone="danger" onRetry={() => setRetryKey((k) => k + 1)}>
          โหลดรายละเอียดบิลไม่สำเร็จ
        </InlineAlert>
      </div>
    );
  }
  if (!bill) {
    return (
      <div className="px-5 py-4">
        <SkeletonPanel lines={4} />
      </div>
    );
  }

  const gross = bill.lines.reduce(
    (sum, l) => sum + (l.unit_price ?? 0) * (l.qty ?? 0) - (l.item_discount ?? 0),
    0,
  );
  const when = bill.soldAt
    ? new Intl.DateTimeFormat("th-TH", {
        timeZone: "Asia/Bangkok",
        dateStyle: "long",
        timeStyle: "short",
      }).format(new Date(bill.soldAt))
    : "";

  return (
    <div data-testid={`bill-detail-${saleId}`} data-print-area className="space-y-4 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p data-testid="bill-detail-no" className="text-sm font-semibold text-ink">
            บิล {billLabel(bill.billNo)} · {when}
          </p>
          <p className="text-xs text-ink-muted">
            พนักงาน: {bill.staff} · ช่องทาง: {bill.channel}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.print()}
          data-testid="bill-print"
          className="print:hidden"
        >
          พิมพ์ใบเสร็จ
        </Button>
      </div>
      <table data-testid={`sale-lines-${saleId}`} className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-ink-muted">
            <th className="py-1 font-medium">สินค้า</th>
            <th className="py-1 text-right font-medium">จำนวน</th>
            <th className="py-1 text-right font-medium">ราคา/ชิ้น</th>
            <th className="py-1 text-right font-medium">รวม</th>
            <th className="py-1 text-right font-medium print:hidden">กำไร</th>
          </tr>
        </thead>
        <tbody>
          {bill.lines.map((l) => (
            <tr key={l.id} className="border-t border-border-subtle">
              <td className="py-1.5 text-ink">{l.name_snapshot}</td>
              <td className="num py-1.5 text-right text-ink-muted">× {l.qty ?? 0}</td>
              <td className="num py-1.5 text-right text-ink">{formatBaht(l.unit_price ?? 0)}</td>
              <td className="num py-1.5 text-right text-ink">{formatBaht(lineTotal(l))}</td>
              <td
                className={`num py-1.5 text-right print:hidden ${
                  lineProfit(l) < 0 ? "text-danger" : "text-success"
                }`}
              >
                {formatBaht(lineProfit(l))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto max-w-xs space-y-1 text-sm">
        <div className="flex justify-between text-ink-muted">
          <dt>ยอดรวมก่อนส่วนลด</dt>
          <dd className="num text-right">{formatBaht(gross)}</dd>
        </div>
        {bill.billDiscount > 0 && (
          <div className="flex justify-between text-ink-muted">
            <dt>ส่วนลดท้ายบิล</dt>
            <dd className="num text-right">{formatBaht(-bill.billDiscount)}</dd>
          </div>
        )}
        <div className="flex justify-between font-semibold text-ink">
          <dt>ยอดชำระสุทธิ</dt>
          <dd className="num text-right">{formatBaht(gross - bill.billDiscount)}</dd>
        </div>
        <div className="flex justify-between text-ink-muted print:hidden">
          <dt>กำไรสุทธิบิลนี้ (หลังหักส่วนลด)</dt>
          <dd className={`num text-right ${netProfit < 0 ? "text-danger" : "text-success"}`}>
            {formatBaht(netProfit)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
