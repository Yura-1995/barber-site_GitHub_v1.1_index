/* =========================================================
   ПАРИКМАХЕР ОНЛАЙН — ЛОГИКА
   ✓ Расписание с шагом 10/15/20/30/60
   ✓ Роли: владелец/клиент
   ✓ Регистрация владельца + повторная авторизация раз в 7 дней
   ✓ Отзывы: добавить/редактировать/удалить/закрепить (владелец)
   ✓ Темы (5) и выбор шрифта
   ✓ Telegram-уведомления по заданному URL
   ✓ Хранилище: localStorage + опционально REST BACKEND (MockAPI-совместимый)
   ========================================================= */

/* ======================
   API CONFIG (включи при желании)
====================== */
// Вариант 1: только localStorage (ничего менять не нужно)
const API_ENABLED = false; // ← поставь true, если хочешь синхронизировать с внешним API
const BACKEND_URL = "";    // например: "https://<subdomain>.mockapi.io/api/v1"
const API_KEY = "";        // для MockAPI обычно не требуется

// Вариант 2 (пример): включить MockAPI
// const API_ENABLED = true;
// const BACKEND_URL = "https://<subdomain>.mockapi.io/api/v1";
// const API_KEY = "";

/* ======================
   Telegram WEBHOOK (по умолчанию пусто)
====================== */
let TELEGRAM_WEBHOOK_URL_DEFAULT = ""; // потом можно задать в «Настройках»

/* ======================
   DOM УТИЛИТЫ
====================== */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function showPage(id) {
  $$(".page").forEach(p => p.classList.add("hidden"));
  $("#" + id).classList.remove("hidden");
  localStorage.setItem("page.current", id);
}

/* ======================
   СОСТОЯНИЕ
====================== */
const state = {
  owner: {
    username: localStorage.getItem("owner.username") || null,
    lastAuthAt: parseInt(localStorage.getItem("owner.lastAuthAt") || "0", 10), // ms
  },
  settings: {
    theme: localStorage.getItem("ui.theme") || "light",
    font: localStorage.getItem("ui.font") || "Arial",
    slotStep: parseInt(localStorage.getItem("schedule.step") || "30", 10),
    telegramWebhook: localStorage.getItem("notify.telegram") || TELEGRAM_WEBHOOK_URL_DEFAULT,
  },
  schedule: loadJSON("schedule.items", []), // [{id,dateISO,time,status,clientName,createdAt}]
  reviews: loadJSON("reviews.items", []),   // [{id,text,author,pinned,createdAt}]
  isOwnerMode: false
};

