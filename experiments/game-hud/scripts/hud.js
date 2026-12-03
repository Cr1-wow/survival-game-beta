/* ============================================================
   Survival HUD — prototype logic
   DEMO STATE ONLY. Not connected to the game server yet.
   All data below is clearly marked as test/demo data.
   ============================================================ */
'use strict';

/* ---------- DEMO DATA (explicitly marked) ---------- */
const DEMO = {
  // vitals: current / max
  vitals: {
    hp:      { cur: 82, max: 100 },
    hunger:  { cur: 64, max: 100 },
    thirst:  { cur: 71, max: 100 },
    stamina: { cur: 95, max: 100 },
  },
  // hotbar: exactly 10 slots
  hotbar: [
    { id: 'axe',      name: 'Топор',      count: 1, icon: 'axe' },
    { id: 'pickaxe',  name: 'Кирка',      count: 1, icon: 'pickaxe' },
    { id: 'wood',     name: 'Дерево',     count: 24, icon: 'wood' },
    { id: 'stone',    name: 'Камень',     count: 18, icon: 'stone' },
    { id: 'fiber',    name: 'Волокно',    count: 32, icon: 'fiber' },
    { id: 'bandage',  name: 'Бинт',       count: 3, icon: 'bandage' },
    { id: 'torch',    name: 'Факел',      count: 2, icon: 'torch' },
    { id: 'food',     name: 'Консервы',   count: 5, icon: 'food' },
    { id: 'water',    name: 'Вода',       count: 4, icon: 'water' },
    { id: null,       name: '',           count: 0, icon: null },
  ],
  // inventory (demo)
  inventory: [
    { id: 'wood', name: 'Дерево', count: 24, icon: 'wood' },
    { id: 'stone', name: 'Камень', count: 18, icon: 'stone' },
    { id: 'fiber', name: 'Волокно', count: 32, icon: 'fiber' },
    { id: 'iron', name: 'Железо', count: 7, icon: 'iron' },
    { id: 'cloth', name: 'Ткань', count: 12, icon: 'cloth' },
    { id: 'rope', name: 'Верёвка', count: 4, icon: 'rope' },
    { id: 'bandage', name: 'Бинт', count: 3, icon: 'bandage' },
    { id: 'food', name: 'Консервы', count: 5, icon: 'food' },
    { id: 'water', name: 'Вода', count: 4, icon: 'water' },
    { id: null, name: '', count: 0, icon: null },
    { id: null, name: '', count: 0, icon: null },
    { id: null, name: '', count: 0, icon: null },
  ],
  // equipment (demo)
  equipment: [
    { slot: 'Голова', item: 'Шлем', icon: 'helmet' },
    { slot: 'Грудь', item: 'Куртка', icon: 'chest' },
    { slot: 'Ноги', item: 'Штаны', icon: 'legs' },
    { slot: 'Оружие', item: 'Топор', icon: 'axe' },
  ],
  // container (demo)
  container: [
    { id: 'stone', name: 'Камень', count: 40, icon: 'stone' },
    { id: 'wood', name: 'Дерево', count: 60, icon: 'wood' },
    { id: 'iron', name: 'Железо', count: 15, icon: 'iron' },
    { id: null, name: '', count: 0, icon: null },
    { id: null, name: '', count: 0, icon: null },
    { id: null, name: '', count: 0, icon: null },
  ],
};

