// ---------- Jalali (Persian) date picker widget ----------
// Replaces the native <input type="date"> (Gregorian browser picker) with a
// fully Persian calendar popup: Jalali month grid, Persian digits/names,
// keyboard navigation, quick actions (today / clear).
// Stores the chosen value back as a Gregorian "YYYY-MM-DD" string in the
// hidden input so the rest of the app keeps working unchanged.

const PERSIAN_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];
const PERSIAN_WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"]; // شنبه..جمعه

function toPersianDigits(str) {
  return String(str).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
}

// ---------- Jalali <-> Gregorian (Borko standard division algorithms) ----------
// Exact inverse pair with toJalali() in utils.js.
const J_G_M_DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const J_J_M_EPOCH = [0, 31, 62, 94, 125, 157, 189, 211, 244, 274, 305, 335];

function isGregorianLeap(gy) {
  return (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
}

function jalaliToGregorian(jy, jm, jd) {
  let gy;
  if (jy > 979) {
    gy = 1600;
    jy -= 979;
  } else {
    gy = 621;
  }
  let days =
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    J_J_M_EPOCH[jm - 1];
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor((days - 1) / 36524);
    days = (days - 1) % 36524;
    if (days > 365) {
      gy += 4 * Math.floor(days / 1461);
      days %= 1461;
      if (days === 365) days = 364;
    }
  }
  days++; // day-of-year, 1-based
  for (let gm = 1; gm <= 12; gm++) {
    const len = J_G_M_DAYS[gm] + (gm === 2 && isGregorianLeap(gy) ? 1 : 0);
    if (days <= len) return [gy, gm, days];
    days -= len;
  }
  return [gy, 12, days];
}

// Number of days in a Jalali month (1-based jm); leap years have 30 in Esfand
function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  // Esfand: leap check via round-trip conversion of Farvardin 1 next year
  const [gy] = jalaliToGregorian(jy + 1, 1, 1);
  const [gyc] = jalaliToGregorian(jy, 12, 1);
  const diff =
    (Date.UTC(gy, 0, 1) - Date.UTC(gyc, 0, 1)) / (24 * 60 * 60 * 1000);
  return diff === 366 ? 30 : 29;
}

// Which weekday does 1st of Jalali month fall on? 0 = Saturday .. 6 = Friday
function jalaliFirstWeekday(jy, jm) {
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, 1);
  const dow = new Date(gy, gm - 1, gd).getDay(); // 0=Sun..6=Sat
  return (dow + 1) % 7; // map: Sat=0, Sun=1, Mon=2, ... Fri=6
}

