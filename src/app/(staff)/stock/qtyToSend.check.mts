import assert from "node:assert/strict";
import { qtyToSend } from "./qtyToSend.ts";

// deepEqual (strict) also fails on a key that is present but undefined
assert.deepEqual(qtyToSend(5, "5"), {});
assert.deepEqual(qtyToSend(5, "7"), { qty: 7, expected_qty: 5 });
assert.deepEqual(qtyToSend(5, "0"), { qty: 0, expected_qty: 5 });
assert.deepEqual(qtyToSend(null, "3"), { qty: 3 });
assert.deepEqual(qtyToSend(null, "0"), { qty: 0 });
console.log("qtyToSend.check ok");
