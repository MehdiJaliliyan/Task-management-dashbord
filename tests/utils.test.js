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
vm.runInNewContext(code + "\n;this.__api = { escapeHtml, toJalali, formatPersianDate, getDueInfo, isValidFutureDate, getCategories, addCategory, validateBackup };", sandbox);
const api = sandbox.__api;

// Dates relative to "today" so the tests never expire
const iso = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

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
assert.strictEqual(api.isValidFutureDate(iso(30)), true);
assert.strictEqual(api.isValidFutureDate(iso(-1)), false);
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

// Backup validation
{
  const good = { id: 1, text: "یک وظیفه", subject: "کاری", status: "inprogress", dueDate: null, createAt: "2026-01-01T00:00:00.000Z" };
  const r = api.validateBackup({ tasks: [good], categories: ["کاری", "شخصی"] });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.tasks.length, 1);
  assert.strictEqual(r.skipped, 0);

  // not an object / no tasks array
  assert.strictEqual(api.validateBackup(null).ok, false);
  assert.strictEqual(api.validateBackup([]).ok, false);
  assert.strictEqual(api.validateBackup({ tasks: "x" }).ok, false);

  // malformed items are skipped, valid ones kept, duplicates (same id) dropped
  const mixed = api.validateBackup({
    tasks: [
      good,
      { id: 2, subject: "کاری", status: "done" },                    // no text
      { id: 3, text: "x", subject: "کاری", status: "weird" },        // bad status
      { id: "4", text: "x", subject: "کاری", status: "done" },       // id not a number
      { id: 5, text: "x", subject: "کاری", status: "done", dueDate: "2027-02-30" }, // fake date
      { ...good },                                                    // duplicate id
      null,
    ],
  });
  assert.strictEqual(mixed.ok, true);
  assert.strictEqual(mixed.tasks.length, 1);
  assert.strictEqual(mixed.skipped, 6);

  // everything invalid -> error, not a silent wipe
  assert.strictEqual(api.validateBackup({ tasks: [{ id: 1 }] }).ok, false);
  // empty backup is allowed (user may really want an empty list)
  assert.strictEqual(api.validateBackup({ tasks: [] }).ok, true);

  // categories used by tasks are always present; missing list falls back to current
  const cat = api.validateBackup({ tasks: [{ ...good, subject: "سفر" }], categories: ["کاری"] });
  assert.ok(cat.categories.includes("سفر") && cat.categories.includes("کاری"));
  const noCats = api.validateBackup({ tasks: [good] });
  assert.ok(noCats.categories.includes("کاری"));
  console.log("PASS validateBackup");
}

console.log("\nAll utils tests passed ✔");
