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

assert.equal(toSafeUserError(new UserFacingError("กรุณากรอกข้อมูลให้ครบ")), "กรุณากรอกข้อมูลให้ครบ");
assert.equal(toSafeUserError(new CashUserError("หยุดรับเงินชั่วคราว")), "หยุดรับเงินชั่วคราว");
assert.equal(toSafeUserError(new Error("relation public.sales does not exist")), GENERIC_ERROR);
assert.equal(toSafeUserError(new Error("Failed to fetch"), "เชื่อมต่อระบบไม่ได้"), "เชื่อมต่อระบบไม่ได้");
assert.equal(toSafeUserError({ code: "P0001", message: "ยอดเงินในวอลเล็ตไม่พอ" }, "ไม่สำเร็จ"), "ยอดเงินในวอลเล็ตไม่พอ");
assert.equal(toSafeUserError({ code: "23505", message: "duplicate key" }, "ไม่สำเร็จ"), "ไม่สำเร็จ");
assert.equal(toSafeUserError(new UserFacingError("   "), "ลองใหม่"), "ลองใหม่");
console.log("errors.check ok");
