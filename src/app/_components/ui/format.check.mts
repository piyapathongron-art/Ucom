import assert from "node:assert/strict";
import { formatBaht, ITEM_KIND_LABEL, itemKindLabel, MINUS_SIGN } from "./format.ts";

// Standard integer formatting
assert.equal(formatBaht(0), "฿0");
assert.equal(formatBaht(1200), "฿1,200");
assert.equal(formatBaht(1234567), "฿1,234,567");
assert.equal(formatBaht("2500"), "฿2,500");

// True minus (U+2212), never ASCII hyphen-minus
assert.equal(formatBaht(-1200), `${MINUS_SIGN}฿1,200`);
assert.equal(formatBaht(-1200).startsWith("\u2212฿"), true);
assert.equal(formatBaht(-1200).startsWith("-"), false);

// Negative zero / rounds-to-zero never shows minus sign
assert.equal(formatBaht(-0), "฿0");
assert.equal(formatBaht(-0.001, { decimals: true }), "฿0.00");
assert.equal(formatBaht(-0.4, { decimals: false }), "฿0");

// Signed option
assert.equal(formatBaht(1200, { signed: true }), "+฿1,200");
assert.equal(formatBaht(-1200, { signed: true }), `${MINUS_SIGN}฿1,200`);
assert.equal(formatBaht(0, { signed: true }), "฿0");

// Decimals option (true, false, auto)
assert.equal(formatBaht(1200, { decimals: true }), "฿1,200.00");
assert.equal(formatBaht(1200.5, { decimals: true }), "฿1,200.50");
assert.equal(formatBaht(-57.1, { decimals: true }), `${MINUS_SIGN}฿57.10`);
assert.equal(formatBaht(1200.5, { decimals: false }), "฿1,201");
assert.equal(formatBaht(57.1), "฿57.10");

// Non-finite fallback
assert.equal(formatBaht(Number.NaN), "฿0");
assert.equal(formatBaht(Number.POSITIVE_INFINITY, { decimals: true }), "฿0.00");

// Item kind labels
assert.equal(ITEM_KIND_LABEL.product, "สินค้า");
assert.equal(ITEM_KIND_LABEL.device, "เครื่อง");
assert.equal(ITEM_KIND_LABEL.topup, "เติมเงิน");
assert.equal(ITEM_KIND_LABEL.service, "งานซ่อม");
assert.equal(ITEM_KIND_LABEL.consignment, "ฝากขาย");
assert.equal(itemKindLabel("service"), "งานซ่อม");
assert.equal(itemKindLabel("unknown_kind"), "unknown_kind");

console.log("ui format check ok");
