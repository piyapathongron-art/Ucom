// Pure helpers for the repair intake form (ADR 0035).

export const SYMPTOM_CHIPS = ["แบตเสื่อม", "จอแตก", "ชาร์จไม่เข้า", "ตกน้ำ", "ลำโพง/ไมค์"] as const;

/** Phones are stored as typed, so look one up as typed, as digits only and as 0XX-XXX-XXXX. Empty below 9 digits. */
export function phoneVariants(phone: string): string[] {
  const typed = phone.trim();
  const digits = typed.replace(/\D/g, "");
  if (digits.length < 9) return [];
  const dashed = digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : "";
  return [...new Set([typed, digits, dashed].filter(Boolean))];
}

export const hasSymptom = (text: string, chip: string) => text.includes(chip);

/** Appends the chip as ", chip", or removes it (and tidies the separators) when it is already there. */
export function toggleSymptom(text: string, chip: string): string {
  if (!hasSymptom(text, chip)) return text.trim() ? `${text.trim()}, ${chip}` : chip;
  return text.replace(chip, "").split(",").map((part) => part.trim()).filter(Boolean).join(", ");
}