/* ======================
   ХРАНИЛКА
====================== */
function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveJSON(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

/* ======================
   АВТОРИЗАЦИЯ ВЛАДЕЛЬЦА
====================== */
const AUTH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // 1 раз в 7 дней

function isOwnerAuthenticated() {
  if (!state.owner.username) return false;
  const now = Date.now();
  return (now - state.owner.lastAuthAt) < AUTH_INTERVAL_MS;
}
function requireOwnerAuthIfNeeded() {
  if (!isOwnerAuthenticated()) {
    openAuthModal();
  } else {
    state.isOwnerMode = true;
    renderModeBadge();
  }
}
function openAuthModal() {
  const modal = buildModal(`
    <h3>Вход владельца</h3>
    <div class="small">Раз в неделю требуется подтверждение логина и пароля владельца.</div>
    <hr>
    <form id="ownerAuthForm" class="grid">
      <div>
        <label>Логин</label>
        <input id="ownerLogin" minlength="4" maxlength="10" required>
        <div class="small">Введите от 4 до 10 символов</div>
      </div>
      <div>
        <label>Пароль</label>
        <input id="ownerPass" type="password" minlength="6" maxlength="10" required>
        <div class="small">Введите от 6 до 10 символов</div>
      </div>
      <div class="row">
        <button type="submit" class="btn">Войти как владелец</button>
        <button type="button" class="btn ghost" id="authCancel">Отмена</button>
      </div>
    </form>
  `);

  $("#ownerAuthForm", modal)?.addEventListener("submit", (e) => {
    e.preventDefault();
    const login = $("#ownerLogin").value.trim();
    const pass = $("#ownerPass").value.trim();
    if (login.length < 4 || login.length > 10) return alert("Логин: 4–10 символов");
    if (pass.length < 6 || pass.length > 10) return alert("Пароль: 6–10 символов");

    // Первая регистрация или проверка
    const savedUser = localStorage.getItem("owner.username");
    const savedPass = localStorage.getItem("owner.pass");
    if (!savedUser || !savedPass) {
      localStorage.setItem("owner.username", login);
      localStorage.setItem("owner.pass", pass);
    } else {
      if (login !== savedUser || pass !== savedPass) {
        alert("Неверные логин или пароль");
        return;
      }
    }
    state.owner.username = login;
    state.owner.lastAuthAt = Date.now();
    localStorage.setItem("owner.lastAuthAt", String(state.owner.lastAuthAt));
    state.isOwnerMode = true;
    closeModal(modal);
    renderModeBadge();
    renderAll();
  });

  $("#authCancel", modal)?.addEventListener("click", () => {
    closeModal(modal);
    state.isOwnerMode = false;
    renderModeBadge();
  });
}

/* ======================
   МОДАЛКИ
====================== */
function buildModal(html) {
  const back = document.createElement("div");
  back.className = "modal-backdrop show";
  const box = document.createElement("div");
  box.className = "modal card modal";
  box.innerHTML = html;
  back.appendChild(box);
  document.body.appendChild(back);
  back.addEventListener("click", (e) => {
    if (e.target === back) closeModal(back);
  });
  return back;
}
function closeModal(modal) {
  modal.remove();
}

/* ======================
   ТЕМЫ/ШРИФТЫ/НАСТРОЙКИ
====================== */
function applyTheme(theme) {
  document.documentElement.classList.remove("theme-light","theme-dark","theme-blue","theme-green","theme-pink");
  document.documentElement.classList.add(`theme-${theme}`);
}
function applyFont(font) {
  document.documentElement.classList.remove("font-Arial","font-Georgia","font-Tahoma","font-Verdana","font-Courier\\ New");
  document.documentElement.classList.add(`font-${font.replaceAll(" ", "\\ ")}`);
}
function renderSettingsPage() {
  const themeSel = $("#themeSelect");
  const fontSel = $("#fontSelect");
  if (themeSel) themeSel.value = state.settings.theme;
  if (fontSel) fontSel.value = state.settings.font;

  // Добавим расширенные настройки, если их ещё нет
  const settings = $("#settings");
  if (settings && !$("#extraSettings")) {
    const div = document.createElement("div");
    div.id = "extraSettings";
    div.className = "card grid";
    div.innerHTML = `
      <div class="row">
        <label>Шаг слотов (мин)</label>
        <select id="slotStep">
          <option>10</option><option>15</option><option>20</option><option selected>30</option><option>60</option>
        </select>
        <span class="badge">Меняет только владелец</span>
      </div>
      <div>
        <label>Webhook для Telegram-уведомлений</label>
        <input id="tgWebhook" placeholder="https://webhook.site/... или свой бот/интеграция">
        <div class="small">При брони/изменениях клиентами отправляется POST с JSON.</div>
      </div>
      <div class="row">
        <button class="btn" id="saveSettings">Сохранить</button>
        <button class="btn secondary" id="exportData">Экспорт JSON</button>
        <button class="btn ghost" id="importData">Импорт JSON</button>
        <button class="btn secondary" id="syncNow">Синхронизировать сейчас</button>
      </div>
      <div class="small">Экспорт/импорт — локально (localStorage). Внешний API настраивается в script.js.</div>
    `;
    settings.appendChild(div);

    $("#slotStep").value = String(state.settings.slotStep);
    $("#tgWebhook").value = state.settings.telegramWebhook || "";

    $("#saveSettings").addEventListener("click", async () => {
      if (state.isOwnerMode) {
        state.settings.slotStep = parseInt($("#slotStep").value, 10);
        localStorage.setItem("schedule.step", String(state.settings.slotStep));
      }
      state.settings.telegramWebhook = $("#tgWebhook").value.trim();
      localStorage.setItem("notify.telegram", state.settings.telegramWebhook);
      alert("Настройки сохранены");
      renderCalendar();
      if (sync.enabled()) sync.debounce();
    });

    $("#exportData").addEventListener("click", () => {
      const data = { schedule: state.schedule, reviews: state.reviews, settings: state.settings };
      const blob = new Blob([JSON.stringify(data, null, 2)], {type: "application/json"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "barber-data.json"; a.click();
      URL.revokeObjectURL(url);
    });

    $("#importData").addEventListener("click", async () => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "application/json";
      inp.onchange = async () => {
        const file = inp.files[0];
        if (!file) return;
        const txt = await file.text();
        try {
          const json = JSON.parse(txt);
          state.schedule = json.schedule || [];
          state.reviews  = json.reviews  || [];
          if (json.settings) {
            state.settings = {...state.settings, ...json.settings};
            localStorage.setItem("ui.theme", state.settings.theme);
            localStorage.setItem("ui.font", state.settings.font);
            localStorage.setItem("schedule.step", String(state.settings.slotStep));
            localStorage.setItem("notify.telegram", state.settings.telegramWebhook || "");
          }
          saveJSON("schedule.items", state.schedule);
          saveJSON("reviews.items", state.reviews);
          applyTheme(state.settings.theme);
          applyFont(state.settings.font);
          renderAll();
          alert("Импорт выполнен.");
          if (sync.enabled()) sync.debounce();
        } catch (e) {
          alert("Ошибка импорта: " + e.message);
        }
      };
      inp.click();
    });

    $("#syncNow").addEventListener("click", async () => {
      if (!sync.enabled()) return alert("Синхронизация отключена (API_ENABLED = false).");
      await sync.pushAll();
      await sync.pullAll();
      renderCalendar(); renderReviews();
      alert("Синхронизировано.");
    });
  }
}
function initThemeFontSelectors() {
  $("#themeSelect")?.addEventListener("change", (e) => {
    const v = e.target.value;
    state.settings.theme = v;
    localStorage.setItem("ui.theme", v);
    applyTheme(v);
    if (sync.enabled()) sync.debounce();
  });
  $("#fontSelect")?.addEventListener("change", (e) => {
    const v = e.target.value;
    state.settings.font = v;
    localStorage.setItem("ui.font", v);
    applyFont(v);
    if (sync.enabled()) sync.debounce();
  });
}

/* ======================
   РЕЖИМ (ВЛАДЕЛЕЦ/КЛИЕНТ)
====================== */
function renderModeBadge() {
  if (!$("#modeBadge")) {
    const b = document.createElement("div");
    b.id = "modeBadge";
    b.style.position = "fixed";
    b.style.right = "12px";
    b.style.bottom = "12px";
    b.className = "badge";
    document.body.appendChild(b);
  }
  $("#modeBadge").textContent = state.isOwnerMode ? "Режим: Владелец" : "Режим: Клиент";
}

/* ======================
   РАСПИСАНИЕ
====================== */
const DAYS = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];

function renderCalendar() {
  const root = $("#calendar");
  if (!root) return;

  root.innerHTML = "";
  const controls = document.createElement("div");
  controls.className = "schedule-controls";

  // Старт недели (по умолчанию — текущий понедельник)
  const startInput = document.createElement("input");
  startInput.type = "date";
  const now = new Date();
  const monday = new Date(now);
  const day = (now.getDay() + 6) % 7; // 0-пн
  monday.setDate(now.getDate() - day);
  startInput.valueAsDate = monday;

  // Время работы
  const fromInput = document.createElement("input");
  fromInput.type = "time"; fromInput.value = "09:00";
  const toInput = document.createElement("input");
  toInput.type = "time"; toInput.value = "19:00";

  // Шаг
  const stepSel = document.createElement("select");
  [10,15,20,30,60].forEach(m => {
    const o = document.createElement("option");
    o.value = m; o.textContent = `${m} мин`;
    stepSel.appendChild(o);
  });
  stepSel.value = String(state.settings.slotStep);

  // Роль
  const roleBtn = document.createElement("button");
  roleBtn.className = "btn secondary";
  roleBtn.textContent = state.isOwnerMode ? "Перейти как Клиент" : "Войти как Владелец";
  roleBtn.addEventListener("click", () => {
    if (state.isOwnerMode) {
      state.isOwnerMode = false;
      renderModeBadge(); renderCalendar();
    } else {
      requireOwnerAuthIfNeeded();
      roleBtn.textContent = state.isOwnerMode ? "Перейти как Клиент" : "Войти как Владелец";
      renderCalendar();
    }
  });

  // Генерация слотов на неделю (только владелец)
  const genBtn = document.createElement("button");
  genBtn.textContent = "Сгенерировать слоты на неделю";
  genBtn.addEventListener("click", () => {
    if (!state.isOwnerMode) return alert("Только владелец может генерировать слоты.");
    const weekStart = new Date(startInput.value);
    const from = fromInput.value; // "09:00"
    const to = toInput.value;     // "19:00"
    const step = parseInt(stepSel.value, 10);
    generateSlotsForWeek(weekStart, from, to, step);
    renderCalendar();
    notifyOwner("Сгенерированы слоты на неделю");
  });

  controls.append(
    labelWrap("Неделя с:", startInput),
    labelWrap("Время с:", fromInput),
    labelWrap("Время до:", toInput),
    labelWrap("Шаг:", stepSel),
    genBtn,
    roleBtn
  );
  root.appendChild(controls);

  // Сетка дней
  const grid = document.createElement("div");
  grid.className = "calendar";

  for (let i=0;i<7;i++) {
    const dayDate = new Date(startInput.value);
    dayDate.setDate(dayDate.getDate()+i);
    const dateISO = dayDate.toISOString().slice(0,10);

    const col = document.createElement("div");
    col.className = "day-col";

    const head = document.createElement("div");
    head.className = "day-head";
    head.textContent = `${DAYS[i]} • ${formatDateRu(dayDate)}`;
    col.appendChild(head);

    const daySlots = state.schedule
      .filter(s => s.dateISO === dateISO)
      .sort((a,b)=>a.time.localeCompare(b.time));

    daySlots.forEach(slot => {
      const el = document.createElement("div");
      el.className = "slot " + (slot.status === "free" ? "free" : "busy");
      el.innerHTML = `
        <div>
          <div class="time">${slot.time}</div>
          <div class="who">${slot.status === "busy" ? `Занято (${slot.clientName||"клиент"})` : "Свободно"}</div>
        </div>
        <div class="actions"></div>
      `;
      const actions = el.querySelector(".actions");

      if (slot.status === "free") {
        const book = btn("Записаться", () => {
          const name = prompt("Ваше имя для записи:");
          if (!name) return;
          slot.status = "busy";
          slot.clientName = name;
          persistSchedule();
          renderCalendar();
          notifyOwner(`Новая запись: ${dateISO} ${slot.time} — ${name}`);
        });
        actions.appendChild(book);
      } else {
        const unbook = btn("Отменить", () => {
          if (!confirm("Отменить запись?")) return;
          slot.status = "free";
          slot.clientName = null;
          persistSchedule();
          renderCalendar();
          notifyOwner(`Клиент отменил запись: ${dateISO} ${slot.time}`);
        });
        actions.appendChild(unbook);
      }

      if (state.isOwnerMode) {
        const toggle = btn(slot.status==="free"?"Пометить занятым":"Освободить", () => {
          slot.status = slot.status === "free" ? "busy" : "free";
          if (slot.status==="free") slot.clientName=null;
          persistSchedule(); renderCalendar();
        },"secondary");
        const del = btn("Удалить", () => {
          state.schedule = state.schedule.filter(s => s.id !== slot.id);
          persistSchedule(); renderCalendar();
        },"ghost");
        actions.append(toggle, del);
      }

      col.appendChild(el);
    });

    grid.appendChild(col);
  }

  root.appendChild(grid);

  stepSel.addEventListener("change", () => {
    state.settings.slotStep = parseInt(stepSel.value, 10);
    localStorage.setItem("schedule.step", String(state.settings.slotStep));
    if (sync.enabled()) sync.debounce();
  });
}
function labelWrap(text, inputEl) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.textContent = text;
  wrap.append(lab, inputEl);
  return wrap;
}
function btn(text, handler, cls="") {
  const b = document.createElement("button");
  b.className = "btn " + cls;
  b.textContent = text;
  b.addEventListener("click", handler);
  return b;
}
function generateSlotsForWeek(weekStart, fromHHmm, toHHmm, stepMin) {
  // удалим слоты этой недели
  const weekDates = [];
  for (let i=0;i<7;i++) {
    const d = new Date(weekStart);
    d.setDate(d.getDate()+i);
    weekDates.push(d.toISOString().slice(0,10));
  }
  state.schedule = state.schedule.filter(s => !weekDates.includes(s.dateISO));
  // создадим новые
  for (let i=0;i<7;i++) {
    const d = new Date(weekStart);
    d.setDate(d.getDate()+i);
    const dateISO = d.toISOString().slice(0,10);
    const times = buildTimeRange(fromHHmm, toHHmm, stepMin);
    times.forEach(time => {
      state.schedule.push({
        id: "s_"+Math.random().toString(36).slice(2,10),
        dateISO, time,
        status: "free",
        clientName: null,
        createdAt: Date.now()
      });
    });
  }
  persistSchedule();
}
function buildTimeRange(fromHHmm, toHHmm, stepMin) {
  const [fh, fm] = fromHHmm.split(":").map(Number);
  const [th, tm] = toHHmm.split(":").map(Number);
  let start = fh*60 + fm;
  const end = th*60 + tm;
  const out = [];
  while (start < end) {
    const h = Math.floor(start/60).toString().padStart(2,"0");
    const m = (start%60).toString().padStart(2,"0");
    out.push(`${h}:${m}`);
    start += stepMin;
  }
  return out;
}
function persistSchedule() {
  saveJSON("schedule.items", state.schedule);
  if (sync.enabled()) sync.debounce();
}
function formatDateRu(d) {
  return d.toLocaleDateString("ru-RU", {day:"2-digit", month:"2-digit"});
}

