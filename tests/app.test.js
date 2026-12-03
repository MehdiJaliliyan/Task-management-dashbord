const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const utilsSrc = fs.readFileSync(path.join(root, "src/utils.js"), "utf8");
const scriptSrc = fs.readFileSync(path.join(root, "src/script.js"), "utf8");
const pickerSrc = fs.readFileSync(path.join(root, "src/jalali-picker.js"), "utf8");

// Dates relative to "today" so the tests never expire
const iso = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function boot({ picker = false } = {}) {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
  const w = dom.window;
  // minimal polyfills for jsdom gaps used by the app
  if (!w.URL.createObjectURL) w.URL.createObjectURL = () => "blob:fake";
  if (!w.URL.revokeObjectURL) w.URL.revokeObjectURL = () => {};
  w.eval(utilsSrc);
  if (picker) {
    w.eval(pickerSrc);
    w.initJalaliPickers(); // jsdom never fires DOMContentLoaded for us here
  }
  w.eval(scriptSrc);
  return { dom, w, d: w.document };
}

function click(w, el) { el.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); }
function setVal(w, el, v) { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); }
function toasts(d) { return [...d.querySelectorAll(".toast")].map(t => t.textContent); }

// ---- 1. XSS-safe rendering ----
{
  const { w, d } = boot();
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), '<img src=x onerror=alert(1)>hack');
  d.querySelector(".subject").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  click(w, d.querySelector(".done"));
  const title = d.querySelector(".task-title");
  assert.ok(title, "task rendered");
  assert.strictEqual(title.innerHTML, "&lt;img src=x onerror=alert(1)&gt;hack");
  assert.strictEqual(d.querySelectorAll(".task-item img").length, 0);
  console.log("PASS XSS-safe render");
}

// ---- 2. Missing category -> toast (no crash, no alert) ----
{
  const { w, d } = boot();
  let alerted = false; w.alert = () => { alerted = true; };
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "valid task text");
  click(w, d.querySelector(".done"));
  assert.ok(!alerted, "must not use alert");
  assert.ok(toasts(d).some(t => t.includes("دسته")), "category toast shown");
  assert.strictEqual(d.querySelectorAll(".task-item").length, 0);
  console.log("PASS missing-category toast");
}

// ---- 3. Custom category flows into popup + navbar ----
{
  const { w, d } = boot();
  click(w, d.querySelector(".add-button"));
  const catInput = d.querySelector(".new-cat-input");
  catInput.value = "سفر";
  click(w, d.querySelector(".add-cat-btn"));
  assert.ok([...d.querySelectorAll(".subjects-add .subject")].some(s => s.textContent === "سفر"));
  assert.ok([...d.querySelectorAll(".nav-group .nav-button")].some(b => b.textContent === "سفر"));
  // duplicate rejected
  catInput.value = "سفر";
  click(w, d.querySelector(".add-cat-btn"));
  assert.strictEqual(d.querySelectorAll('.nav-group .cat-filter').length, 5);
  console.log("PASS custom categories");
}

// ---- 4. Due date validation + Jalali badge ----
{
  const { w, d } = boot();
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "با ددلاین");
  click(w, d.querySelector(".subject"));
  d.querySelector(".due-input").value = "2020-01-01";
  click(w, d.querySelector(".done"));
  assert.strictEqual(d.querySelectorAll(".task-item").length, 0, "past date rejected");
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "با ددلاین");
  click(w, d.querySelector(".subject"));
  d.querySelector(".due-input").value = iso(10);
  click(w, d.querySelector(".done"));
  const due = d.querySelector(".task-due");
  assert.ok(due && due.textContent.includes(w.formatPersianDate(iso(10))), "jalali date in badge: " + (due && due.textContent));
  console.log("PASS due date");
}

// ---- 5. Delete with undo restores task ----
{
  const { w, d } = boot();
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "حذف‌شدنی");
  click(w, d.querySelector(".subject"));
  click(w, d.querySelector(".done"));
  assert.strictEqual(d.querySelectorAll(".task-item").length, 1);
  click(w, d.querySelector('.action-button.delete'));
  assert.strictEqual(d.querySelectorAll(".task-item").length, 0);
  const undoBtn = d.querySelector(".toast-action");
  assert.ok(undoBtn, "undo button present");
  click(w, undoBtn);
  assert.strictEqual(d.querySelectorAll(".task-item").length, 1, "restored after undo");
  console.log("PASS delete + undo");
}

// ---- 6. Edit saves exactly once (no listener stacking) ----
{
  const { w, d } = boot();
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "اولین متن");
  click(w, d.querySelector(".subject"));
  click(w, d.querySelector(".done"));
  // open edit twice on different tasks would stack old handlers; simulate repeated edits
  for (const newText of ["متن دوم", "متن سوم"]) {
    click(w, d.querySelector('.action-button.edit'));
    setVal(w, d.querySelector(".task-input-edit"), newText);
    click(w, d.querySelector(".edit-done"));
  }
  assert.strictEqual(d.querySelector(".task-title").textContent, "متن سوم");
  assert.strictEqual(JSON.parse(w.localStorage.getItem("Tasks-dashboard")).length, 1, "still one task");
  console.log("PASS edit single-save");
}