/* ---------- SVG ICONS (drawn inline, no random unicode) ---------- */
const ICONS = {
  axe: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M4 20 14 10l-2-2L2 18l2 2z" fill="currentColor"/><path d="M15 9l3-3 1 1-3 3-1-1zM16 8l2-2 2 2-2 2-2-2z" fill="currentColor"/><rect x="15" y="8" width="2" height="7" transform="rotate(45 16 11)" fill="currentColor"/></svg>',
  pickaxe: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M14 4 4 14l3 3L17 7l-3-3z" fill="currentColor"/><path d="M17 6l3-1-1 3-2-2zM18 8l2 2-2 1-1-3z" fill="currentColor"/><rect x="6" y="15" width="3" height="6" fill="currentColor"/></svg>',
  wood: '<svg viewBox="0 0 24 24" class="h-ico"><rect x="8" y="3" width="8" height="18" rx="1" fill="currentColor"/><rect x="6" y="6" width="3" height="4" fill="currentColor"/><rect x="15" y="10" width="3" height="4" fill="currentColor"/><rect x="6" y="15" width="3" height="4" fill="currentColor"/></svg>',
  stone: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M5 8l5-4h4l5 4v8l-5 4h-4l-5-4V8z" fill="currentColor" opacity=".9"/><path d="M9 6l3 3 3-3M9 18l3-3 3 3M6 9l3 3-3 3M18 9l-3 3 3 3" stroke="#0d0c0a" stroke-width="1.2" fill="none"/></svg>',
  fiber: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M12 3c-3 2-3 5 0 7 3-2 3-5 0-7zM8 8c-3 1-4 4-2 6 3-1 4-4 2-6zM16 8c3 1 4 4 2 6-3-1-4-4-2-6zM12 12c-2 2-2 5 0 7 2-2 2-5 0-7z" fill="currentColor"/></svg>',
  iron: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M7 4h10l2 4-7 12L5 8l2-4z" fill="currentColor" opacity=".9"/><path d="M5 8h14M8 4l2 4 2-4M16 4l-2 4-2-4" stroke="#0d0c0a" stroke-width="1.1" fill="none"/></svg>',
  cloth: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M5 4h5l1 2h2l1-2h5v16H5V4z" fill="currentColor"/><path d="M8 8h8M8 12h8M8 16h5" stroke="#0d0c0a" stroke-width="1.1" fill="none"/></svg>',
  rope: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M4 10c0-3 4-5 8-5s8 2 8 5-4 5-8 5-8-2-8-5z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10c0 3 4 5 8 5s8-2 8-5" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".6"/></svg>',
  bandage: '<svg viewBox="0 0 24 24" class="h-ico"><rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)" fill="currentColor"/><rect x="7" y="7" width="10" height="10" rx="5" fill="#0d0c0a"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>',
  torch: '<svg viewBox="0 0 24 24" class="h-ico"><rect x="10" y="13" width="4" height="8" rx="1" fill="currentColor"/><path d="M12 3c-2 2-2.5 4-1.5 6 .5 1 1.5 1.5 1.5 1.5s1-.5 1.5-1.5C14.5 7 14 5 12 3z" fill="currentColor" opacity=".9"/><path d="M12 4c-1 1.5-1.2 3-.7 4.5.3.8.7 1.2.7 1.2s.4-.4.7-1.2c.5-1.5.3-3-.7-4.5z" fill="#0d0c0a" opacity=".5"/></svg>',
  food: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M6 3c-1 2.5-.5 5.5 1 8 .8 1.4 2 2.4 3 3V21h4v-7c1-.6 2.2-1.6 3-3 1.5-2.5 2-5.5 1-8-1 1.5-2.2 2.3-3.5 2.5C13.4 3.9 12.8 3 12 3s-1.4.9-2.5 2.5C8.2 5.3 7 4.5 6 3z" fill="currentColor"/></svg>',
  water: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M12 2C8 7 6 10 6 14a6 6 0 0 0 12 0c0-4-2-7-6-12zm0 18a4 4 0 0 1-4-4c0-2.4 1.5-4.8 4-8 2.5 3.2 4 5.6 4 8a4 4 0 0 1-4 4z" fill="currentColor"/></svg>',
  helmet: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M12 3a9 9 0 0 0-9 9v2h18v-2a9 9 0 0 0-9-9z" fill="currentColor"/><path d="M3 15v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2H3z" fill="currentColor" opacity=".85"/><rect x="11" y="5" width="2" height="4" fill="#0d0c0a" opacity=".4"/></svg>',
  chest: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M5 4h14v16H5V4z" fill="currentColor"/><path d="M9 4v16M15 4v16M5 9h14M5 15h14" stroke="#0d0c0a" stroke-width="1.1" fill="none"/><rect x="11" y="10" width="2" height="4" fill="#0d0c0a" opacity=".5"/></svg>',
  legs: '<svg viewBox="0 0 24 24" class="h-ico"><path d="M8 3h8v6c0 3-1.5 5-2.5 6.5L13 18H11l-.5-2.5C9.5 14 8 12 8 9V3z" fill="currentColor"/><path d="M9 3v5c0 2 .8 3.5 1.6 4.7M15 3v5c0 2-.8 3.5-1.6 4.7" stroke="#0d0c0a" stroke-width="1.1" fill="none"/></svg>',
};

/* ---------- state ---------- */
const state = {
  vitals: JSON.parse(JSON.stringify(DEMO.vitals)),
  hotbar: DEMO.hotbar.slice(),
  inventory: DEMO.inventory.slice(),
  equipment: DEMO.equipment.slice(),
  container: DEMO.container.slice(),
  activeSlot: 0,
  connected: false,
  ping: 0,
  playerAngle: 0,
  mmZoom: 1,
};

/* ---------- helpers ---------- */
function $(sel) { return document.querySelector(sel); }
function iconHtml(id) { return ICONS[id] || ''; }

function setVital(key, fillEl, numEl) {
  const v = state.vitals[key];
  const pct = Math.max(0, Math.min(100, (v.cur / v.max) * 100));
  fillEl.style.transform = `scaleX(${pct / 100})`;
  numEl.textContent = `${Math.round(v.cur)} / ${v.max}`;
}

