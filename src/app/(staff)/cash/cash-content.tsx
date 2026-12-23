import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CashStatus, CashHandover } from "@/lib/cash/types";
import { InlineAlert } from "@/app/_components/ui";
import CashOverview from "./cash-overview";
import CashDeposit from "./cash-deposit";

export default async function CashContent({
  searchParams,
  isCompact = false,
}: {
  searchParams: Promise<{ handover?: string; correct?: string }>;
  isCompact?: boolean;
}) {
  const { handover, correct } = await searchParams;
  const isUuid = Boolean(
    handover && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(handover),
  );
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(isUuid ? `/cash?handover=${handover}` : "/cash")}`);
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, display_name")
    .eq("id", user.id)
    .single();
  if (!profile || !["owner", "staff"].includes(profile.role)) {
    return <main className="p-6 text-ink">บัญชีนี้ไม่มีสิทธิ์เข้าระบบร้าน</main>;
  }
  const { data, error } = await supabase.rpc("rpc_cash_status");
  if (error || !data) {
    return (
      <main className="p-6 space-y-4">
        <h1 className="text-xl font-bold text-ink">เงินสดร้าน</h1>
        <InlineAlert tone="danger">ระบบสองกองเงินยังไม่พร้อมใช้งาน กรุณาติดต่อเจ้าของร้าน</InlineAlert>
      </main>
    );
  }
  const isShortView = isCompact || profile.role === "staff";
  const specific =
    isUuid && !isShortView
      ? await supabase.rpc("rpc_cash_handover", { p_handover_id: handover! })
      : null;
  if (isShortView) {
    return (
      <CashDeposit
        status={data as unknown as CashStatus}
        userName={profile.display_name}
        isCompact={isCompact}
      />
    );
  }
  return (
    <CashOverview
      status={data as unknown as CashStatus}
      userName={profile.display_name}
      focusedHandover={specific?.data as unknown as CashHandover | null}
      focusError={
        handover && (!isUuid || specific?.error || !specific?.data)
          ? "เปิดรายการนี้ไม่ได้ กรุณาตรวจลิงก์และสิทธิ์บัญชี"
          : undefined
      }
      initialCorrect={correct}
    />
  );
}
