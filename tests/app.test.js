const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { JSDOM } = require("jsdom");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const utilsSrc = fs.readFileSync(path.join(root, "src/utils.js"), "utf8");
const scriptSrc = fs.readFileSync(path.join(root, "src/script.js"), "utf8");

function boot() {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
  const w = dom.window;
  // minimal polyfills for jsdom gaps used by the app
  if (!w.URL.createObjectURL) w.URL.createObjectURL = () => "blob:fake";
  if (!w.URL.revokeObjectURL) w.URL.revokeObjectURL = () => {};
  w.eval(utilsSrc);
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
  d.querySelector(".due-input").value = "2026-12-20";
  click(w, d.querySelector(".done"));
  const due = d.querySelector(".task-due");
  assert.ok(due && due.textContent.includes("1405"), "jalali year in badge: " + (due && due.textContent));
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

console.log("\nAll integration tests passed ✔");
