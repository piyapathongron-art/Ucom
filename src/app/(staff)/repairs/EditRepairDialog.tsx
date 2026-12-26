"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { toSafeUserError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RepairRow } from "./types";

// ADR 0010 & 0026: strictly edits non-cost fields (quoted_price, symptom, customer_phone).
// Never reads, accepts, or displays part_cost.
export function EditRepairDialog({
  row,
  onClose,
  onSaved,
}: {
  row: RepairRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [quotedPrice, setQuotedPrice] = useState(row.quoted_price != null ? String(row.quoted_price) : "");
  const [symptom, setSymptom] = useState(row.symptom ?? "");
  const [customerPhone, setCustomerPhone] = useState(row.customer_phone ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedPrice = quotedPrice.trim();
    let parsedPrice: number | null = null;
    if (trimmedPrice !== "") {
      const value = Number(trimmedPrice);
      if (!Number.isFinite(value) || value < 0) {
        setError("ราคาที่ตกลงต้องเป็นตัวเลขตั้งแต่ 0 บาทขึ้นไป");
        return;
      }
      parsedPrice = value;
    }

    setError(null);
    setSaving(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("rpc_update_repair_details", {
        p_job_id: row.id,
        p_quoted_price: parsedPrice,
        p_symptom: symptom.trim() || null,
        p_customer_phone: customerPhone.trim() || null,
      });
      if (rpcError) {
        if ((rpcError as { code?: string }).code === "PGRST202") {
          setError("ยังไม่สามารถแก้ไขข้อมูลงานได้ กรุณารออัปเดตฐานข้อมูลรุ่นล่าสุด");
        } else {
          setError(toSafeUserError(rpcError, "บันทึกข้อมูลงานซ่อมไม่สำเร็จ"));
        }
        return;
      }
      toast.success("บันทึกข้อมูลงานซ่อมแล้ว");
      onSaved();
      onClose();
    } catch (failure) {
      setError(toSafeUserError(failure, "บันทึกข้อมูลงานซ่อมไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => { if (!isOpen && !saving) onClose(); }}>
      <DialogContent className="sm:max-w-md" data-testid="edit-repair-dialog">
        <DialogHeader>
          <DialogTitle>แก้ไขข้อมูลงาน</DialogTitle>
          <DialogDescription>
            {row.customer_name} · {row.device_desc}
          </DialogDescription>
        </DialogHeader>
        <form id={`edit-repair-form-${row.id}`} onSubmit={(e) => void submit(e)} className="space-y-4">
          {error && (
            <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-2.5 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`edit-quoted-${row.id}`}>ราคาที่ตกลง (บาท)</Label>
            <Input
              id={`edit-quoted-${row.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={quotedPrice}
              onChange={(e) => setQuotedPrice(e.target.value)}
              placeholder="ยังไม่ระบุราคา"
              data-testid="edit-repair-quoted-price"
              className="font-mono tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`edit-symptom-${row.id}`}>อาการเสีย</Label>
            <Input
              id={`edit-symptom-${row.id}`}
              value={symptom}
              onChange={(e) => setSymptom(e.target.value)}
              placeholder="ระบุอาการเสีย"
              data-testid="edit-repair-symptom"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`edit-phone-${row.id}`}>เบอร์โทรลูกค้า</Label>
            <Input
              id={`edit-phone-${row.id}`}
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="08x-xxx-xxxx"
              data-testid="edit-repair-phone"
            />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" form={`edit-repair-form-${row.id}`} disabled={saving} data-testid="edit-repair-submit">
            {saving ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
