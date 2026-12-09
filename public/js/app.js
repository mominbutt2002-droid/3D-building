// Состояние 3D-шоурума новостройки, выбор этажа/квартиры, 2D-план, 3D-прогулка и заявки.
import { t, getLang, setLang, applyStatic } from './i18n.js';
import { checkItem, findPlace, shortage, rotated, footprint } from './geometry.js';
import { DEFAULT_STYLE } from './furniture3d.js';
import { createPlanner } from './planner.js';
import { createScene3D } from './scene3d.js';
import {
  generateBuilding, generateApartment, composeFloorScene, FLOOR_SLOTS,
  shuffleApartmentFurniture, toggleDoor, setAllDoors,
} from './building.js';

const state = {
  catalogData: null,
  catalog: [],
  roomTypes: [],
  building: null,
  selectedFloor: 8,
  selectedSlotIndex: 0, // по умолчанию 1-я квартира (СЗ угловая) на 8 этаже
  activeRoomId: null,
  extraSeed: 0,
  view: loadSaved('planner-view', 'split'), // plan | 3d | split
  activePane: 'plan',
  selectedId: null,
  nextId: 1000,
  lastValid: null,
  message: null,
  viewerHeight: loadViewerHeight(),
};

let scene3d;

const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;

function loadViewerHeight() {
  try {
    const v = Number(localStorage.getItem('planner-viewer-height'));
    if (Number.isInteger(v) && v >= 100 && v <= 230) return v;
  } catch { /* хранилище недоступно */ }
  return 170;
}

function loadSaved(key, fallback) {
  try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* не критично */ }
}

const $ = (sel) => document.querySelector(sel);
const floorSelect = $('#floor-select');
const floorMapEl = $('#floor-map');
const roomListEl = $('#room-list');
const addForm = $('#add-form');
const catalogSelect = $('#catalog-select');
const messageEl = $('#message');

// ---------- помощники ----------

const nameOf = (item) => item.name?.[getLang()] ?? item.name?.ru ?? item.catalogId ?? '';
const roomNameOf = (rm) => rm.name?.[getLang()] ?? rm.name?.ru ?? rm.type;

function currentApartment() {
  if (!state.building) return null;
  if (state.selectedFloor === 0) return state.building.parking || null;
  const fl = state.building.floors[state.selectedFloor - 1];
  return fl?.units[state.selectedSlotIndex] || null;
}

function currentFloorScene() {
  if (!state.building) return null;
  if (state.selectedFloor === 0) return state.building.parking || null;
  return state.building.floors[state.selectedFloor - 1]?.floorScene || null;
}

function activeRoom() {
  const apt = currentApartment();
  if (!apt) return null;
  return apt.rooms.find((r) => r.id === state.activeRoomId) || apt.rooms[0];
}

function findItemWithRoom(id) {
  const apt = currentApartment();
  if (!apt || id === null || id === undefined) return null;
  for (const rm of apt.rooms) {
    const it = (rm.items || []).find((x) => x.id === id);
    if (it) return { item: it, room: rm };
  }
  return null;
}

const selected = () => findItemWithRoom(state.selectedId)?.item || null;
const onFloor = (problems) => problems.filter((p) => p.type !== 'height');

function describe(problems, room) {
  return problems.map((p) => {
    if (p.type === 'wall') return t(`wall_${p.side}`, { cm: p.cm });
    if (p.type === 'height') return t('tooHigh', { cm: p.cm });
    const other = (room.items || []).find((x) => x.id === p.id);
    return t('overlap', { name: other ? nameOf(other) : '?' });
  }).join('; ');
}

function shortageText(item, s) {
  const parts = [];
  if (s.byWidth > 0) parts.push(t('byWidth', { cm: s.byWidth }));
  if (s.byLength > 0) parts.push(t('byLength', { cm: s.byLength }));
  if (s.byHeight > 0) parts.push(t('byHeight', { cm: s.byHeight }));
  return t('noPlace', { name: nameOf(item), parts: parts.join(', ') });
}

function say(type, render) {
  state.message = { type, render };
  messageEl.className = `message ${type}`;
  messageEl.textContent = render();
  if (scene3d?.isOpen() && state.view === '3d') toast(type, messageEl.textContent);
}

