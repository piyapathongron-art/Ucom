import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { CashSnapshot } from "@/lib/cash/types";
import { pushCashSnapshot } from "@/lib/line/push";

function logReminderError(event: string, details: Record<string, string | number | boolean | null>) {
  console.error(JSON.stringify({ event, ...details }));
}

export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    const supplied = request.headers.get("authorization") ?? "";
    const expected = `Bearer ${secret ?? ""}`;
    const suppliedBytes = Buffer.from(supplied);
    const expectedBytes = Buffer.from(expected);
    if (!secret || suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
      logReminderError("line_cash_reminder_unauthorized", { status: 401 });
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      logReminderError("line_cash_reminder_unconfigured", { status: 503 });
      return Response.json({ error: "Not configured" }, { status: 503 });
    }
    const supabase = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase.rpc("rpc_cash_reminder_claim", { p_now: new Date().toISOString() });
    if (error) {
      logReminderError("line_cash_reminder_claim_failed", { status: 503, code: error.code ?? null });
      return Response.json({ error: "Reminder unavailable" }, { status: 503 });
    }
    if (!data) return Response.json({ sent: false, reason: "Not due" });
    const claim = data as unknown as { id: string; retryKey: string; snapshot: CashSnapshot };
    const sent = await pushCashSnapshot(claim.snapshot, "เตือนนำเงินฝากธนาคาร", false, claim.retryKey);
    const { error: finishError } = await supabase.rpc("rpc_cash_reminder_finish", { p_id: claim.id, p_sent: sent });
    if (!sent || finishError) {
      logReminderError("line_cash_reminder_delivery_incomplete", {
        status: 503,
        sent,
        recorded: !finishError,
        code: finishError?.code ?? null,
      });
    }
    return Response.json({ sent, recorded: !finishError }, { status: sent && !finishError ? 200 : 503 });
  } catch (error) {
    logReminderError("line_cash_reminder_exception", {
      status: 500,
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
}
