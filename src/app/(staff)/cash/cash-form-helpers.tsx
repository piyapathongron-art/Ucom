"use client";

import { createClient } from "@/lib/supabase/client";
import { UserFacingError } from "@/lib/errors";
import { prepareCashEvidence } from "./actions";

export function bangkokNowLocal(): string {
  // Rounded up to the next minute so it is never earlier than the handover (within the 5-minute future tolerance).
  const ms = Math.ceil((Date.now() + 7 * 3600_000) / 60_000) * 60_000;
  return new Date(ms).toISOString().slice(0, 16);
}

// Ref callback (client only) so the Bangkok "now" default cannot cause a hydration mismatch.
function fillBangkokNow(input: HTMLInputElement | null) {
  if (input && !input.value) input.value = bangkokNowLocal();
}

export function Field({
  name,
  label,
  type = "text",
  value,
  required = true,
  isNow = false,
  min,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  required?: boolean;
  isNow?: boolean;
  min?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-ink">
      <span className="text-xs font-semibold text-ink-muted">
        {label}
        {required && <span aria-hidden="true" className="ml-0.5 text-danger">*</span>}
      </span>
      <input
        className={`ucom-field min-h-11 px-3.5 py-2 text-sm ${type === "number" ? "num" : ""}`}
        type={type}
        name={name}
        defaultValue={value}
        required={required}
        min={min}
        step={type === "number" ? "0.01" : undefined}
        ref={isNow ? fillBangkokNow : undefined}
      />
    </label>
  );
}

export function Check({ name, label }: { name: string; label: string }) {
  return (
    <label className="flex min-h-11 items-start gap-2.5 py-1 text-sm text-ink">
      <input type="checkbox" name={name} value="true" required className="mt-1 h-4 w-4 shrink-0" />
      <span>{label}</span>
    </label>
  );
}

export async function uploadCashEvidenceFile(handoverId: string, file: FormDataEntryValue | null): Promise<string> {
  if (!(file instanceof File) || file.size === 0) {
    throw new UserFacingError("แนบหลักฐานก่อนบันทึก");
  }
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = new TextDecoder().decode(head);
  const hasValidHeader =
    file.type === "image/jpeg"
      ? head[0] === 255 && head[1] === 216 && head[2] === 255
      : file.type === "image/png"
        ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => head[i] === byte)
        : file.type === "image/webp"
          ? ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP"
          : file.type === "application/pdf" && ascii.startsWith("%PDF-");
  if (!hasValidHeader) {
    throw new UserFacingError("ชนิดไฟล์ไม่ตรงกับเนื้อหา กรุณาเลือกภาพหรือ PDF ที่ถูกต้อง");
  }
  const result = await prepareCashEvidence(handoverId, crypto.randomUUID(), file.type, file.size);
  if (result.error || !result.path || !result.token) {
    throw new UserFacingError(result.error ?? "อัปโหลดไม่สำเร็จ");
  }
  const { error: uploadError } = await createClient()
    .storage.from("ucom-cash-evidence")
    .uploadToSignedUrl(result.path, result.token, file, { contentType: file.type });
  if (uploadError) throw new UserFacingError("อัปโหลดไม่สำเร็จ ยังไม่ได้บันทึกการฝากเงิน");
  return result.path;
}