let toastTimer;
function toast(type, text) {
  const el = $('#v3-toast');
  el.className = `v3-toast ${type}`;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, type === 'error' ? 6000 : 3500);
}

function setViewerHeight(input) {
  const raw = input.value.trim();
  const v = Number(raw);
  if (!raw || !Number.isInteger(v) || v < HEIGHT_MIN || v > HEIGHT_MAX) {
    say('error', () => t('badNumber', { field: t('viewerHeight'), min: HEIGHT_MIN, max: HEIGHT_MAX }));
    return false;
  }
  state.viewerHeight = v;
  save('planner-viewer-height', String(v));
  $('#viewer-height').value = v;
  $('#v3-height').value = v;
  scene3d?.refresh();
  return true;
}

function formatPrice(usd) {
  return `$${usd.toLocaleString('ru-RU')}`;
}

// ---------- отрисовка и интерфейс ----------

const planner = createPlanner($('#plan'), {
  getView() {
    const apt = currentApartment();
    if (!apt) {
      return {
        room: { width: 400, length: 350, height: 300 },
        items: [],
        selectedId: null,
        badIds: new Set(),
        labelOf: () => ['', ''],
        cm: t('cm'),
      };
    }
    const badIds = new Set();
    for (const rm of apt.rooms) {
      for (const it of rm.items || []) {
        if (checkItem(it, rm, rm.items).length) badIds.add(it.id);
      }
    }
    return {
      apartment: apt,
      activeRoomId: state.activeRoomId,
      room: { width: apt.width, length: apt.length, height: apt.height },
      items: apt.rooms.flatMap((r) => r.items || []),
      selectedId: state.selectedId,
      badIds,
      roomNameOf,
      labelOf: (it) => [nameOf(it), `${it.w}×${it.l}`],
      cm: t('cm'),
    };
  },
  onSelectRoom(roomId) {
    state.activeRoomId = roomId;
    renderRoomList();
    renderItemList();
    planner.draw();
  },
  onSelect(id) {
    state.selectedId = id;
    render();
  },
  onDragStart(id) {
    const found = findItemWithRoom(id);
    if (!found) return;
    state.activeRoomId = found.room.id;
    state.lastValid = checkItem(found.item, found.room, found.room.items).length === 0
      ? { x: found.item.x, y: found.item.y } : null;
  },
  onDragMove(id, x, y) {
    const found = findItemWithRoom(id);
    if (!found) return;
    found.item.x = x;
    found.item.y = y;
    render();
  },
  onDragEnd(id) {
    const found = findItemWithRoom(id);
    if (!found) return;
    const { item: it, room } = found;
    const problems = onFloor(checkItem(it, room, room.items));
    if (problems.length && state.lastValid) {
      it.x = state.lastValid.x;
      it.y = state.lastValid.y;
      say('error', () => t('dropReverted', { name: nameOf(it), reasons: describe(problems, room) }));
    } else if (!problems.length) {
      say('info', () => t('position', { x: it.x, y: it.y }));
    }
    state.lastValid = null;
    render();
  },
  onWindowDrag() {},
  onToggleDoor(doorId) {
    const apt = currentApartment();
    const fScene = currentFloorScene();
    let isOpen = true;
    if (apt) isOpen = toggleDoor(apt, doorId) ?? isOpen;
    if (fScene && fScene !== apt) isOpen = toggleDoor(fScene, doorId) ?? isOpen;
    say('info', () => (isOpen ? 'Дверь открыта.' : 'Дверь закрыта.'));
    render();
  },
});

function renderFloorSelect() {
  if (!state.building) return;
  floorSelect.innerHTML = '';
  for (let f = state.building.floorsCount; f >= 1; f--) {
    const opt = document.createElement('option');
    opt.value = f;
    opt.textContent = `${f} ${t('floorShort')} ${f >= 15 ? '★' : ''}`;
    floorSelect.appendChild(opt);
  }
  const parkOpt = document.createElement('option');
  parkOpt.value = 0;
  parkOpt.textContent = 'P (-1 Паркинг)';
  floorSelect.appendChild(parkOpt);
  floorSelect.value = state.selectedFloor;
}