function gregorianStrToJalali(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  if (isNaN(d.getTime())) return null;
  return toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function jalaliToStr(jy, jm, jd) {
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

class JalaliDatePicker {
  constructor(inputEl, options = {}) {
    this.input = inputEl;
    this.minFuture = options.minFuture !== false; // disallow past dates by default
    this.selected = null; // [jy, jm, jd]
    this.view = null; // [jy, jm] being displayed
    this.el = null;
    this._build();
    this._bind();
  }

  _build() {
    const wrap = document.createElement("div");
    wrap.className = "jalali-picker";
    wrap.hidden = true;
    wrap.innerHTML = `
      <div class="jp-header">
        <button type="button" class="jp-nav jp-next" aria-label="ماه بعد">&#8249;</button>
        <span class="jp-title"></span>
        <button type="button" class="jp-nav jp-prev" aria-label="ماه قبل">&#8250;</button>
      </div>
      <div class="jp-weekdays">${PERSIAN_WEEKDAYS.map((w) => `<span>${w}</span>`).join("")}</div>
      <div class="jp-grid" role="grid"></div>
      <div class="jp-footer">
        <button type="button" class="jp-today">امروز</button>
        <button type="button" class="jp-clear">پاک کردن</button>
      </div>`;
    this.el = wrap;
    this.grid = wrap.querySelector(".jp-grid");
    this.titleEl = wrap.querySelector(".jp-title");

    // Position relative to the input's parent
    const anchor = this.input.parentElement;
    if (getComputedStyle(anchor).position === "static") {
      anchor.style.position = "relative";
    }
    anchor.appendChild(wrap);
  }

  _bind() {
    this.input.addEventListener("focus", () => this.open());
    this.input.addEventListener("click", () => this.open());
    this.input.addEventListener("change", () => this._syncFromInput());
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.close();
      if (e.key === "Enter" && !this.el.hidden) e.preventDefault();
    });
    this.el.addEventListener("click", (e) => this._onClick(e));
    this.el.addEventListener("keydown", (e) => this._onKeydown(e));
    document.addEventListener("click", (e) => {
      if (this.el.hidden) return;
      if (!this.el.contains(e.target) && e.target !== this.input) this.close();
    });
  }

  _syncFromInput() {
    const j = gregorianStrToJalali(this.input.value);
    this.selected = j;
    if (j) this.view = [j[0], j[1]];
  }

  open() {
    this._syncFromInput();
    const now = new Date();
    const today = toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    if (!this.view) this.view = this.selected ? [this.selected[0], this.selected[1]] : today;
    this.today = today;
    this.el.hidden = false;
    this.render();
  }

  close() {
    this.el.hidden = true;
  }

  _shiftMonth(delta) {
    let [y, m] = this.view;
    m += delta;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    this.view = [y, m];
    this.render();
  }

  _isPast(jy, jm, jd) {
    const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
    const d = new Date(gy, gm - 1, gd, 23, 59, 59);
    return d < new Date();
  }

  render() {
    const [vy, vm] = this.view;
    this.titleEl.textContent = `${PERSIAN_MONTHS[vm - 1]} ${toPersianDigits(vy)}`;

    const frag = document.createDocumentFragment();
    const offset = jalaliFirstWeekday(vy, vm);
    for (let i = 0; i < offset; i++) {
      const empty = document.createElement("span");
      empty.className = "jp-empty";
      frag.appendChild(empty);
    }
    const len = jalaliMonthLength(vy, vm);
    for (let day = 1; day <= len; day++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "jp-day";
      btn.textContent = toPersianDigits(day);
      btn.dataset.jy = vy;
      btn.dataset.jm = vm;
      btn.dataset.jd = day;
      if (
        this.selected &&
        this.selected[0] === vy && this.selected[1] === vm && this.selected[2] === day
      ) btn.classList.add("selected");
      if (
        this.today &&
        this.today[0] === vy && this.today[1] === vm && this.today[2] === day
      ) btn.classList.add("today");
      if (this.minFuture && this._isPast(vy, vm, day)) btn.classList.add("disabled");
      frag.appendChild(btn);
    }
    this.grid.replaceChildren(frag);
  }

  _setJalaliLabel(iso) {
    if (iso) {
      const [jy, jm, jd] = gregorianStrToJalali(iso);
      this.input.dataset.jalaliLabel = `${toPersianDigits(jd)} ${PERSIAN_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
      this.input.placeholder = this.input.dataset.jalaliLabel;
    } else {
      this.input.dataset.jalaliLabel = "";
      this.input.placeholder = "انتخاب تاریخ شمسی";
    }
  }

  // Public: set the input value from code (e.g. when opening the edit popup
  // with an existing due date) and refresh the Persian label.
  setValue(iso) {
    this.input.value = iso || "";
    this._syncFromInput();
    this._setJalaliLabel(iso || "");
  }

  _select(jy, jm, jd) {
    if (this.minFuture && this._isPast(jy, jm, jd)) {
      if (typeof showToast === "function") showToast("انتخاب تاریخ گذشته مجاز نیست.", "error");
      return;
    }
    this.selected = [jy, jm, jd];
    const iso = jalaliToStr(jy, jm, jd);
    this.input.value = iso;
    this._setJalaliLabel(iso);
    this.input.dispatchEvent(new Event("change", { bubbles: true }));
    this.close();
    this.input.blur();
  }

  _onClick(e) {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.classList.contains("jp-prev")) return this._shiftMonth(-1);
    if (btn.classList.contains("jp-next")) return this._shiftMonth(1);
    if (btn.classList.contains("jp-today")) {
      const now = new Date();
      const t = toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
      this.view = [t[0], t[1]];
      return this._select(t[0], t[1], t[2]);
    }
    if (btn.classList.contains("jp-clear")) {
      this.selected = null;
      this.input.value = "";
      this._setJalaliLabel("");
      this.input.dispatchEvent(new Event("change", { bubbles: true }));
      return this.close();
    }
    if (btn.classList.contains("jp-day")) {
      return this._select(Number(btn.dataset.jy), Number(btn.dataset.jm), Number(btn.dataset.jd));
    }
  }

  _onKeydown(e) {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      const focusables = [...this.grid.querySelectorAll(".jp-day")];
      const cur = focusables.indexOf(document.activeElement);
      let next = cur;
      if (e.key === "ArrowRight") next = cur - 1; // RTL: right = previous cell
      if (e.key === "ArrowLeft") next = cur + 1;
      if (e.key === "ArrowUp") next = cur + 7;
      if (e.key === "ArrowDown") next = cur - 7;
      if (next >= 0 && next < focusables.length) focusables[next].focus();
    }
    if (e.key === "Escape") this.close();
  }
}

// Auto-attach to all Jalali due-date inputs once DOM is ready
function initJalaliPickers() {
  document.querySelectorAll(".due-input, .due-input-edit").forEach((el) => {
    if (el._jalaliPicker) return;
    el.type = "text"; // hide the native Gregorian picker
    el.readOnly = true;
    el.placeholder = "انتخاب تاریخ شمسی";
    el.classList.add("jalali-trigger");
    el._jalaliPicker = new JalaliDatePicker(el);
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initJalaliPickers);
  } else {
    initJalaliPickers();
  }
}
