import type { Tables } from "@/lib/types/database";
import type { BadgeTone } from "@/app/_components/ui";

// part_cost stays out of this view; daily cash-paid part costs are read through
// the close-day model (ADR 0026).
export type RepairRow = Omit<
  Tables<"v_pos_repairs">,
  "id" | "received_at" | "customer_name" | "device_desc" | "status"
> & {
  id: string;
  received_at: string;
  customer_name: string;
  device_desc: string;
  status: RepairStatus;
};

export type RepairStatus =
  | "pending"
  | "in_progress"
  | "ready"
  | "collected"
  | "abandoned";

export type RepairFilter = "open" | "ready" | "collected" | "abandoned" | "all";

export type PartPaidFrom = "cash" | "drawer" | "pending" | "transfer";

export type RepairEditValues = {
  quoted_price: number | null;
  symptom: string | null;
  customer_phone: string | null;
};

// Walkable status steps in order. `collected` is only reachable via rpc_close_repair_job.
export const REPAIR_STEPS = ["pending", "in_progress", "ready"] as const;

export const REPAIR_STATUS_LABEL: Record<RepairStatus, string> = {
  pending: "รอซ่อม",
  in_progress: "กำลังซ่อม",
  ready: "รอรับเครื่อง",
  collected: "รับแล้ว",
  abandoned: "ลูกค้าทิ้ง",
};

export const REPAIR_STATUS_BADGE: Record<RepairStatus, BadgeTone> = {
  pending: "neutral",
  in_progress: "warning",
  ready: "info",
  collected: "success",
  abandoned: "danger",
};