function renderFloorMap() {
  if (!state.building) return;
  floorMapEl.innerHTML = '';
  if (state.selectedFloor === 0) {
    const p = state.building.parking;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'unit-btn active';
    btn.style.gridColumn = '1 / -1';
    btn.innerHTML = `
      <span class="u-top"><span>Зона P (-1)</span><span>Подземный паркинг</span></span>
      <span>${p.areaSqm} м² • Лифт и лестница</span>
    `;
    floorMapEl.appendChild(btn);
    return;
  }
  const fl = state.building.floors[state.selectedFloor - 1];
  for (const unit of fl.units) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `unit-btn ${unit.corner ? 'corner' : 'inner'} ${unit.status} ${unit.slotIndex === state.selectedSlotIndex ? 'active' : ''}`;
    const tag = unit.corner ? t('cornerBadge') : t('innerBadge');
    btn.innerHTML = `
      <span class="u-top"><span>№${unit.number}</span><span>${t('roomsShort', { n: unit.roomCount })}</span></span>
      <span>${unit.areaSqm} м²</span>
      <span class="u-tag">${tag}</span>
    `;
    btn.addEventListener('click', () => selectUnit(unit.slotIndex));
    floorMapEl.appendChild(btn);
  }
}

function renderAptCard() {
  const apt = currentApartment();
  if (!apt) return;
  if (apt.isParking) {
    $('#apt-title').textContent = 'Подземный паркинг (-1 эт.)';
    const badge = $('#apt-badge');
    badge.textContent = t('statusAvailable');
    badge.className = 'badge available';
    $('#apt-area').textContent = `${apt.areaSqm} м²`;
    $('#apt-height').textContent = `${(apt.height / 100).toFixed(2)} м`;
    $('#apt-price').textContent = formatPrice(apt.priceUsd);
    $('#apt-banner').textContent = `Подземный паркинг (-1 этаж) • ${apt.areaSqm} м²`;
    return;
  }
  $('#apt-title').textContent = `Кв. №${apt.number} (${apt.floor} ${t('floorShort')})`;
  const badge = $('#apt-badge');
  badge.textContent = apt.status === 'reserved' ? t('statusReserved') : t('statusAvailable');
  badge.className = `badge ${apt.status}`;
  $('#apt-area').textContent = `${apt.areaSqm} м²`;
  $('#apt-height').textContent = `${(apt.height / 100).toFixed(2)} м`;
  $('#apt-price').textContent = formatPrice(apt.priceUsd);

  if (apt?.isParking) {
    say('info', () => `Подземный паркинг (-1 этаж) • ${apt.areaSqm} м²`);
    return;
  }
  const pos = apt.positionLabel?.[getLang()] ?? apt.positionLabel?.ru ?? apt.slotCode;
  $('#apt-banner').textContent = t('aptSelected', {
    num: apt.number, floor: apt.floor, rooms: apt.roomCount, pos, area: apt.areaSqm,
  });
}

function renderRoomList() {
  const apt = currentApartment();
  if (!apt) return;
  roomListEl.innerHTML = '';
  for (const rm of apt.rooms) {
    const li = document.createElement('li');
    li.className = rm.id === state.activeRoomId ? 'active' : '';
    const area = ((rm.width * rm.length) / 10000).toFixed(1);
    const winCount = (rm.windows || []).length;
    const tag = rm.isCommon ? ' (общее)' : (winCount > 1 ? ' (панорам.)' : '');
    li.innerHTML = `<span>${roomNameOf(rm)}${tag}</span><span>${area} м²</span>`;
    li.addEventListener('click', () => {
      state.activeRoomId = rm.id;
      renderRoomList();
      renderItemList();
      planner.draw();
      if (state.view === '3d' || state.view === 'split') {
        scene3d?.setMode('walk', rm.id);
      }
    });
    roomListEl.appendChild(li);
  }
}

function renderSelected() {
  const found = findItemWithRoom(state.selectedId);
  const info = $('#selected-info');
  const findBtn = $('#btn-find');
  const delBtn = $('#btn-delete');
  const rotBtns = document.querySelectorAll('#selected-card [data-rot]');
  if (!found) {
    info.textContent = t('noSelection');
    for (const b of [findBtn, delBtn, ...rotBtns]) b.disabled = true;
    return;
  }
  const { item: it, room } = found;
  for (const b of [findBtn, delBtn, ...rotBtns]) b.disabled = false;
  const f = footprint(it);
  const problems = checkItem(it, room, room.items);
  info.textContent = `${nameOf(it)} (${f.w}×${f.l} ${t('cm')}, ${it.rot}°) — x: ${it.x}, y: ${it.y}`
    + (problems.length ? ` — ${describe(problems, room)}` : '');
}