/* ======================
   ОТЗЫВЫ
====================== */
function initReviews() {
  const form = $("#reviewForm");
  if (form && !form._wired) {
    form._wired = true;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const ta = form.querySelector("textarea");
      const text = ta.value.trim();
      if (!text) return;
      const rev = {
        id: "r_"+Math.random().toString(36).slice(2,10),
        text, author: "Гость",
        pinned: false,
        createdAt: Date.now(),
      };
      state.reviews.unshift(rev);
      ta.value = "";
      saveJSON("reviews.items", state.reviews);
      renderReviews();
      notifyOwner("Новый отзыв: " + (text.length>50? text.slice(0,50)+"…":text));
      if (sync.enabled()) sync.debounce();
    });
  }
  renderReviews();
}
function renderReviews() {
  const list = $("#reviewsList");
  if (!list) return;
  list.innerHTML = "";
  const items = [...state.reviews].sort((a,b)=> (b.pinned - a.pinned) || (b.createdAt - a.createdAt));
  items.forEach(r => {
    const box = document.createElement("div");
    box.className = "review card" + (r.pinned?" pinned":"");
    box.innerHTML = `
      <div class="meta">${new Date(r.createdAt).toLocaleString("ru-RU")} • ${r.author}</div>
      <div class="text">${escapeHTML(r.text)}</div>
      <div class="row" style="margin-top:8px;"></div>
    `;
    const row = box.querySelector(".row");
    if (state.isOwnerMode) {
      const pin = btn(r.pinned?"Открепить":"Закрепить", () => {
        r.pinned = !r.pinned;
        saveJSON("reviews.items", state.reviews);
        renderReviews();
        if (sync.enabled()) sync.debounce();
      },"secondary");
      const edit = btn("Редактировать", () => {
        const t = prompt("Изменить текст:", r.text);
        if (t==null) return;
        r.text = t;
        saveJSON("reviews.items", state.reviews);
        renderReviews();
        if (sync.enabled()) sync.debounce();
      },"secondary");
      const del = btn("Удалить", () => {
        if (!confirm("Удалить отзыв?")) return;
        state.reviews = state.reviews.filter(x=>x.id!==r.id);
        saveJSON("reviews.items", state.reviews);
        renderReviews();
        if (sync.enabled()) sync.debounce();
      },"ghost");
      row.append(pin, edit, del);
    }
    list.appendChild(box);
  });
}
function escapeHTML(s) {
  return s.replace(/[&<>"']/g, (m) => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"
  }[m]));
}

