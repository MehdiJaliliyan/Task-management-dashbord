// ---------- Utilities: escape, date, categories, toast, backup ----------

// Escape HTML to prevent XSS when rendering user input
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Gregorian -> Jalali (Persian) conversion (standard algorithm)
function toJalali(gy, gm, gd) {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy;
  if (gy > 1600) {
    jy = 979;
    gy -= 1600;
  } else {
    jy = 0;
    gy -= 621;
  }
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

function formatPersianDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  const [jy, jm, jd] = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return `${jd}/${String(jm).padStart(2, "0")}/${jy}`;
}

// Returns due-date info for rendering: text, css class, title tooltip
function getDueInfo(task, now = new Date()) {
  if (!task.dueDate) return null;
  const due = new Date(task.dueDate + "T23:59:59");
  if (isNaN(due.getTime())) return null;
  const dayMs = 24 * 60 * 60 * 1000;
  const diffDays = Math.ceil((due - now) / dayMs);
  const label = `📅 ${formatPersianDate(task.dueDate)}`;
  if (task.status === "done") return { cls: "due-done", text: label, title: "انجام‌شده" };
  if (diffDays < 0)
    return { cls: "due-overdue", text: label, title: `${Math.abs(diffDays)} روز تأخیر` };
  if (diffDays === 0) return { cls: "due-soon", text: `${label} (امروز)`, title: "مهلت امروز تمام می‌شود" };
  if (diffDays <= 2) return { cls: "due-soon", text: label, title: `${diffDays} روز تا مهلت` };
  return { cls: "due-normal", text: label, title: `${diffDays} روز تا مهلت` };
}

// Validate a YYYY-MM-DD date string (real calendar date, not in the past)
function isValidFutureDate(dateStr, allowPast = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 23, 59, 59);
  // reject non-real dates like 2027-02-30 (JS rolls them over to March)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d)
    return false;
  if (!allowPast && dt < new Date()) return false;
  return true;
}

// ---------- Custom categories ----------
const DEFAULT_CATEGORIES = ["کاری", "شخصی", "مطالعه", "ورزش"];

function getCategories() {
  try {
    const saved = JSON.parse(localStorage.getItem("categories-dashboard"));
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (e) {}
  return [...DEFAULT_CATEGORIES];
}

function saveCategories(cats) {
  localStorage.setItem("categories-dashboard", JSON.stringify(cats));
}

function addCategory(name) {
  const cats = getCategories();
  if (cats.includes(name)) return { ok: false, msg: "این دسته از قبل وجود دارد." };
  cats.push(name);
  saveCategories(cats);
  return { ok: true };
}

// Render category chips into a container with a given class name
function renderSubjectChips(container, chipClass) {
  const cats = getCategories();
  const frag = document.createDocumentFragment();
  cats.forEach((name) => {
    const span = document.createElement("span");
    span.className = chipClass;
    span.textContent = name;
    frag.appendChild(span);
  });
  container.appendChild(frag);
}

// ---------- Toast notifications (replaces alert) ----------
function showToast(message, type = "info", action = null) {
  let wrap = document.querySelector(".toast-container");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "toast-container";
    document.body.appendChild(wrap);
  }
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  const msg = document.createElement("span");
  msg.textContent = message;
  toast.appendChild(msg);

  let timer;
  const remove = () => {
    clearTimeout(timer);
    toast.classList.add("hide");
    setTimeout(() => toast.remove(), 300);
  };

  if (action) {
    const btn = document.createElement("button");
    btn.className = "toast-action";
    btn.textContent = action.label;
    btn.addEventListener("click", () => {
      action.onClick();
      remove();
    });
    toast.appendChild(btn);
  }

  wrap.appendChild(toast);
  timer = setTimeout(remove, action ? 6000 : 3500);
}

// ---------- Backup / restore (JSON export & import) ----------
function downloadBackup() {
  const data = {
    app: "task-manager-dashboard",
    exportedAt: new Date().toISOString(),
    tasks: getTasks(),
    categories: getCategories(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tasks-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("پشتیبان با موفقیت دانلود شد.", "success");
}

const TASK_STATUSES = ["inprogress", "done"];

// Pure function: checks a parsed backup object and returns clean data.
// Invalid tasks are skipped (and counted) instead of breaking the app.
// -> { ok: true, tasks, categories, skipped }  |  { ok: false, msg }
function validateBackup(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.tasks)) {
    return { ok: false, msg: "ساختار فایل پشتیبان نامعتبر است (بخش tasks یافت نشد)." };
  }
  const seen = new Set();
  const tasks = [];
  let skipped = 0;
  data.tasks.forEach((t) => {
    const valid =
      t &&
      typeof t === "object" &&
      Number.isFinite(t.id) &&
      !seen.has(t.id) &&
      typeof t.text === "string" &&
      t.text.trim().length > 0 &&
      typeof t.subject === "string" &&
      t.subject.trim().length > 0 &&
      TASK_STATUSES.includes(t.status) &&
      (t.dueDate == null || t.dueDate === "" || (typeof t.dueDate === "string" && isValidFutureDate(t.dueDate, true)));
    if (!valid) {
      skipped++;
      return;
    }
    seen.add(t.id);
    tasks.push({
      id: t.id,
      text: t.text.trim(),
      subject: t.subject.trim(),
      status: t.status,
      dueDate: t.dueDate || null,
      createAt: typeof t.createAt === "string" ? t.createAt : new Date().toISOString(),
    });
  });
  if (data.tasks.length > 0 && tasks.length === 0) {
    return { ok: false, msg: "هیچ وظیفه معتبری در فایل پشتیبان پیدا نشد." };
  }

  // categories: use the file's list (or the current one) + any category used by a task
  let categories = Array.isArray(data.categories)
    ? data.categories.filter((c) => typeof c === "string" && c.trim()).map((c) => c.trim())
    : [];
  if (categories.length === 0) categories = getCategories();
  tasks.forEach((t) => {
    if (!categories.includes(t.subject)) categories.push(t.subject);
  });
  categories = [...new Set(categories)];

  return { ok: true, tasks, categories, skipped };
}

function commitBackup(result) {
  saveTasks(result.tasks);
  saveCategories(result.categories);
  rebuildCategoryUI();
  displayTasks();
  chartHandler();
  const skippedNote = result.skipped ? ` — ${result.skipped} مورد نامعتبر نادیده گرفته شد` : "";
  showToast(`بازیابی انجام شد (${result.tasks.length} وظیفه)${skippedNote}.`, "success");
}

function applyBackup(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    showToast("فایل پشتیبان معتبر نیست.", "error");
    return;
  }
  const result = validateBackup(data);
  if (!result.ok) {
    showToast(result.msg, "error");
    return;
  }
  const current = getTasks().length;
  if (current === 0) {
    commitBackup(result);
    return;
  }
  // Restore replaces everything: ask first (toast with a confirm button, no alert)
  showToast(
    `${result.tasks.length} وظیفه در فایل هست. بازیابی، ${current} وظیفه فعلی را جایگزین می‌کند.`,
    "info",
    { label: "جایگزین کن", onClick: () => commitBackup(result) }
  );
}

function readBackupFile(file) {
  const reader = new FileReader();
  reader.onload = () => applyBackup(String(reader.result));
  reader.onerror = () => showToast("خواندن فایل ناموفق بود.", "error");
  reader.readAsText(file);
}