function renderItemList() {
  const ul = $('#item-list');
  const rm = activeRoom();
  ul.innerHTML = '';
  const items = rm?.items || [];
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = t('empty');
    ul.appendChild(li);
    return;
  }
  for (const it of items) {
    const li = document.createElement('li');
    const bad = checkItem(it, rm, items).length > 0;
    li.className = [it.id === state.selectedId ? 'selected' : '', bad ? 'bad' : ''].filter(Boolean).join(' ');
    li.innerHTML = `<span>${nameOf(it)}</span><span class="dims">${t('dims', it)}</span>`;
    li.addEventListener('click', () => { state.selectedId = it.id; render(); });
    ul.appendChild(li);
  }
}

function render() {
  renderSelected();
  renderItemList();
  planner.draw();
  scene3d?.refresh();
}

function selectUnit(slotIndex) {
  state.selectedSlotIndex = slotIndex;
  const apt = currentApartment();
  state.activeRoomId = apt?.rooms[0]?.id || null;
  state.selectedId = null;
  renderFloorMap();
  renderAptCard();
  renderRoomList();
  render();
  if (scene3d?.getMode?.() === 'walk') {
    scene3d.setMode('walk', apt?.isParking ? 'floor-lobby' : null);
  }
  if (apt?.isParking) {
    say('info', () => `Подземный паркинг (-1 этаж) • ${apt.areaSqm} м²`);
    return;
  }
  const pos = apt.positionLabel?.[getLang()] ?? apt.positionLabel?.ru ?? apt.slotCode;
  say('info', () => t('aptSelected', {
    num: apt.number, floor: apt.floor, rooms: apt.roomCount, pos, area: apt.areaSqm,
  }));
}

// ---------- действия над мебелью ----------

function rotateSelected(by = 90) {
  const found = findItemWithRoom(state.selectedId);
  if (!found) return;
  const { item: it, room } = found;
  const candidate = rotated(it, room, by);
  const problems = onFloor(checkItem(candidate, room, room.items));
  if (problems.length) {
    say('error', () => t('rotateBlocked', { by, name: nameOf(it), reasons: describe(problems, room) }));
    return;
  }
  it.rot = candidate.rot;
  it.x = candidate.x;
  it.y = candidate.y;
  say('info', () => t('rotatedBy', { by, rot: it.rot }));
  render();
}

function findFreePlace() {
  const found = findItemWithRoom(state.selectedId);
  if (!found) return;
  const { item: it, room } = found;
  if (checkItem(it, room, room.items).length === 0) {
    say('ok', () => t('alreadyOk', { name: nameOf(it) }));
    return;
  }
  const place = findPlace(it, room, room.items);
  if (!place) {
    say('error', () => shortageText(it, shortage(it, room, room.items)));
    return;
  }
  const turned = place.rot !== it.rot;
  it.x = place.x;
  it.y = place.y;
  it.rot = place.rot;
  say('ok', () => t('placed', {
    name: nameOf(it), x: it.x, y: it.y, rotated: turned ? t('placedRotated') : '',
  }));
  render();
}

function deleteSelected() {
  const found = findItemWithRoom(state.selectedId);
  if (!found) return;
  const { item: it, room } = found;
  room.items = room.items.filter((x) => x.id !== it.id);
  state.selectedId = null;
  say('info', () => t('deleted', { name: nameOf(it) }));
  render();
}

// ---------- события форм и кнопок ----------

floorSelect.addEventListener('change', () => {
  state.selectedFloor = Number(floorSelect.value);
  selectUnit(state.selectedSlotIndex);
});

$('#btn-randomize').addEventListener('click', () => {
  if (state.selectedFloor === 0) return;
  state.extraSeed += 1;
  const slot = FLOOR_SLOTS[state.selectedSlotIndex];
  const fl = state.building.floors[state.selectedFloor - 1];
  fl.units[state.selectedSlotIndex] = generateApartment(state.selectedFloor, slot, state.catalogData, state.extraSeed);
  fl.floorScene = composeFloorScene(state.selectedFloor, fl.units);
  selectUnit(state.selectedSlotIndex);
});

