import assert from "node:assert/strict";
import { escapedSearchTerm, orIlike, pageCount, pageRange } from "./pagination.ts";

assert.deepEqual(pageRange(1, 25), { from: 0, to: 24 });
assert.deepEqual(pageRange(0, 10), { from: 0, to: 9 });
assert.equal(pageCount(0, 25), 1);
assert.equal(pageCount(51, 25), 3);

assert.equal(escapedSearchTerm("  "), "");
assert.equal(escapedSearchTerm("100%_off\\x"), "100\\%\\_off\\\\x");

assert.equal(orIlike(["name", "code"], "   "), null);
assert.equal(orIlike([], "iphone"), null);
assert.equal(
  orIlike(["name", "code"], "iPhone 16"),
  'name.ilike."%iPhone 16%",code.ilike."%iPhone 16%"',
);
// Commas and parentheses must be safely enclosed in double quotes (never breaking PostgREST `.or(...)`).
assert.equal(
  orIlike(["name", "code"], 'case, (pro) "max"'),
  'name.ilike."%case, (pro) \\"max\\"%",code.ilike."%case, (pro) \\"max\\"%"',
);
// LIKE wildcards (`%`, `_`) and backslashes are escaped for Postgres and then escaped for PostgREST quotes.
assert.equal(
  orIlike(["name"], "50%_a\\b"),
  'name.ilike."%50\\\\%\\\\_a\\\\\\\\b%"',
);

console.log("pagination.check ok");
