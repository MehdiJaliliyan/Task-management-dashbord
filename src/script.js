const themeToggle = document.querySelector(".theme-toggle");
const root = document.querySelector("html");
const addButton = document.querySelector(".add-button");
const addTaskCart = document.querySelector(".popup-container");
const cancelBtn = document.querySelector(".cancel");
const doneBtn = document.querySelector(".done");
const cover = document.querySelector(".cover");
const taskList = document.querySelector(".task-list");
const taskInput = document.querySelector(".task-input");
const dueInput = document.querySelector(".due-input");
const subjectsWrap = document.querySelector(".subjects-add");
const subjectsEditWrap = document.querySelector(".subjects-edit");
const newCatInput = document.querySelector(".new-cat-input");
const addCatBtn = document.querySelector(".add-cat-btn");

// Due-date inputs: with the Jalali picker the ISO date lives in dataset.iso and
// the visible value is Persian text; without it, input.value is the ISO date.
function getDue(input) {
  return input.dataset.iso !== undefined ? input.dataset.iso : input.value;
}
function setDue(input, iso) {
  if (input._jalaliPicker) input._jalaliPicker.setValue(iso);
  else input.value = iso || "";
}

let filterValue = 0;
let navbarValue = "";
let searchInputValue = "";

// dark theme toggle
themeToggle.addEventListener("click", () => {
  const theme = getTheme();
  saveTheme(theme === 1 || theme === "1" ? 0 : 1);
  setTheme();
});

function setTheme() {
  const theme = getTheme();
  if (theme === 1 || theme === "1") {
    root.classList.add("dark-theme");
  } else {
    root.classList.remove("dark-theme");
  }
}

setTheme();

function saveTheme(theme) {
  try {
    localStorage.setItem("theme-dashboard", JSON.stringify(theme));
  } catch (e) {
    showToast("ذخیره‌سازی ناموفق بود (localStorage پر یا غیرقابل دسترس).", "error");
  }
}

function getTheme() {
  try {
    return JSON.parse(localStorage.getItem("theme-dashboard")) || [];
  } catch (e) {
    return [];
  }
}

// ---------- Categories (dynamic chips in popups + navbar) ----------
function rebuildCategoryUI() {
  // popup chips — re-query live node lists after rebuilding
  subjectsWrap.innerHTML = "";
  renderSubjectChips(subjectsWrap, "subject");
  subjectsEditWrap.innerHTML = "";
  renderSubjectChips(subjectsEditWrap, "subject-edit");
  bindChipSelection(subjectsWrap, ".subject");
  bindChipSelection(subjectsEditWrap, ".subject-edit");
  buildNavbarCategories();
}

// Event delegation for chip selection (no per-chip listeners to stack)
function bindChipSelection(container, selector) {
  container.onclick = (e) => {
    const chip = e.target.closest(selector);
    if (!chip) return;
    container.querySelectorAll(".select").forEach((el) => el.classList.remove("select"));
    chip.classList.add("select");
  };
}

function selectedChipText(container, selector) {
  const sel = container.querySelector(`${selector}.select`);
  return sel ? sel.textContent.trim() : null;
}

function clearChipSelection(container) {
  container.querySelectorAll(".select").forEach((el) => el.classList.remove("select"));
}

function buildNavbarCategories() {
  const group = document.querySelector(".nav-group");
  group.querySelectorAll(".nav-button:not(.all)").forEach((b) => b.remove());
  getCategories().forEach((name) => {
    const btn = document.createElement("button");
    btn.className = "nav-button cat-filter";
    btn.textContent = name;
    group.appendChild(btn);
  });
}

// add custom category
addCatBtn.addEventListener("click", () => {
  const name = newCatInput.value.trim();
  if (name.length < 3) {
    showToast("نام دسته باید حداقل ۳ کاراکتر باشد.", "error");
    return;
  }
  const res = addCategory(name);
  if (!res.ok) {
    showToast(res.msg, "error");
    return;
  }
  newCatInput.value = "";
  rebuildCategoryUI();
  showToast(`دسته «${name}» اضافه شد.`, "success");
});

newCatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addCatBtn.click();
});

rebuildCategoryUI();

// show add task popup
addButton.addEventListener("click", () => {
  openPopup(addTaskCart);
});

// close button
cancelBtn.addEventListener("click", () => {
  closePopups();
  clearChipSelection(subjectsWrap);
  taskInput.value = "";
  setDue(dueInput, "");
});

