// ---------- Jalali (Persian) date picker widget ----------
// Replaces the native <input type="date"> (Gregorian browser picker) with a
// fully Persian calendar popup: Jalali month grid, Persian digits/names,
// keyboard navigation, quick actions (today / clear).
// The input shows the Persian date (e.g. «۲۹ آذر ۱۴۰۵»); the Gregorian
// "YYYY-MM-DD" value the rest of the app uses lives in input.dataset.iso
// (read it with picker.iso, write it with picker.setValue(iso)).

const PERSIAN_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];
const PERSIAN_WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"]; // شنبه..جمعه

function toPersianDigits(str) {
  return String(str).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
}

// ---------- Jalali -> Gregorian (inverse of toJalali() in utils.js) ----------
const J_G_M_DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isGregorianLeap(gy) {
  return (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
}

function jalaliToGregorian(jy, jm, jd) {
  jy += 1595;
  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  gy += Math.trunc((days - 1) / 365); // trunc (not floor): days can be 0
  if (days > 365) days = (days - 1) % 365;
  let gd = days + 1;
  let gm = 1;
  while (gm <= 12) {
    const len = J_G_M_DAYS[gm] + (gm === 2 && isGregorianLeap(gy) ? 1 : 0);
    if (gd <= len) break;
    gd -= len;
    gm++;
  }
  return [gy, gm, gd];
}

// Number of days in a Jalali month (1-based jm). Esfand has 29 days, or 30 in a leap year:
// measured as the distance from Esfand 1 to Farvardin 1 of the next year.
function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const [y1, m1, d1] = jalaliToGregorian(jy, 12, 1);
  const [y2, m2, d2] = jalaliToGregorian(jy + 1, 1, 1);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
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
        <button type="button" class="jp-nav jp-prev" aria-label="ماه قبل">&#8250;</button>
        <span class="jp-title"></span>
        <button type="button" class="jp-nav jp-next" aria-label="ماه بعد">&#8249;</button>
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

    // Sits right below the input, in normal flow (works inside any popup)
    this.input.insertAdjacentElement("afterend", wrap);
  }

  _bind() {
    this.input.addEventListener("focus", () => this.open());
    this.input.addEventListener("click", () => this.open());
    this.input.addEventListener("change", () => this._syncFromInput());
    this.input.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.el.hidden) {
        e.stopPropagation();
        this.close();
      }
      if (e.key === "Enter" && !this.el.hidden) e.preventDefault();
    });
    this.el.addEventListener("click", (e) => this._onClick(e));
    this.el.addEventListener("keydown", (e) => this._onKeydown(e));
    document.addEventListener("click", (e) => {
      if (this.el.hidden) return;
      if (!this.el.contains(e.target) && e.target !== this.input) this.close();
    });
  }

  get iso() {
    return this.input.dataset.iso || "";
  }

  _syncFromInput() {
    const j = this.iso ? gregorianStrToJalali(this.iso) : null;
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

  // Single place that updates the stored ISO value and the visible Persian text
  _commit(iso) {
    if (iso) {
      const [jy, jm, jd] = gregorianStrToJalali(iso);
      this.input.dataset.iso = iso;
      this.input.value = `${toPersianDigits(jd)} ${PERSIAN_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
    } else {
      this.input.dataset.iso = "";
      this.input.value = "";
    }
  }

  // Public: set the due date from code (e.g. when opening the edit popup with
  // an existing due date, or resetting the form). iso = "YYYY-MM-DD" or "".
  setValue(iso) {
    this._commit(iso && gregorianStrToJalali(iso) ? iso : "");
    this._syncFromInput();
  }

  _select(jy, jm, jd) {
    if (this.minFuture && this._isPast(jy, jm, jd)) {
      if (typeof showToast === "function") showToast("انتخاب تاریخ گذشته مجاز نیست.", "error");
      return;
    }
    this.selected = [jy, jm, jd];
    this._commit(jalaliToStr(jy, jm, jd));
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
      this._commit("");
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
    if (e.key === "Escape") {
      e.stopPropagation();
      this.close();
    }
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
    el._jalaliPicker = new JalaliDatePicker(el, {
      minFuture: !el.classList.contains("due-input-edit"),
    });
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initJalaliPickers);
  } else {
    initJalaliPickers();
  }
}
