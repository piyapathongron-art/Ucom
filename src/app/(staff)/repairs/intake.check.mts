import assert from "node:assert/strict";
import { phoneVariants, toggleSymptom } from "./intake.ts";

assert.deepEqual(phoneVariants("081-234-5678"), ["081-234-5678", "0812345678"]);
assert.deepEqual(phoneVariants(" 0812345678 "), ["0812345678", "081-234-5678"]);
assert.deepEqual(phoneVariants("02 123 4567"), ["02 123 4567", "021234567"]);
assert.deepEqual(phoneVariants("08123"), []);

assert.equal(toggleSymptom("", "จอแตก"), "จอแตก");
assert.equal(toggleSymptom("แบตเสื่อม", "จอแตก"), "แบตเสื่อม, จอแตก");
assert.equal(toggleSymptom("แบตเสื่อม, จอแตก", "แบตเสื่อม"), "จอแตก");
assert.equal(toggleSymptom("แบตเสื่อม เครื่องร้อนตอนชาร์จ", "แบตเสื่อม"), "เครื่องร้อนตอนชาร์จ");
assert.equal(toggleSymptom("จอแตก", "จอแตก"), "");
console.log("repairs/intake.check ok");