function renderVitals() {
  setVital('hp', $('#hpFill'), $('#hpNum'));
  setVital('hunger', $('#hungerFill'), $('#hungerNum'));
  setVital('thirst', $('#thirstFill'), $('#thirstNum'));
  setVital('stamina', $('#staminaFill'), $('#staminaNum'));
}

function renderHotbar() {
  const bar = $('#hotbar');
  bar.innerHTML = '';
  state.hotbar.forEach((slot, i) => {
    const el = document.createElement('div');
    el.className = 'hslot' + (i === state.activeSlot ? ' sel' : '') + (!slot.id ? ' empty' : '');
    el.dataset.index = i;
    el.innerHTML = iconHtml(slot.icon) + (slot.count > 0 ? `<span class="h-num">${slot.count}</span>` : '');
    el.addEventListener('click', () => {
      state.activeSlot = i;
      renderHotbar();
    });
    bar.appendChild(el);
  });
}

function renderGrid(sel, items) {
  const grid = $(sel);
  grid.innerHTML = '';
  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'islot' + (!item.id ? ' empty' : '');
    el.innerHTML = iconHtml(item.icon) + (item.count > 0 ? `<span class="h-num">${item.count}</span>` : '') + (item.name ? `<span class="islot-name">${item.name}</span>` : '');
    grid.appendChild(el);
  });
}

function renderEquipment() {
  const grid = $('#equipGrid');
  grid.innerHTML = '';
  state.equipment.forEach(eq => {
    const el = document.createElement('div');
    el.className = 'equip-slot';
    el.innerHTML = iconHtml(eq.icon) + `<div><div class="eq-label">${eq.slot}</div><div class="eq-item">${eq.item}</div></div>`;
    grid.appendChild(el);
  });
}

function renderMinimap() {
  $('#mmMap').style.transform = `scale(${state.mmZoom})`;
  $('#mmPlayer').style.transform = `rotate(${state.playerAngle}deg)`;
}

function setConnection(ok, ping) {
  state.connected = ok;
  state.ping = ping;
  const dot = $('#connDot');
  dot.className = 'conn-dot ' + (ok ? 'ok' : 'bad');
  $('#connText').textContent = ok ? 'Соединено' : 'Нет соединения';
  $('#connPing').textContent = ok ? `${ping} мс` : '—';
}

/* ---------- windows ---------- */
function openWindow(name) {
  $('#backdrop').hidden = false;
  $(`#window-${name}`).hidden = false;
}
function closeAllWindows() {
  $('#backdrop').hidden = true;
  ['inventory', 'equipment', 'container'].forEach(n => {
    $(`#window-${n}`).hidden = true;
  });
}

/* ---------- demo simulation (clearly marked) ---------- */
function simulate() {
  // vitals slowly drift (demo only)
  const v = state.vitals;
  v.hunger.cur = Math.max(20, v.hunger.cur - 0.05);
  v.thirst.cur = Math.max(20, v.thirst.cur - 0.08);
  v.stamina.cur = Math.min(100, v.stamina.cur + 0.2);
  renderVitals();

  // ping jitter (demo only)
  const ping = Math.round(30 + Math.sin(Date.now() / 900) * 12 + Math.random() * 8);
  setConnection(true, ping);

  // player marker rotation (demo only)
  state.playerAngle = (state.playerAngle + 0.4) % 360;
  renderMinimap();
}

/* ---------- init ---------- */
function init() {
  renderVitals();
  renderHotbar();
  renderGrid('#invGrid', state.inventory);
  renderEquipment();
  renderGrid('#containerGrid', state.container);
  renderMinimap();
  setConnection(false, 0);

  // demo: "connect" after 800ms
  setTimeout(() => setConnection(true, 42), 800);

  // window controls
  document.querySelectorAll('.action-btn').forEach(btn => {
    btn.addEventListener('click', () => openWindow(btn.dataset.open));
  });
  document.querySelectorAll('.w-close').forEach(btn => {
    btn.addEventListener('click', () => closeAllWindows());
  });
  $('#backdrop').addEventListener('click', closeAllWindows);

  // minimap zoom
  document.querySelectorAll('.mm-zoom button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.mmZoom = Math.max(1, Math.min(2.5, state.mmZoom + (btn.dataset.zoom === 'in' ? 0.4 : -0.4)));
      renderMinimap();
    });
  });

  // interaction prompt demo
  const prompt = $('#prompt');
  prompt.hidden = false;
  let promptVisible = true;
  setInterval(() => {
    promptVisible = !promptVisible;
    prompt.hidden = !promptVisible;
  }, 4000);

  // demo loop
  setInterval(simulate, 200);
}

document.addEventListener('DOMContentLoaded', init);
