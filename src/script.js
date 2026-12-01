const themeToggle = document.querySelector(".theme-toggle");
const root = document.querySelector("html");
const addButton = document.querySelector(".add-button");
const addTaskCart = document.querySelector(".popup-container");
const cancelBtn = document.querySelector(".cancel");
const doneBtn = document.querySelector(".done");
const cover = document.querySelector(".cover");
const taskList = document.querySelector(".task-list");
const subjects = [...document.getElementsByClassName("subject")];
const taskInput = document.querySelector(".task-input");

let filterValue = 0;
let navbarValue = 0;
let searchInputValue = "";

// dark theme toggle
themeToggle.addEventListener("click", () => {
  const theme = getTheme();
  if (theme === 1 || theme === "1") {
    saveTheme(0);
    setTheme();
  } else {
    saveTheme(1);
    setTheme();
  }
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
  localStorage.setItem("theme-dashboard", JSON.stringify(theme));
}

function getTheme() {
  return JSON.parse(localStorage.getItem("theme-dashboard")) || [];
}

// show add task popup
addButton.addEventListener("click", () => {
  addTaskCart.style.display = "block";
  cover.classList.add("disabled");
});
// close button
cancelBtn.addEventListener("click", () => {
  addTaskCart.style.display = "none";
  cover.classList.remove("disabled");
  clearSubjectBtn();
  taskInput.value = "";
});
// escape HTML to prevent XSS when rendering user input
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// add button
doneBtn.addEventListener("click", () => {
  const value = taskInput.value.trim();
  if (value.length < 3) {
    alert("عنوان وظیفه باید حداقل ۳ کاراکتر باشد.");
    return;
  }
  const selected = subjects.find((e) => e.classList.contains("select"));
  if (!selected) {
    alert("لطفاً یک دسته انتخاب کنید.");
    return;
  }
  const newTask = {
    id: new Date().getTime(),
    text: value,
    subject: selected.innerText,
    status: "inprogress",
    createAt: new Date().toISOString(),
  };

  updateTasks(newTask);
  addTaskCart.style.display = "none";
  cover.classList.remove("disabled");
  taskInput.value = "";
  clearSubjectBtn();
  chartHandler();
});
// add event to subject buttons
subjects.forEach((element) => {
  element.addEventListener("click", () => {
    clearSubjectBtn();
    element.classList.add("select");
  });
});

function clearSubjectBtn() {
  subjects.forEach((e) => {
    if (e.classList[1] === "select") {
      e.classList.remove("select");
    }
  });
}

const displayTasks = () => {
  let tasks = getTasks();

  if (searchInputValue.length !== 0) {
    tasks = tasks.filter((t) => {
      if (t.text.includes(searchInputValue)) return t;
    });
  }

  if (navbarValue !== 0) {
    if (navbarValue === 1) {
      tasks = tasks.filter((t) => t.subject === "کاری");
    } else if (navbarValue === 2) {
      tasks = tasks.filter((t) => t.subject === "شخصی");
    } else if (navbarValue === 3) {
      tasks = tasks.filter((t) => t.subject === "مطالعه");
    } else if (navbarValue === 4) {
      tasks = tasks.filter((t) => t.subject === "ورزش");
    }
  }

  if (filterValue !== 0) {
    if (filterValue === 1) {
      tasks = tasks.filter((t) => t.status === "done");
    } else if (filterValue === 2) {
      tasks = tasks.filter((t) => t.status === "inprogress");
    }
  }

  taskList.innerHTML = "";
  tasks.forEach((task) => {
    taskList.innerHTML += `<div class="task-item ${
      task.status === "done" ? "checked" : ""
    }" id="${task.id}">
    <div class="task-checkbox ${
      task.status === "done" ? "checked" : ""
    }" onclick="checkTask(this)">${
      task.status === "done"
        ? `<svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          stroke-width="3"
        >
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>`
        : ""
    }</div>
    <div class="task-content">
      <div class="task-title ${task.status === "done" ? "checked" : ""}">${escapeHtml(
      task.text
    )}</div>
      <span class="task-category">${escapeHtml(task.subject)}</span>
    </div>
    <div class="task-actions">
      <button class="action-button edit" title="ویرایش وظیفه" onclick="editTask(this)">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
        </svg>
      </button>
      <button class="action-button delete" title="حذف وظیفه" onclick="deleteTask(this)">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
        </svg>
      </button>
    </div>
  </div>`;
  });
};

function updateTasks(task) {
  const tasks = getTasks();
  tasks.unshift(task);
  saveTasks(tasks);
  displayTasks();
  chartHandler();
}

function checkTask(task) {
  const tasks = getTasks();

  tasks.forEach((t) => {
    if (t.id === +task.parentElement.id) {
      t.status = t.status === "inprogress" ? "done" : "inprogress";
    }
  });

  saveTasks(tasks);
  displayTasks();
  chartHandler();
}

function deleteTask(task) {
  let tasks = getTasks();
  tasks = tasks.filter((t) => t.id !== +task.parentElement.parentElement.id);
  saveTasks(tasks);
  displayTasks();
  chartHandler();
}

const editTaskCart = document.querySelector(".popup-container-edit");
const editDoneBtn = document.querySelector(".edit-done");
const editCancelBtn = document.querySelector(".edit-cancel");
const subjectEdit = [...document.querySelectorAll(".subject-edit")];
const editInput = document.querySelector(".task-input-edit");

let editAbortController = null;

function editTask(task) {
  let tasks = getTasks();
  let currentTaskIndex = tasks.findIndex(
    (t) => t.id === +task.parentElement.parentElement.id
  );
  if (currentTaskIndex === -1) return;

  editTaskCart.style.display = "block";
  cover.classList.add("disabled");
  editInput.value = tasks[currentTaskIndex].text;
  clearSubjectEditBtn();
  subjectEdit.forEach((s) => {
    if (s.innerText === tasks[currentTaskIndex].subject) {
      s.classList.add("select");
    }
  });

  // remove previously attached listeners to avoid stacking handlers
  if (editAbortController) editAbortController.abort();
  editAbortController = new AbortController();
  const signal = editAbortController.signal;

  editDoneBtn.addEventListener(
    "click",
    () => {
      const value = editInput.value.trim();
      if (value.length < 3) {
        alert("عنوان وظیفه باید حداقل ۳ کاراکتر باشد.");
        return;
      }
      const selectedSubject = subjectEdit.find((e) =>
        e.classList.contains("select")
      );
      if (!selectedSubject) {
        alert("لطفاً یک دسته انتخاب کنید.");
        return;
      }

      tasks[currentTaskIndex].text = value;
      tasks[currentTaskIndex].subject = selectedSubject.innerText;

      saveTasks(tasks);
      displayTasks();

      clearSubjectEditBtn();
      editInput.value = "";
      editTaskCart.style.display = "none";
      cover.classList.remove("disabled");
    },
    { signal }
  );
  chartHandler();
}

subjectEdit.forEach((element) => {
  element.addEventListener("click", () => {
    clearSubjectEditBtn();
    element.classList.add("select");
  });
});

function clearSubjectEditBtn() {
  subjectEdit.forEach((e) => {
    if (e.classList[1] === "select") {
      e.classList.remove("select");
    }
  });
}

editCancelBtn.addEventListener("click", () => {
  clearSubjectEditBtn();
  editInput.value = "";
  editTaskCart.style.display = "none";
  cover.classList.remove("disabled");
});

const searchInput = document.querySelector(".search-input");

searchInput.addEventListener("keyup", (e) => {
  searchInputValue = e.target.value;
  displayTasks();
});

const progressText = document.querySelector(".progress-text");
const circleProgress = document.querySelector(".circle-progress");

const totalValue = document.querySelector("#total");
const pendingValue = document.querySelector("#pending");
const completedValue = document.querySelector("#completed");

function chartHandler() {
  const tasks = getTasks();

  let pendingCount = tasks.filter((t) => t.status === "inprogress").length;
  let completedCount = tasks.filter((t) => t.status === "done").length;

  totalValue.innerText = tasks.length;
  pendingValue.innerText = pendingCount;
  completedValue.innerText = completedCount;

  progressText.innerText =
    tasks.length !== 0
      ? "%" + Math.floor((100 / tasks.length) * completedCount)
      : "%" + 0;
  circleProgress.style.strokeDashoffset =
    tasks.length !== 0
      ? Math.floor(330 - (330 / tasks.length) * completedCount)
      : 330;
}

chartHandler();

const filterBtn = [...document.querySelectorAll(".filter-btn")];

filterBtn.forEach((e) => {
  e.addEventListener("click", () => {
    if (e.id === "done") {
      filterValue = 1;
      clearFilterBtn();
      e.classList.add("active");
    } else if (e.id === "inprogress") {
      filterValue = 2;
      clearFilterBtn();
      e.classList.add("active");
    } else {
      filterValue = 0;
      clearFilterBtn();
      e.classList.add("active");
    }
    displayTasks();
  });
});

function clearFilterBtn() {
  filterBtn.forEach((e) => {
    if (e.classList[1] === "active") {
      e.classList.remove("active");
    }
  });
}

const navbarBtn = [...document.querySelectorAll(".nav-button")];

navbarBtn.forEach((e) => {
  e.addEventListener("click", () => {
    if (e.innerText == "کاری") {
      navbarValue = 1;
      clearNavBtn();
      e.classList.add("active");
    } else if (e.innerText === "شخصی") {
      navbarValue = 2;
      clearNavBtn();
      e.classList.add("active");
    } else if (e.innerText === "مطالعه") {
      navbarValue = 3;
      clearNavBtn();
      e.classList.add("active");
    } else if (e.innerText === "ورزش") {
      navbarValue = 4;
      clearNavBtn();
      e.classList.add("active");
    } else {
      navbarValue = 0;
      clearNavBtn();
      e.classList.add("active");
    }
    displayTasks();
  });
});

function clearNavBtn() {
  navbarBtn.forEach((e) => {
    if (e.classList[1] === "active") {
      e.classList.remove("active");
    }
  });
}

function saveTasks(tasks) {
  localStorage.setItem("Tasks-dashboard", JSON.stringify(tasks));
}

function getTasks() {
  return JSON.parse(localStorage.getItem("Tasks-dashboard")) || [];
}

displayTasks();