$('#btn-enter-3d').addEventListener('click', () => {
  setView(state.view === 'plan' ? '3d' : state.view);
  scene3d?.setMode('walk');
});

$('#btn-view-tower').addEventListener('click', () => {
  setView(state.view === 'plan' ? '3d' : state.view);
  scene3d?.setMode('building');
});

$('#btn-shuffle-furniture').addEventListener('click', () => {
  const apt = currentApartment();
  if (!apt || !state.catalogData) return;
  shuffleApartmentFurniture(apt, state.catalogData, Date.now());
  state.selectedId = null;
  say('ok', () => t('furnitureShuffled'));
  render();
});

let allDoorsOpen = true;
$('#btn-toggle-doors').addEventListener('click', () => {
  const apt = currentApartment();
  const fScene = currentFloorScene();
  if (!apt) return;
  allDoorsOpen = !allDoorsOpen;
  setAllDoors(apt, allDoorsOpen);
  if (fScene && fScene !== apt) setAllDoors(fScene, allDoorsOpen);
  say('info', () => t(allDoorsOpen ? 'allDoorsOpen' : 'allDoorsClosed'));
  render();
});

$('#booking-form').addEventListener('submit', async (evt) => {
  evt.preventDefault();
  const fd = new FormData(evt.target);
  const name = String(fd.get('name') || '').trim();
  const phone = String(fd.get('phone') || '').trim();
  if (!name || !phone) {
    say('error', () => t('bookError'));
    return;
  }
  const apt = currentApartment();
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name, phone,
        apartmentId: apt?.id,
        floor: apt?.floor,
        unitNumber: apt?.number,
        areaSqm: apt?.areaSqm,
        priceUsd: apt?.priceUsd,
      }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    evt.target.reset();
    say('ok', () => t('bookSuccess', { num: apt?.number || 1, floor: apt?.floor || 1 }));
  } catch {
    say('error', () => t('bookError'));
  }
});

addForm.addEventListener('submit', (evt) => {
  evt.preventDefault();
  const rm = activeRoom();
  if (!rm) return;
  const c = state.catalog.find((x) => x.id === catalogSelect.value);
  if (!c) return;
  const w = Number(addForm.elements.w.value);
  const l = Number(addForm.elements.l.value);
  const h = Number(addForm.elements.h.value);
  const item = { id: state.nextId++, catalogId: c.id, name: c.name, w, l, h, rot: 0, x: 0, y: 0 };
  const place = findPlace(item, rm, rm.items);
  if (!place) {
    say('error', () => shortageText(item, shortage(item, rm, rm.items)));
    return;
  }
  Object.assign(item, place);
  rm.items.push(item);
  state.selectedId = item.id;
  say('ok', () => t('added', { name: nameOf(item) }));
  render();
});

catalogSelect.addEventListener('change', () => {
  const c = state.catalog.find((x) => x.id === catalogSelect.value);
  if (!c) return;
  addForm.elements.w.value = c.w;
  addForm.elements.l.value = c.l;
  addForm.elements.h.value = c.h;
});

for (const b of document.querySelectorAll('#selected-card [data-rot]')) {
  b.addEventListener('click', () => rotateSelected(Number(b.dataset.rot)));
}
$('#btn-find').addEventListener('click', findFreePlace);
$('#btn-delete').addEventListener('click', deleteSelected);

document.addEventListener('keydown', (evt) => {
  const tag = evt.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || evt.target?.isContentEditable) return;
  if (state.selectedId === null || state.selectedId === undefined) return;
  if (evt.key === 'Delete' || evt.key === 'Backspace') {
    evt.preventDefault();
    deleteSelected();
  } else if (evt.key === 'Escape') {
    state.selectedId = null;
    render();
  }
});

for (const inp of [$('#viewer-height'), $('#v3-height')]) {
  inp.value = state.viewerHeight;
  inp.addEventListener('change', () => setViewerHeight(inp));
}

// ---------- виды: План / 3D / План + 3D ----------

