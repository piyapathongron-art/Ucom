"use client";

import { Badge, Button } from "@/app/_components/ui";
import { fmt, statusLabel, statusTone, type Action, type CaseRow } from "./consignTypes";

export function ConsignTableHead() {
  return (
    <thead>
      <tr>
        <th>เครื่อง</th>
        <th>คู่ค้า</th>
        <th className="text-right">ราคาตั้ง</th>
        <th>สถานะ</th>
        <th className="text-right">ยอดที่เกี่ยวข้อง</th>
        <th>จัดการ</th>
      </tr>
    </thead>
  );
}

function amountNote(row: CaseRow) {
  switch (row.status) {
    case "reported_sold":
      return `รอรับ ${fmt(row.receivable_amount)}`;
    case "settled":
      return `รับแล้ว ${fmt(row.receivable_amount)}`;
    case "sold_unpaid":
      return `ต้องจ่าย ${fmt(row.partner_share)}`;
    case "paid":
      return `จ่ายแล้ว ${fmt(row.partner_share)}`;
    default:
      return "—";
  }
}

function RowActions({
  row,
  onSelect,
}: {
  row: CaseRow;
  onSelect: (action: Action) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {row.status === "placed" && (
        <Button size="sm" variant="secondary" onClick={() => onSelect("return")}>
          คืนเครื่อง
        </Button>
      )}
      {row.direction === "out" && row.status === "placed" && (
        <Button size="sm" variant="primary" onClick={() => onSelect("report")}>
          แจ้งขาย
        </Button>
      )}
      {row.direction === "out" && row.status === "reported_sold" && (
        <Button size="sm" variant="primary" onClick={() => onSelect("settle")}>
          รับเงิน
        </Button>
      )}
      {row.direction === "in" && row.status === "placed" && (
        <Button size="sm" variant="primary" onClick={() => onSelect("sell")}>
          ขายหน้าร้าน
        </Button>
      )}
      {row.direction === "in" && row.status === "sold_unpaid" && (
        <Button size="sm" variant="primary" onClick={() => onSelect("pay")}>
          จ่ายเจ้าของ
        </Button>
      )}
    </div>
  );
}

export function ConsignmentsList({
  rows,
  onSelect,
}: {
  rows: CaseRow[];
  onSelect: (row: CaseRow, action: Action) => void;
}) {
  return (
    <>
      <div className="ucom-table-wrap hidden md:block">
        <table className="ucom-table">
          <ConsignTableHead />
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <span className="text-[13.5px] font-semibold text-ink">
                    {row.model_name}
                  </span>
                  <br />
                  <span className="font-mono text-xs text-ink-muted">
                    IMEI {row.imei}
                  </span>
                </td>
                <td className="text-[13px] text-ink">{row.counterparty_name}</td>
                <td className="num text-right text-[13.5px] font-semibold text-ink">
                  {fmt(row.listed_price)}
                </td>
                <td>
                  <Badge tone={statusTone[row.status ?? ""] ?? "neutral"} dot>
                    {statusLabel[row.status ?? ""] ?? row.status}
                  </Badge>
                  <div className="mt-1 text-xs text-ink-muted">
                    {row.created_at
                      ? new Date(row.created_at).toLocaleDateString("th-TH", {
                          timeZone: "Asia/Bangkok",
                        })
                      : ""}
                  </div>
                </td>
                <td className="num text-right text-xs text-ink-muted">
                  {amountNote(row)}
                </td>
                <td>
                  <RowActions row={row} onSelect={(action) => onSelect(row, action)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2.5 md:hidden">
        {rows.map((row) => (
          <div key={row.id} className="ucom-surface space-y-2.5 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-ink">{row.model_name}</div>
                <div className="font-mono text-xs text-ink-muted">IMEI {row.imei}</div>
              </div>
              <Badge tone={statusTone[row.status ?? ""] ?? "neutral"} dot>
                {statusLabel[row.status ?? ""] ?? row.status}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>{row.counterparty_name}</span>
              <span>
                {row.created_at
                  ? new Date(row.created_at).toLocaleDateString("th-TH", {
                      timeZone: "Asia/Bangkok",
                    })
                  : ""}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-2 text-sm">
              <span className="text-ink-muted">ราคาตั้ง</span>
              <span className="num font-semibold text-ink">{fmt(row.listed_price)}</span>
            </div>
            {amountNote(row) !== "—" && (
              <div className="num text-right text-xs text-ink-muted">{amountNote(row)}</div>
            )}
            <div className="pt-1">
              <RowActions row={row} onSelect={(action) => onSelect(row, action)} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
