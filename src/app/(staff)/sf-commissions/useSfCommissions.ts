import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { toSafeUserError } from "@/lib/errors";
import { todayInBangkok } from "./utils";

export function useSfCommissions(onSuccess: () => Promise<void>) {
  const supabase = createClient();

  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [recordAmount, setRecordAmount] = useState("");
  const [recordDate, setRecordDate] = useState(() => todayInBangkok());
  const [recordSubmitting, setRecordSubmitting] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [correctAmount, setCorrectAmount] = useState("");
  const [correctDate, setCorrectDate] = useState(() => todayInBangkok());
  const [correctReason, setCorrectReason] = useState("");
  const [correctSubmitting, setCorrectSubmitting] = useState(false);
  const [correctError, setCorrectError] = useState<string | null>(null);

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordingId) return;
    setRecordError(null);
    const amountNum = parseFloat(recordAmount);
    if (Number.isNaN(amountNum) || amountNum < 0) {
      setRecordError("ยอดต้องไม่ติดลบ");
      return;
    }
    if (!recordDate) {
      setRecordError("กรุณาระบุวันที่รับเงิน");
      return;
    }
    setRecordSubmitting(true);
    try {
      const { error: rpcErr } = await supabase.rpc("rpc_record_sf_commission", {
        p_device_unit_id: recordingId,
        p_amount: amountNum,
        p_received_on: recordDate,
      });
      if (rpcErr) {
        setRecordError(toSafeUserError(rpcErr));
        return;
      }
      setRecordingId(null);
      setRecordAmount("");
      setRecordDate(todayInBangkok());
      toast.success("บันทึกค่าคอมแล้ว");
      await onSuccess();
    } catch (err) {
      setRecordError(toSafeUserError(err));
    } finally {
      setRecordSubmitting(false);
    }
  };

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingId) return;
    setCorrectError(null);
    if (!correctReason.trim()) {
      setCorrectError("ต้องระบุเหตุผลในการแก้ไข");
      return;
    }
    const amountNum = parseFloat(correctAmount);
    if (Number.isNaN(amountNum) || amountNum < 0) {
      setCorrectError("ยอดต้องไม่ติดลบ");
      return;
    }
    if (!correctDate) {
      setCorrectError("กรุณาระบุวันที่รับเงิน");
      return;
    }
    setCorrectSubmitting(true);
    try {
      const { error: rpcErr } = await supabase.rpc("rpc_correct_sf_commission", {
        p_device_unit_id: correctingId,
        p_void_reason: correctReason.trim(),
        p_amount: amountNum,
        p_received_on: correctDate,
      });
      if (rpcErr) {
        setCorrectError(toSafeUserError(rpcErr));
        return;
      }
      setCorrectingId(null);
      setCorrectAmount("");
      setCorrectDate(todayInBangkok());
      setCorrectReason("");
      toast.success("แก้ไขค่าคอมแล้ว");
      await onSuccess();
    } catch (err) {
      setCorrectError(toSafeUserError(err));
    } finally {
      setCorrectSubmitting(false);
    }
  };

  return {
    recordingId,
    setRecordingId,
    recordAmount,
    setRecordAmount,
    recordDate,
    setRecordDate,
    recordSubmitting,
    recordError,
    setRecordError,
    handleRecord,
    correctingId,
    setCorrectingId,
    correctAmount,
    setCorrectAmount,
    correctDate,
    setCorrectDate,
    correctReason,
    setCorrectReason,
    correctSubmitting,
    correctError,
    setCorrectError,
    handleCorrect,
  };
}