function changeFloorInWalk(nextFloor, via = 'lobby', stairDir = null) {
  if (nextFloor < 0 || nextFloor > 16) return;
  state.selectedFloor = nextFloor;
  floorSelect.value = nextFloor;
  const apt = currentApartment();
  state.activeRoomId = apt?.rooms.find((r) => r.type === (via === 'elevator' ? 'elevator' : via === 'stairs' ? 'stairs' : 'lobby'))?.id || apt?.rooms[0]?.id || null;
  renderFloorMap();
  renderAptCard();
  renderRoomList();
  renderSelected();
  renderItemList();
  planner.draw();
  scene3d?.arriveOnFloor(via, stairDir);
  say('ok', () => (nextFloor === 0
    ? 'Подземный паркинг (-1 этаж).'
    : `${nextFloor} этаж — все 6 квартир доступны из общего холла.`));
}

function showElevatorMenu(show = true) {
  const box = $('#v3-elevator');
  const grid = $('#v3-elevator-grid');
  if (!show) {
    box.hidden = true;
    return;
  }
  grid.innerHTML = '';
  const goFloor = (f) => {
    box.hidden = true;
    changeFloorInWalk(f, 'elevator');
    say('ok', () => (f === 0
      ? 'Лифт прибыл в подземный паркинг (-1 этаж). Выйдите вперёд в холл.'
      : `Лифт прибыл на ${f} этаж. Выйдите вперёд в холл ко всем квартирам.`));
  };
  for (let f = 1; f <= 16; f++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = String(f);
    if (f === state.selectedFloor) b.className = 'active';
    b.addEventListener('click', () => goFloor(f));
    grid.appendChild(b);
  }
  const pBtn = document.createElement('button');
  pBtn.type = 'button';
  pBtn.textContent = 'P (-1 Паркинг)';
  pBtn.style.gridColumn = '1 / -1';
  if (state.selectedFloor === 0) pBtn.className = 'active';
  pBtn.addEventListener('click', () => goFloor(0));
  grid.appendChild(pBtn);
  box.hidden = false;
}

$('#v3-go-lobby')?.addEventListener('click', () => {
  scene3d?.arriveOnFloor('lobby');
  say('info', () => (state.selectedFloor === 0
    ? 'Вы в холле подземного паркинга (-1).'
    : `Вы вышли в центральный холл ${state.selectedFloor} этажа (двери во все 6 квартир, лифт и лестница).`));
});

$('#v3-open-lift')?.addEventListener('click', () => {
  const box = $('#v3-elevator');
  showElevatorMenu(box.hidden);
});

$('#v3-floor-up')?.addEventListener('click', () => {
  if (state.selectedFloor < 16) changeFloorInWalk(state.selectedFloor + 1, 'lobby');
});

$('#v3-floor-down')?.addEventListener('click', () => {
  if (state.selectedFloor > 0) changeFloorInWalk(state.selectedFloor - 1, 'lobby');
});

function init3D() {
  scene3d = createScene3D({
    root: $('#view3d'),
    canvas: $('#canvas3d'),
    prompt: $('#v3-prompt'),
    help: $('#v3-help'),
    crosshair: $('#v3-cross'),
    roomHud: $('#v3-room-hud'),
    floorNav: $('#v3-floor-nav'),
    buttons: {
      building: $('#v3-building'),
      overview: $('#v3-overview'),
      walk: $('#v3-walk'),
      rotate: document.querySelectorAll('#view3d [data-rot]'),
      day: $('#v3-day'),
      lamp: $('#v3-lamp'),
      full: $('#v3-full'),
    },
    heightInput: $('#v3-height'),
    t,
    getData() {
      const apt = currentApartment();
      const fScene = currentFloorScene();
      const badIds = new Set();
      if (apt) {
        for (const rm of apt.rooms) {
          for (const it of rm.items || []) {
            if (checkItem(it, rm, rm.items).length) badIds.add(it.id);
          }
        }
      }
      return {
        building: state.building,
        selectedFloor: state.selectedFloor,
        selectedSlotIndex: state.selectedSlotIndex,
        apartment: apt,
        floorScene: fScene,
        room: apt ? { width: apt.width, length: apt.length, height: apt.height } : { width: 400, length: 350, height: 300 },
        items: apt ? apt.rooms.flatMap((r) => r.items || []) : [],
        style: DEFAULT_STYLE,
        window: null,
        badIds,
        selectedId: state.selectedId,
        viewerHeight: state.viewerHeight,
        roomNameOf,
      };
    },
    onSelect(id) { state.selectedId = id; render(); },
    onRotate(id, by) { state.selectedId = id; rotateSelected(by); },
    onToggleDoor(doorId) {
      const apt = currentApartment();
      const fScene = currentFloorScene();
      let isOpen = true;
      if (apt) isOpen = toggleDoor(apt, doorId) ?? isOpen;
      if (fScene && fScene !== apt) isOpen = toggleDoor(fScene, doorId) ?? isOpen;
      say('info', () => t(isOpen ? 'doorOpen' : 'doorClosed'));
      render();
    },
    onFloorChange(nextFloor, via = 'stairs', stairDir = null) {
      changeFloorInWalk(nextFloor, via, stairDir);
    },
    onElevatorEnter(show = true) {
      showElevatorMenu(show);
    },
    onEnterUnit(slotIndex) {
      if (state.selectedFloor === 0 || slotIndex === state.selectedSlotIndex) return;
      state.selectedSlotIndex = slotIndex;
      const apt = currentApartment();
      state.activeRoomId = apt?.rooms[0]?.id || null;
      renderFloorMap();
      renderAptCard();
      renderRoomList();
      renderSelected();
      renderItemList();
      planner.draw();
    },
    notify: say,
    isKeyTarget: () => state.view === '3d' || (state.view === 'split' && state.activePane === '3d'),
    onActivate: () => { state.activePane = '3d'; },
  });
}

