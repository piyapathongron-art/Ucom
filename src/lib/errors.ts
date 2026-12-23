// Only Thai messages we raise ourselves in RPCs (plpgsql RAISE EXCEPTION => SQLSTATE P0001, or
// 22023 for invalid input) are safe to show; a 22023 message must START with Thai, so Postgres' own English
// text that merely echoes a Thai value stays hidden; anything else may leak schema/DB detail (never render raw error.message).
export const GENERIC_ERROR = "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";

const THAI = /[ก-๛]/;
const THAI_START = /^[ก-๛]/;

export class UserFacingError extends Error {
  readonly isUserFacing = true;
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "UserFacingError";
    this.code = code;
  }
}

export class CashUserError extends UserFacingError {
  constructor(message: string, code?: string) {
    super(message, code);
    this.name = "CashUserError";
  }
}

export function toThaiError(error: unknown): string {
  if (typeof error !== "object" || error === null) return GENERIC_ERROR;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof message !== "string") return GENERIC_ERROR;
  return (code === "P0001" && THAI.test(message)) || (code === "22023" && THAI_START.test(message))
    ? message
    : GENERIC_ERROR;
}

// Safe boundary for client catch blocks: only explicitly marked UserFacingError / CashUserError
// instances or verified Thai RPC errors from toThaiError() pass through. Raw JS, fetch, or
// PostgREST English error messages are always mapped to the fallback string.
export function toSafeUserError(error: unknown, fallback = GENERIC_ERROR): string {
  if (error instanceof UserFacingError && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === "object" && error !== null && "isUserFacing" in error) {
    const candidate = error as { isUserFacing?: unknown; message?: unknown };
    if (candidate.isUserFacing === true && typeof candidate.message === "string" && candidate.message.trim().length > 0) {
      return candidate.message;
    }
  }
  const rpcMessage = toThaiError(error);
  return rpcMessage !== GENERIC_ERROR ? rpcMessage : fallback;
}
