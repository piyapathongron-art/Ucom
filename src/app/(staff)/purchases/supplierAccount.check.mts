import assert from "node:assert/strict";
import { amountText, dueStatus, entryProblem, payMethod } from "./supplierAccount.ts";

const today = "2026-12-27";
assert.equal(amountText("20,000.50"), "20000.50");
assert.equal(amountText("1.234"), null);
assert.equal(amountText(""), null);
assert.equal(entryProblem("payment", "25,000", "", today, today, 25000), null);
assert.match(entryProblem("payment", "25000.01", "", today, today, 25000)!, /เกินยอด/);
assert.match(entryProblem("payment", "-1", "", today, today, 25000)!, /มากกว่า 0/);
assert.match(entryProblem("refund", "1", "", today, today, 0)!, /เครดิต/);
assert.match(entryProblem("adjustment", "-5", " ", today, today, 0)!, /เหตุผล/);
assert.equal(entryProblem("adjustment", "-5", "ร้านลดให้", today, today, 0), null);
assert.match(entryProblem("opening", "5", "", "2026-12-28", today, 0)!, /วันที่/);
assert.deepEqual(["drawer", "pending", "transfer", "owner"].map((s) => payMethod(s as "drawer")), ["cash", "cash", "transfer", "owner"]);
assert.deepEqual(dueStatus(3), { text: "เกินกำหนด 3 วัน", isLate: true });
assert.deepEqual(dueStatus(-2), { text: "อีก 2 วัน", isLate: false });
assert.equal(dueStatus(null), null);
console.log("supplierAccount.check ok");
