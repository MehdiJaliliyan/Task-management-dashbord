const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

// Load utils.js + jalali-picker.js in a sandbox (no DOM needed for the date math)
const sandbox = { console };
vm.createContext(sandbox);
const read = (f) => fs.readFileSync(__dirname + "/../src/" + f, "utf8");
vm.runInContext(
  read("utils.js") + "\n" + read("jalali-picker.js") +
    "\nthis.api = { toJalali, jalaliToGregorian, jalaliMonthLength, jalaliFirstWeekday };",
  sandbox
);
const api = sandbox.api;

// Reference: the Persian calendar built into Node's ICU data
const fmt = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", day: "numeric" });
const DAY = 24 * 60 * 60 * 1000;

let checked = 0;
for (let t = Date.UTC(1990, 0, 1); t <= Date.UTC(2070, 11, 31); t += DAY) {
  const g = new Date(t);
  const gy = g.getUTCFullYear(), gm = g.getUTCMonth() + 1, gd = g.getUTCDate();
  const p = Object.fromEntries(fmt.formatToParts(new Date(Date.UTC(gy, gm - 1, gd, 12))).map((x) => [x.type, x.value]));
  const expected = [+p.year, +p.month, +p.day];
  const j = Array.from(api.toJalali(gy, gm, gd)); // Array.from: arrays from the vm sandbox have another prototype
  assert.deepStrictEqual(j, expected, `toJalali ${gy}-${gm}-${gd}`);
  assert.deepStrictEqual(Array.from(api.jalaliToGregorian(...j)), [gy, gm, gd], `round trip ${gy}-${gm}-${gd}`);
  checked++;
}
console.log(`PASS toJalali + jalaliToGregorian match ICU for ${checked} days (1990-2070)`);

// Month lengths: 31 / 30, and Esfand 29 or 30 (leap years 1403 and 1408)
assert.strictEqual(api.jalaliMonthLength(1405, 1), 31);
assert.strictEqual(api.jalaliMonthLength(1405, 7), 30);
assert.strictEqual(api.jalaliMonthLength(1403, 12), 30);
assert.strictEqual(api.jalaliMonthLength(1404, 12), 29);
assert.strictEqual(api.jalaliMonthLength(1408, 12), 30);
// 1 Farvardin 1405 = Saturday 21 March 2026 -> index 0 (Sat=0 .. Fri=6)
assert.strictEqual(api.jalaliFirstWeekday(1405, 1), 0);
assert.strictEqual(api.jalaliFirstWeekday(1405, 9), 1); // 1 Azar 1405 = Sunday 22 Nov 2026 (13 Azar = Fri 4 Dec) -> Sun=1
console.log("PASS month lengths + first weekday");

console.log("\nAll picker tests passed ✔");