function setView(next) {
  if (next !== 'plan' && !scene3d) init3D();
  if (next !== 'plan' && !scene3d) {
    say('error', () => t('noWebgl'));
    next = 'plan';
  }
  state.view = next;
  save('planner-view', next);
  $('#views').className = `views view-${next}`;
  for (const b of document.querySelectorAll('.view-switch [data-view]')) {
    b.classList.toggle('active', b.dataset.view === next);
  }
  if (next === 'plan') scene3d?.hide();
  else scene3d?.show();
  planner.draw();
}

for (const b of document.querySelectorAll('.view-switch [data-view]')) {
  b.addEventListener('click', () => setView(b.dataset.view));
}

// ---------- язык ----------

function populateCatalog() {
  const cur = catalogSelect.value;
  catalogSelect.innerHTML = '';
  for (const c of state.catalog) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${nameOf(c)} (${c.w}×${c.l})`;
    catalogSelect.appendChild(opt);
  }
  if (cur && state.catalog.some((c) => c.id === cur)) catalogSelect.value = cur;
  else if (state.catalog.length) {
    catalogSelect.value = state.catalog[0].id;
    catalogSelect.dispatchEvent(new Event('change'));
  }
}

function applyLang(next) {
  setLang(next);
  applyStatic();
  for (const b of document.querySelectorAll('.lang [data-lang]')) {
    b.classList.toggle('active', b.dataset.lang === getLang());
  }
  populateCatalog();
  renderFloorSelect();
  renderFloorMap();
  renderAptCard();
  renderRoomList();
  if (state.message) messageEl.textContent = state.message.render();
  scene3d?.refreshTexts();
  render();
}

for (const b of document.querySelectorAll('.lang [data-lang]')) {
  b.addEventListener('click', () => applyLang(b.dataset.lang));
}

// ---------- старт ----------

async function boot() {
  try {
    const res = await fetch('/api/catalog');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    state.catalogData = await res.json();
    state.catalog = state.catalogData.items;
    state.roomTypes = state.catalogData.rooms;
    state.building = generateBuilding(state.catalogData, { floors: 16 });
    const apt = currentApartment();
    state.activeRoomId = apt?.rooms[0]?.id || null;
    applyLang(getLang());
    setView(state.view);
    if (apt?.isParking) {
    say('info', () => `Подземный паркинг (-1 этаж) • ${apt.areaSqm} м²`);
    return;
  }
  const pos = apt.positionLabel?.[getLang()] ?? apt.positionLabel?.ru ?? apt.slotCode;
    say('info', () => t('aptSelected', {
      num: apt.number, floor: apt.floor, rooms: apt.roomCount, pos, area: apt.areaSqm,
    }));
  } catch (err) {
    console.error(err);
    applyStatic();
    say('error', () => t('catalogError'));
  }
}

boot();