// add task
doneBtn.addEventListener("click", () => {
  const value = taskInput.value.trim();
  if (value.length < 3) {
    showToast("عنوان وظیفه باید حداقل ۳ کاراکتر باشد.", "error");
    return;
  }
  const subject = selectedChipText(subjectsWrap, ".subject");
  if (!subject) {
    showToast("لطفاً یک دسته انتخاب کنید.", "error");
    return;
  }
  const due = getDue(dueInput);
  if (due && !isValidFutureDate(due)) {
    showToast("تاریخ سررسید نامعتبر است یا در گذشته قرار دارد.", "error");
    return;
  }

  const newTask = {
    id: new Date().getTime(),
    text: value,
    subject,
    status: "inprogress",
    dueDate: due || null,
    createAt: new Date().toISOString(),
  };

  updateTasks(newTask);
  closePopups();
  taskInput.value = "";
  setDue(dueInput, "");
  clearChipSelection(subjectsWrap);
});

// ---------- Rendering ----------
var displayTasks = () => {
  let tasks = getTasks();

  if (searchInputValue.length !== 0) {
    const q = searchInputValue.toLowerCase();
    tasks = tasks.filter(
      (t) => t.text.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q)
    );
  }

  if (navbarValue !== "") {
    tasks = tasks.filter((t) => t.subject === navbarValue);
  }

  if (filterValue !== 0) {
    tasks = tasks.filter((t) =>
      filterValue === 1 ? t.status === "done" : t.status === "inprogress"
    );
  }

  const frag = document.createDocumentFragment();
  tasks.forEach((task) => {
    const item = document.createElement("div");
    item.className = `task-item${task.status === "done" ? " checked" : ""}`;
    item.dataset.id = task.id;

    const due = getDueInfo(task);
    item.innerHTML = `
      <div class="task-checkbox${task.status === "done" ? " checked" : ""}" data-action="check">${
        task.status === "done"
          ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>`
          : ""
      }</div>
      <div class="task-content">
        <div class="task-title${task.status === "done" ? " checked" : ""}">${escapeHtml(task.text)}</div>
        <div class="task-meta">
          <span class="task-category">${escapeHtml(task.subject)}</span>
          ${
            due
              ? `<span class="task-due ${due.cls}" title="${escapeHtml(due.title)}">${due.text}</span>`
              : ""
          }
        </div>
      </div>
      <div class="task-actions">
        <button class="action-button edit" title="ویرایش وظیفه" data-action="edit">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
          </svg>
        </button>
        <button class="action-button delete" title="حذف وظیفه" data-action="delete">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>`;
    frag.appendChild(item);
  });

  taskList.innerHTML = "";
  if (tasks.length === 0) {
    taskList.innerHTML = `<div class="empty-state">وظیفه‌ای برای نمایش وجود ندارد.</div>`;
  }
  taskList.appendChild(frag);
};

// Event delegation for check / edit / delete (single listener, no inline onclick)
taskList.addEventListener("click", (e) => {
  const actionEl = e.target.closest("[data-action]");
  if (!actionEl) return;
  const item = actionEl.closest(".task-item");
  if (!item) return;
  const id = +item.dataset.id;
  const action = actionEl.dataset.action;
  if (action === "check") checkTask(id);
  else if (action === "delete") deleteTask(id);
  else if (action === "edit") editTask(id);
});

function updateTasks(task) {
  const tasks = getTasks();
  tasks.unshift(task);
  saveTasks(tasks);
  displayTasks();
  chartHandler();
}

function checkTask(id) {
  const tasks = getTasks();
  tasks.forEach((t) => {
    if (t.id === id) {
      t.status = t.status === "inprogress" ? "done" : "inprogress";
    }
  });
  saveTasks(tasks);
  displayTasks();
  chartHandler();
}

// delete with undo (toast action restores the removed task)
function deleteTask(id) {
  let tasks = getTasks();
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) return;
  const [removed] = tasks.splice(index, 1);
  saveTasks(tasks);
  displayTasks();
  chartHandler();
  showToast("وظیفه حذف شد.", "info", {
    label: "بازگردانی",
    onClick: () => {
      const current = getTasks();
      current.splice(Math.min(index, current.length), 0, removed);
      saveTasks(current);
      displayTasks();
      chartHandler();
      showToast("وظیفه بازگردانده شد.", "success");
    },
  });
}

// ---------- Edit popup ----------
const editTaskCart = document.querySelector(".popup-container-edit");
const editDoneBtn = document.querySelector(".edit-done");
const editCancelBtn = document.querySelector(".edit-cancel");
const editInput = document.querySelector(".task-input-edit");
const editDueInput = document.querySelector(".due-input-edit");

let editingTaskId = null;

function openPopup(popup) {
  popup.style.display = "block";
  cover.classList.add("disabled");
}

function closePopups() {
  addTaskCart.style.display = "none";
  editTaskCart.style.display = "none";
  cover.classList.remove("disabled");
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePopups();
});

cover.addEventListener("click", (e) => {
  if (e.target === cover) closePopups();
});

function editTask(id) {
  const tasks = getTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  editingTaskId = id;

  openPopup(editTaskCart);
  editInput.value = task.text;
  setDue(editDueInput, task.dueDate || "");
  clearChipSelection(subjectsEditWrap);
  subjectsEditWrap.querySelectorAll(".subject-edit").forEach((s) => {
    if (s.textContent.trim() === task.subject) s.classList.add("select");
  });
}

editDoneBtn.addEventListener("click", () => {
  if (editingTaskId === null) return;
  const value = editInput.value.trim();
  if (value.length < 3) {
    showToast("عنوان وظیفه باید حداقل ۳ کاراکتر باشد.", "error");
    return;
  }
  const subject = selectedChipText(subjectsEditWrap, ".subject-edit");
  if (!subject) {
    showToast("لطفاً یک دسته انتخاب کنید.", "error");
    return;
  }
  const due = getDue(editDueInput);
  if (due && !isValidFutureDate(due, true)) {
    showToast("تاریخ سررسید نامعتبر است.", "error");
    return;
  }

  const tasks = getTasks();
  const task = tasks.find((t) => t.id === editingTaskId);
  if (task) {
    task.text = value;
    task.subject = subject;
    task.dueDate = due || null;
    saveTasks(tasks);
  }
  editingTaskId = null;
  clearChipSelection(subjectsEditWrap);
  editInput.value = "";
  setDue(editDueInput, "");
  closePopups();
  displayTasks();
  chartHandler();
  showToast("وظیفه به‌روزرسانی شد.", "success");
});

editCancelBtn.addEventListener("click", () => {
  editingTaskId = null;
  clearChipSelection(subjectsEditWrap);
  editInput.value = "";
  setDue(editDueInput, "");
  closePopups();
});

// ---------- Search ----------
const searchInput = document.querySelector(".search-input");

searchInput.addEventListener("input", (e) => {
  searchInputValue = e.target.value.trim();
  displayTasks();
});

// ---------- Stats / progress chart ----------
const progressText = document.querySelector(".progress-text");
const circleProgress = document.querySelector(".circle-progress");

const totalValue = document.querySelector("#total");
const pendingValue = document.querySelector("#pending");
const completedValue = document.querySelector("#completed");

function chartHandler() {
  const tasks = getTasks();

  const pendingCount = tasks.filter((t) => t.status === "inprogress").length;
  const completedCount = tasks.filter((t) => t.status === "done").length;

  totalValue.innerText = tasks.length;
  pendingValue.innerText = pendingCount;
  completedValue.innerText = completedCount;

  progressText.innerText =
    tasks.length !== 0
      ? "%" + Math.floor((100 / tasks.length) * completedCount)
      : "%0";
  circleProgress.style.strokeDashoffset =
    tasks.length !== 0
      ? Math.floor(330 - (330 / tasks.length) * completedCount)
      : 330;
}

chartHandler();

// ---------- Status filters ----------
const filterBtn = [...document.querySelectorAll(".filter-btn")];

filterBtn.forEach((e) => {
  e.addEventListener("click", () => {
    if (e.id === "done") filterValue = 1;
    else if (e.id === "inprogress") filterValue = 2;
    else filterValue = 0;
    filterBtn.forEach((b) => b.classList.remove("active"));
    e.classList.add("active");
    displayTasks();
  });
});

// ---------- Navbar category filters (delegation) ----------
const navGroup = document.querySelector(".nav-group");

navGroup.addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-button");
  if (!btn) return;
  navbarValue = btn.classList.contains("all") ? "" : btn.textContent.trim();
  navGroup.querySelectorAll(".active").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  displayTasks();
});

// ---------- Storage ----------
function saveTasks(tasks) {
  try {
    localStorage.setItem("Tasks-dashboard", JSON.stringify(tasks));
  } catch (err) {
    showToast("ذخیره وظایف در حافظه محلی ناموفق بود.", "error");
  }
}

function getTasks() {
  try {
    return JSON.parse(localStorage.getItem("Tasks-dashboard")) || [];
  } catch (e) {
    return [];
  }
}

// ---------- Backup / restore buttons ----------
document.querySelector(".backup-download").addEventListener("click", downloadBackup);

const restoreInput = document.querySelector(".backup-restore");
document.querySelector(".backup-restore-btn").addEventListener("click", () => {
  restoreInput.value = "";
  restoreInput.click();
});
restoreInput.addEventListener("change", () => {
  if (restoreInput.files[0]) readBackupFile(restoreInput.files[0]);
});

displayTasks();