/* ======================
   УВЕДОМЛЕНИЯ В ТЕЛЕГРАМ (через заданный вебхук)
====================== */
async function notifyOwner(message) {
  const url = state.settings.telegramWebhook;
  if (!url) return;
  try {
    await fetch(url, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ event: "schedule_change", message, at: new Date().toISOString() })
    });
  } catch (e) {
    console.warn("Не удалось отправить уведомление:", e);
  }
}

/* ======================
   РЕНДЕР ВСЁГО
====================== */
function renderAll() {
  renderSettingsPage();
  renderCalendar();
  initReviews();
}

/* ======================
   API-КЛИЕНТ + ТОНКАЯ СИНХРОНИЗАЦИЯ (MOCKAPI-FRIENDLY)
====================== */
const api = {
  base: () => BACKEND_URL.replace(/\/+$/,''),
  headers(json = true) {
    const h = {};
    if (json) h["Content-Type"] = "application/json";
    if (API_KEY) h["Authorization"] = `Bearer ${API_KEY}`;
    return h;
  },
  async get(path, params = {}) {
    const q = new URLSearchParams(params);
    const url = `${this.base()}${path}${q.toString() ? `?${q}` : ""}`;
    const res = await fetch(url, { headers: this.headers(false) });
    if (!res.ok) throw new Error(`GET ${path} ${res.status}`);
    return res.json();
  },
  async post(path, body) {
    const res = await fetch(`${this.base()}${path}`, {
      method: "POST",
      headers: this.headers(true),
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`POST ${path} ${res.status}`);
    return res.json();
  },
  async put(path, body) {
    const res = await fetch(`${this.base()}${path}`, {
      method: "PUT",
      headers: this.headers(true),
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`PUT ${path} ${res.status}`);
    return res.json();
  },
  async patch(path, body) {
    const res = await fetch(`${this.base()}${path}`, {
      method: "PATCH",
      headers: this.headers(true),
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`PATCH ${path} ${res.status}`);
    return res.json();
  },
  async delete(path) {
    const res = await fetch(`${this.base()}${path}`, {
      method: "DELETE",
      headers: this.headers(false)
    });
    if (!res.ok) throw new Error(`DELETE ${path} ${res.status}`);
    return true;
  }
};

function keySlot(s) { return `${s.dateISO}|${s.time}`; }
function hashText(s, len = 24) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36).slice(0, len);
}
function shallowEqual(a, b, keys) { return keys.every(k => (a?.[k] ?? null) === (b?.[k] ?? null)); }

const SYNC_DELETE_REMOTE = false;  // true — будет удалять «лишнее» на сервере
const SYNC_DEBOUNCE_MS = 800;

const sync = {
  _timer: null,
  enabled() { return API_ENABLED && !!BACKEND_URL; },
  debounce() {
    if (!this.enabled()) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.pushAll().catch(console.warn), SYNC_DEBOUNCE_MS);
  },

  async pullSettings() {
    if (!this.enabled()) return;
    const list = await api.get("/settings");
    const s = Array.isArray(list) ? list.find(x => String(x.id) === "1") : null;
    if (!s) return;
    state.settings.theme = s.theme ?? state.settings.theme;
    state.settings.font = s.font ?? state.settings.font;
    state.settings.slotStep = s.slotStep ?? state.settings.slotStep;
    state.settings.telegramWebhook = s.telegramWebhook ?? state.settings.telegramWebhook;
    localStorage.setItem("ui.theme", state.settings.theme);
    localStorage.setItem("ui.font", state.settings.font);
    localStorage.setItem("schedule.step", String(state.settings.slotStep));
    localStorage.setItem("notify.telegram", state.settings.telegramWebhook || "");
  },
  async pushSettings() {
    if (!this.enabled()) return;
    try {
      await api.patch("/settings/1", {
        theme: state.settings.theme,
        font: state.settings.font,
        slotStep: state.settings.slotStep,
        telegramWebhook: state.settings.telegramWebhook || null
      });
    } catch {
      try {
        await api.post("/settings", {
          id: "1",
          theme: state.settings.theme,
          font: state.settings.font,
          slotStep: state.settings.slotStep,
          telegramWebhook: state.settings.telegramWebhook || null
        });
      } catch (err) {
        console.warn("pushSettings failed:", err.message);
      }
    }
  },

  async pullSchedule() {
    if (!this.enabled()) return;
    const remote = await api.get("/schedule");
    const rMap = new Map();
    (remote || []).forEach(r => rMap.set(keySlot(r), r));

    let changed = false;
    const lMap = new Map(state.schedule.map(s => [keySlot(s), s]));
    for (const [k, r] of rMap.entries()) {
      const l = lMap.get(k);
      if (!l) {
        state.schedule.push({
          id: "s_"+Math.random().toString(36).slice(2,10),
          dateISO: r.dateISO, time: r.time,
          status: r.status || "free",
          clientName: r.clientName || null,
          createdAt: r.createdAt ? new Date(r.createdAt).getTime() : Date.now()
        });
        changed = true;
      } else {
        const need = !shallowEqual(l, r, ["status","clientName"]);
        if (need) {
          l.status = r.status || l.status;
          l.clientName = r.clientName ?? l.clientName;
          changed = true;
        }
      }
    }
    if (changed) {
      saveJSON("schedule.items", state.schedule);
      renderCalendar();
    }
  },
  async pushSchedule() {
    if (!this.enabled()) return;
    const remote = await api.get("/schedule");
    const rByKey = new Map();
    (remote || []).forEach(r => rByKey.set(keySlot(r), r));

    for (const s of state.schedule) {
      const k = keySlot(s);
      const r = rByKey.get(k);
      if (!r) {
        await api.post("/schedule", {
          dateISO: s.dateISO, time: s.time,
          status: s.status,
          clientName: s.clientName || null,
          createdAt: new Date(s.createdAt || Date.now()).toISOString()
        }).catch(e => console.warn("schedule POST fail", e.message));
      } else {
        if (!shallowEqual(s, r, ["status","clientName"])) {
          await api.patch(`/schedule/${r.id}`, {
            status: s.status, clientName: s.clientName || null
          }).catch(e => console.warn("schedule PATCH fail", e.message));
        }
      }
    }

    if (SYNC_DELETE_REMOTE) {
      const lKeys = new Set(state.schedule.map(keySlot));
      for (const r of (remote || [])) {
        if (!lKeys.has(keySlot(r))) {
          await api.delete(`/schedule/${r.id}`).catch(()=>{});
        }
      }
    }
  },

  _revKey(r) { return `${r.createdAt}|${hashText(r.text||"")}`; },
  async pullReviews() {
    if (!this.enabled()) return;
    const remote = await api.get("/reviews");
    const rMap = new Map();
    (remote || []).forEach(r => rMap.set(this._revKey(r), r));

    const lMap = new Map(state.reviews.map(r => [this._revKey(r), r]));
    let changed = false;

    for (const [k, r] of rMap.entries()) {
      const l = lMap.get(k);
      if (!l) {
        state.reviews.push({
          id: "r_"+Math.random().toString(36).slice(2,10),
          text: r.text || "",
          author: r.author || "Гость",
          pinned: !!r.pinned,
          createdAt: r.createdAt ? new Date(r.createdAt).getTime() : Date.now()
        });
        changed = true;
      } else {
        const need = !shallowEqual(l, r, ["text","pinned"]);
        if (need) {
          l.text = r.text ?? l.text;
          l.pinned = r.pinned ?? l.pinned;
          changed = true;
        }
      }
    }
    if (changed) {
      saveJSON("reviews.items", state.reviews);
      renderReviews();
    }
  },
  async pushReviews() {
    if (!this.enabled()) return;
    const remote = await api.get("/reviews");
    const rMap = new Map();
    (remote || []).forEach(r => rMap.set(this._revKey(r), r));

    for (const l of state.reviews) {
      const key = this._revKey(l);
      const r = rMap.get(key);
      if (!r) {
        await api.post("/reviews", {
          text: l.text,
          author: l.author || "Гость",
          pinned: !!l.pinned,
          createdAt: new Date(l.createdAt || Date.now()).toISOString()
        }).catch(e => console.warn("reviews POST fail", e.message));
      } else {
        if (!shallowEqual(l, r, ["text","pinned"])) {
          await api.patch(`/reviews/${r.id}`, {
            text: l.text, pinned: !!l.pinned
          }).catch(e => console.warn("reviews PATCH fail", e.message));
        }
      }
    }

    if (SYNC_DELETE_REMOTE) {
      const lKeys = new Set(state.reviews.map(x => sync._revKey(x)));
      for (const r of (remote || [])) {
        if (!lKeys.has(sync._revKey(r))) {
          await api.delete(`/reviews/${r.id}`).catch(()=>{});
        }
      }
    }
  },

  async pullAll() {
    if (!this.enabled()) return;
    await Promise.allSettled([ this.pullSettings(), this.pullSchedule(), this.pullReviews() ]);
  },
  async pushAll() {
    if (!this.enabled()) return;
    await Promise.allSettled([ this.pushSettings(), this.pushSchedule(), this.pushReviews() ]);
  }
};

/* ======================
   ИНИЦИАЛИЗАЦИЯ
====================== */
function init() {
  const lastPage = localStorage.getItem("page.current") || "schedule";
  showPage(lastPage);
  applyTheme(state.settings.theme);
  applyFont(state.settings.font);
  initThemeFontSelectors();
  renderAll();
  renderModeBadge();
}

// Важно: сначала init(), потом — при включённой синхронизации тянем данные с сервера
document.addEventListener("DOMContentLoaded", async () => {
  init();
  if (sync.enabled()) {
    try { await sync.pullAll(); renderCalendar(); renderReviews(); }
    catch(e){ console.warn("Initial pullAll failed:", e.message); }
  }
});