// ---- 7. Navbar filter uses dynamic categories ----
{
  const { w, d } = boot();
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "تسک ورزشی");
  click(w, d.querySelectorAll(".subjects-add .subject")[3]); // ورزش
  click(w, d.querySelector(".done"));
  click(w, d.querySelector(".add-button"));
  setVal(w, d.querySelector(".task-input"), "تسک کاری");
  click(w, d.querySelectorAll(".subjects-add .subject")[0]); // کاری
  click(w, d.querySelector(".done"));
  const navWork = [...d.querySelectorAll(".nav-group .nav-button")].find(b => b.textContent === "کاری");
  click(w, navWork);
  assert.strictEqual(d.querySelectorAll(".task-item").length, 1);
  assert.strictEqual(d.querySelector(".task-title").textContent, "تسک کاری");
  console.log("PASS navbar category filter");
}

// ---- 8. Backup restore ----
{
  const { w, d } = boot();
  const backup = JSON.stringify({
    app: "task-manager-dashboard",
    tasks: [{ id: 1, text: "بازیابی‌شده", subject: "کاری", status: "inprogress", dueDate: null, createAt: new Date().toISOString() }],
    categories: ["کاری", "شخصی", "مطالعه", "ورزش", "فوری"],
  });
  w.applyBackup(backup);
  assert.strictEqual(d.querySelectorAll(".task-item").length, 1);
  assert.strictEqual(d.querySelector(".task-title").textContent, "بازیابی‌شده");
  assert.ok([...d.querySelectorAll(".nav-group .nav-button")].some(b => b.textContent === "فوری"));
  w.applyBackup("{invalid json");
  assert.ok(toasts(d).some(t => t.includes("نامعتبر") || t.includes("معتبر نیست")));
  console.log("PASS backup/restore");
}

// ---- 9. Restore: malformed items skipped, existing data needs confirmation ----
{
  const { w, d } = boot();
  const task = (id, text) => ({ id, text, subject: "کاری", status: "inprogress", dueDate: null, createAt: new Date().toISOString() });
  // first restore into an empty app: applied directly; the bad item is skipped, not fatal
  w.applyBackup(JSON.stringify({ tasks: [task(1, "اولی"), { id: 2 }] }));
  assert.strictEqual(d.querySelectorAll(".task-item").length, 1);
  assert.ok(toasts(d).some(t => t.includes("1 مورد نامعتبر")), "skipped count reported");

  // restoring again over existing data: nothing changes until the user confirms
  w.applyBackup(JSON.stringify({ tasks: [task(10, "جایگزین۱"), task(11, "جایگزین۲")] }));
  assert.strictEqual(d.querySelectorAll(".task-item").length, 1, "not replaced yet");
  assert.strictEqual(d.querySelector(".task-title").textContent, "اولی");
  const confirmBtn = [...d.querySelectorAll(".toast-action")].find(b => b.textContent === "جایگزین کن");
  assert.ok(confirmBtn, "confirm button shown");
  click(w, confirmBtn);
  assert.strictEqual(d.querySelectorAll(".task-item").length, 2, "replaced after confirm");

  // a file with no valid tasks must not wipe anything
  w.applyBackup(JSON.stringify({ tasks: [{ nonsense: true }] }));
  assert.strictEqual(d.querySelectorAll(".task-item").length, 2);
  assert.ok(toasts(d).some(t => t.includes("هیچ وظیفه معتبری")));
  console.log("PASS backup validation + confirm");
}

// ---- 10. Jalali picker is wired into the add / edit flow ----
{
  const { w, d } = boot({ picker: true });
  const dueEl = d.querySelector(".due-input");
  const picker = dueEl._jalaliPicker;
  assert.ok(picker, "picker attached to add popup input");
  assert.ok(d.querySelector(".due-input-edit")._jalaliPicker, "picker attached to edit popup input");

  // open popup + picker, pick "today"
  click(w, d.querySelector(".add-button"));
  click(w, dueEl);
  assert.strictEqual(d.querySelector(".jalali-picker").hidden, false, "calendar opens");
  click(w, d.querySelector(".jp-today"));
  assert.strictEqual(dueEl.dataset.iso, iso(0), "ISO stored for the app");
  assert.ok(/[۰-۹]/.test(dueEl.value), "visible value is Persian: " + dueEl.value);

  // Escape closes only the calendar, not the whole popup
  click(w, dueEl);
  dueEl.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.strictEqual(d.querySelector(".jalali-picker").hidden, true);
  assert.strictEqual(d.querySelector(".popup-container").style.display, "block", "popup still open");

  // save the task: due date used, form reset (no stale date left in the picker)
  setVal(w, d.querySelector(".task-input"), "با تقویم شمسی");
  click(w, d.querySelector(".subject"));
  click(w, d.querySelector(".done"));
  const badge = d.querySelector(".task-due");
  assert.ok(badge && badge.textContent.includes(w.formatPersianDate(iso(0))), "badge shows jalali date");
  assert.strictEqual(dueEl.value, "");
  assert.strictEqual(dueEl.dataset.iso, "");

  // edit popup shows the existing date in Persian, and clearing it works
  click(w, d.querySelector(".action-button.edit"));
  const editEl = d.querySelector(".due-input-edit");
  assert.strictEqual(editEl.dataset.iso, iso(0));
  assert.ok(/[۰-۹]/.test(editEl.value));
  click(w, editEl);
  click(w, d.querySelectorAll(".jp-clear")[1]);
  click(w, d.querySelector(".edit-done"));
  assert.strictEqual(d.querySelector(".task-due"), null, "due date removed");
  console.log("PASS jalali picker integration");
}

console.log("\nAll integration tests passed ✔");
