import assert from "node:assert/strict";
import { billTotal, linePayload, money, rowProblems, type PurchaseRow } from "./purchaseRows.ts";

const row = (over: Partial<PurchaseRow>): PurchaseRow =>
  ({ key: 1, id: null, kind: "device", productId: null, code: "", name: "", qty: "1", price: "", sell: "", isLocked: false, ...over });
const phone = (code: string, over: Partial<PurchaseRow> = {}) => row({ code, name: "A55", price: "10000", sell: "12000", ...over });
const goods = (over: Partial<PurchaseRow> = {}) => row({ kind: "product", productId: "p1", name: "Case", qty: "10", price: "120", ...over });

for (const bad of ["", "-1", "1,250", "1.234", "abc", "NaN"]) assert.equal(money(bad), null, bad);
assert.equal(money(" 1250.50 "), 1250.5);

assert.deepEqual(rowProblems([phone("1"), goods(), row({})]), {}, "a blank new row is ignored");
assert.deepEqual(rowProblems([phone("1"), phone(" 1 ")]), { 1: "IMEI ซ้ำกับแถว 1" });
assert.deepEqual(rowProblems([goods(), goods()]), { 1: "สินค้าซ้ำกับแถว 1" });
assert.deepEqual(rowProblems([goods({ qty: "1.5" }), phone("2", { sell: "" }), phone("")]),
  { 0: "จำนวนต้องเป็นจำนวนเต็มมากกว่า 0", 1: "ใส่ราคาขาย", 2: "ต้องมี IMEI" });
assert.deepEqual(rowProblems([phone("1", { isLocked: true, price: "" }), phone("1")]), { 1: "IMEI ซ้ำกับแถว 1" }, "a locked row is not checked but still counts");

assert.equal(billTotal([phone("1"), phone("2"), phone("3"), goods()], "", ""), 31200);
assert.equal(billTotal([goods({ qty: "3", price: "0.1" })], "0.1", "0.2"), 0.4);

assert.deepEqual(linePayload(phone("1", { id: "x", isLocked: true })), { id: "x" });
assert.deepEqual(linePayload(goods()), { kind: "product", name: "Case", unit_price: "120", product_id: "p1", qty: 10 });
console.log("purchaseRows ok");
