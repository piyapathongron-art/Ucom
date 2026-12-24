import { createHash } from "node:crypto";
import { digestFlex, type DigestData } from "./digestFlex.ts";
import { CASH_EVENT_TITLES, cashMessages, type DepositSnapshot } from "./cashFlex.ts";
import { lineAppUrl } from "./app-url.ts";

function logLineError(payload: Record<string, string | number | boolean | null>) {
  console.error(JSON.stringify({ source: "line_push", ...payload }));
}

export function cashPartRetryKey(event: string, part: number) {
  const bytes = createHash("sha256").update(`ucom-line-cash-v1:${event}:${part}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 80; bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function pushCashSnapshot(snapshot: DepositSnapshot, title = "เงินสดร้าน", isResend = false, retryKey?: string) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const groupId = process.env.LINE_GROUP_ID;
  const appUrl = lineAppUrl();
  if (!token || !groupId || !appUrl) return false;
  try {
    // Same event/part key must carry identical content even on recovery/resend.
    const messages = cashMessages(
      snapshot,
      appUrl,
      snapshot.eventOperationId ? CASH_EVENT_TITLES[snapshot.event ?? ""] ?? "เงินสดร้าน" : title,
      snapshot.eventOperationId ? false : isResend,
    );
    for (const [part, message] of messages.entries()) {
      const key = cashPartRetryKey(snapshot.eventOperationId ?? retryKey ?? snapshot.id, part);
      const response = await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Line-Retry-Key": key },
        body: JSON.stringify({ to: groupId, messages: [message] }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok && !(response.status === 409 && response.headers.has("x-line-accepted-request-id"))) {
        logLineError({ event: "push_cash_failed", status: response.status, part, cashEvent: snapshot.event ?? null });
        return false;
      }
    }
    return true;
  } catch (error) {
    logLineError({ event: "push_cash_error", cashEvent: snapshot.event ?? null, error: error instanceof Error ? error.name : "unknown" });
    return false;
  }
}

export async function pushCloseDayDigest(data: DigestData, isResend = false) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const groupId = process.env.LINE_GROUP_ID;
  const appHost = process.env.LINE_APP_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (!token || !groupId || !appHost) return false;

  try {
    const appUrl = appHost.startsWith("http") ? appHost : `https://${appHost}`;
    const message = { type: "flex", ...digestFlex(data, appUrl, isResend) };
    const response = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: groupId, messages: [message] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      logLineError({ event: "push_digest_failed", status: response.status, date: data.date });
      return false;
    }
    return true;
  } catch (error) {
    logLineError({ event: "push_digest_error", date: data.date, error: error instanceof Error ? error.name : "unknown" });
    return false;
  }
}
