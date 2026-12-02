const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

// Load utils.js in a sandbox with minimal browser globals
const store = {};
const sandbox = {
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => (store[k] = String(v)),
    removeItem: (k) => delete store[k],
  },
  document: { querySelector: () => null, createElement: () => ({ classList: { add(){} }, style: {} }), body: { appendChild(){} } },
  console,
};
const code = fs.readFileSync(__dirname + "/../src/utils.js", "utf8");
vm.runInNewContext(code + "\n;this.__api = { escapeHtml, toJalali, formatPersianDate, getDueInfo, isValidFutureDate, getCategories, addCategory };", sandbox);
const api = sandbox.__api;

// XSS escaping
assert.strictEqual(api.escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
console.log("PASS escapeHtml");

// Jalali conversion — known reference dates
assert.deepEqual(api.toJalali(2026, 12, 3), [1405, 9, 12]); // today
assert.deepEqual(api.toJalali(2024, 3, 20), [1403, 1, 1]);  // Nowruz
assert.deepEqual(api.toJalali(2025, 3, 21), [1404, 1, 1]);
console.log("PASS toJalali");

assert.strictEqual(api.formatPersianDate("2026-12-03"), "12/09/1405");
console.log("PASS formatPersianDate");

// Due info states
const now = new Date("2026-12-03T12:00:00");
assert.strictEqual(api.getDueInfo({ dueDate: "2026-12-01", status: "inprogress" }, now).cls, "due-overdue");
assert.strictEqual(api.getDueInfo({ dueDate: "2026-12-03", status: "inprogress" }, now).cls, "due-soon");
assert.strictEqual(api.getDueInfo({ dueDate: "2026-12-20", status: "inprogress" }, now).cls, "due-normal");
assert.strictEqual(api.getDueInfo({ dueDate: "2026-12-01", status: "done" }, now).cls, "due-done");
assert.strictEqual(api.getDueInfo({}, now), null);
console.log("PASS getDueInfo");

// Date validation
assert.strictEqual(api.isValidFutureDate("2027-01-01"), true);
assert.strictEqual(api.isValidFutureDate("2020-01-01"), false);
assert.strictEqual(api.isValidFutureDate("bad-date"), false);
assert.strictEqual(api.isValidFutureDate("2027-02-30"), false); // not a real date
assert.strictEqual(api.isValidFutureDate("2020-01-01", true), true); // allowPast for edit
console.log("PASS isValidFutureDate");

// Categories
let cats = api.getCategories();
assert.deepEqual(cats, ["کاری", "شخصی", "مطالعه", "ورزش"]);
assert.strictEqual(api.addCategory("سفر").ok, true);
assert.ok(api.getCategories().includes("سفر"));
assert.strictEqual(api.addCategory("سفر").ok, false); // duplicate rejected
console.log("PASS categories");

console.log("\nAll utils tests passed ✔");
