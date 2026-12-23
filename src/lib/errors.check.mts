import assert from "node:assert/strict";
import { CashUserError, GENERIC_ERROR, UserFacingError, toSafeUserError, toThaiError } from "./errors.ts";

assert.equal(toThaiError({ code: "P0001", message: "ยอดเงินในวอลเล็ตไม่พอ" }), "ยอดเงินในวอลเล็ตไม่พอ");
assert.equal(toThaiError({ code: "P0001", message: "insufficient wallet" }), GENERIC_ERROR);
assert.equal(toThaiError({ code: "22023", message: "ตรวจยอดคืนเงิน วันฝาก และสลิปให้ครบก่อนบันทึก" }), "ตรวจยอดคืนเงิน วันฝาก และสลิปให้ครบก่อนบันทึก");
assert.equal(toThaiError({ code: "22023", message: "invalid parameter value" }), GENERIC_ERROR);
assert.equal(toThaiError({ code: "22023", message: 'invalid input: "ไทย"' }), GENERIC_ERROR);
assert.equal(toThaiError({ code: "23505", message: "duplicate key ภาษาไทย" }), GENERIC_ERROR);
assert.equal(toThaiError(null), GENERIC_ERROR);
assert.equal(toThaiError("boom"), GENERIC_ERROR);

assert.equal(toSafeUserError(new UserFacingError("กรุณาลองใหม่ในภายหลัง")), "กรุณาลองใหม่ในภายหลัง");
assert.equal(toSafeUserError(new CashUserError("หยุดรับเงินอยู่", "P0001")), "หยุดรับเงินอยู่");
assert.equal(toSafeUserError({ code: "P0001", message: "เงินที่ใช้ได้ในกองนี้ไม่พอ" }), "เงินที่ใช้ได้ในกองนี้ไม่พอ");
assert.equal(toSafeUserError(new TypeError("Failed to fetch")), GENERIC_ERROR);
assert.equal(toSafeUserError(new Error("permission denied for relation products")), GENERIC_ERROR);
assert.equal(toSafeUserError(new Error("raw error"), "ตรวจสถานะเงินสดไม่สำเร็จ"), "ตรวจสถานะเงินสดไม่สำเร็จ");
assert.equal(toSafeUserError({ code: "42501", message: "row-level security violation" }), GENERIC_ERROR);
assert.equal(toSafeUserError(null), GENERIC_ERROR);

console.log("errors.check ok");
