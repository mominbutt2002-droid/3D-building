// Чистая геометрия плана (без DOM). Все величины — целые сантиметры.
// Комната: { width, length, height }. Ось X — ширина, ось Y — длина.
// Предмет: { id, w, l, h, x, y, rot }, x/y — левый верхний угол,
// rot — 0, 90, 180 или 270 (по часовой стрелке на плане). При rot = 0 лицевая
// сторона смотрит вниз плана (+Y), при 90 — влево, 180 — вверх, 270 — вправо.

export const isSideways = (rot) => rot % 180 === 90;
export const nextRot = (rot, by = 90) => ((rot || 0) + by) % 360;

export function footprint(item) {
  return isSideways(item.rot) ? { w: item.l, l: item.w } : { w: item.w, l: item.l };
}

export function rectOf(item) {
  const f = footprint(item);
  return { x: item.x, y: item.y, w: f.w, l: f.l };
}

// Строгое пересечение: касание сторонами допускается.
export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.l && b.y < a.y + a.l;
}

// Список проблем предмета на текущей позиции.
// { type: 'wall', side: 'left'|'right'|'top'|'bottom', cm }
// { type: 'overlap', id }
// { type: 'height', cm }
export function checkItem(item, room, items) {
  const r = rectOf(item);
  const problems = [];
  if (r.x < 0) problems.push({ type: 'wall', side: 'left', cm: -r.x });
  if (r.x + r.w > room.width) problems.push({ type: 'wall', side: 'right', cm: r.x + r.w - room.width });
  if (r.y < 0) problems.push({ type: 'wall', side: 'top', cm: -r.y });
  if (r.y + r.l > room.length) problems.push({ type: 'wall', side: 'bottom', cm: r.y + r.l - room.length });
  if (item.h > room.height) problems.push({ type: 'height', cm: item.h - room.height });
  for (const other of items) {
    if (other.id !== item.id && overlaps(r, rectOf(other))) {
      problems.push({ type: 'overlap', id: other.id });
    }
  }
  return problems;
}

// Помещается ли прямоугольник в комнату без пересечений с препятствиями.
function fitsFloor(r, room, obstacles) {
  if (r.x < 0 || r.y < 0 || r.x + r.w > room.width || r.y + r.l > room.length) return false;
  return !obstacles.some((o) => overlaps(r, o));
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((a, b) => a - b);
}

// Поворот на by = 90, 180 или 270° по часовой стрелке вокруг центра, с привязкой к 1 см.
// Если room задана, предмет у стены прижимается обратно внутрь комнаты
// (диван в углу после поворота остаётся в углу, а не вылезает за стену).
export function rotated(item, room, by = 90) {
  const f = footprint(item);
  const cx = item.x + f.w / 2;
  const cy = item.y + f.l / 2;
  const rot = nextRot(item.rot, by);
  const nf = footprint({ ...item, rot });
  let x = Math.round(cx - nf.w / 2);
  let y = Math.round(cy - nf.l / 2);
  if (room) {
    // стоял вплотную к стене — остаётся вплотную к ней
    if (item.x === 0) x = 0;
    else if (item.x + f.w === room.width) x = room.width - nf.w;
    if (item.y === 0) y = 0;
    else if (item.y + f.l === room.length) y = room.length - nf.l;
    if (nf.w <= room.width) x = Math.min(Math.max(x, 0), room.width - nf.w);
    if (nf.l <= room.length) y = Math.min(Math.max(y, 0), room.length - nf.l);
  }
  return { ...item, rot, x, y };
}

// Ищет свободную позицию для предмета (сам предмет в препятствия не входит).
// Перебирает обе ориентации; кандидаты по X — стены и края других предметов
// (любое свободное место можно сдвинуть влево/вверх до упора в такой край,
// поэтому перебор полный). Из подходящих выбирается ближайшая к текущему
// положению; сначала пробуем текущую ориентацию.
// Возвращает { x, y, rot } или null.
export function findPlace(item, room, items) {
  if (item.h > room.height) return null;
  const obstacles = items.filter((o) => o.id !== item.id).map(rectOf);
  const cur = rectOf(item);
  const cx = cur.x + cur.w / 2;
  const cy = cur.y + cur.l / 2;
  const rots = item.w === item.l ? [item.rot] : [item.rot, nextRot(item.rot)];

  for (const rot of rots) {
    const f = footprint({ ...item, rot });
    if (f.w > room.width || f.l > room.length) continue;
    const maxX = room.width - f.w;
    const maxY = room.length - f.l;
    const xs = uniqueSorted([
      0, maxX, ...(rot === item.rot ? [item.x] : []),
      ...obstacles.flatMap((o) => [o.x + o.w, o.x - f.w]),
    ]).filter((x) => x >= 0 && x <= maxX);
    const ys = uniqueSorted([
      0, maxY, ...(rot === item.rot ? [item.y] : []),
      ...obstacles.flatMap((o) => [o.y + o.l, o.y - f.l]),
    ]).filter((y) => y >= 0 && y <= maxY);

    let best = null;
    let bestDist = Infinity;
    for (const x of xs) {
      for (const y of ys) {
        const r = { x, y, w: f.w, l: f.l };
        if (!fitsFloor(r, room, obstacles)) continue;
        const dist = Math.hypot(x + f.w / 2 - cx, y + f.l / 2 - cy);
        if (dist < bestDist) {
          bestDist = dist;
          best = { x, y, rot };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

// Насколько не хватает места: перебирает максимальные свободные прямоугольники
// (левый край — стена или правый край предмета, верх — стена или нижний край
// предмета, правый край — стена или левый край предмета; низ — максимально
// возможный) и обе ориентации. Возвращает наименьшую нехватку:
// { byWidth, byLength, byHeight } — по осям комнаты, в см.
export function shortage(item, room, items) {
  const obstacles = items.filter((o) => o.id !== item.id).map(rectOf);
  const byHeight = Math.max(0, item.h - room.height);
  const lefts = uniqueSorted([0, ...obstacles.map((o) => o.x + o.w)]).filter((v) => v >= 0 && v < room.width);
  const tops = uniqueSorted([0, ...obstacles.map((o) => o.y + o.l)]).filter((v) => v >= 0 && v < room.length);
  const rights = uniqueSorted([room.width, ...obstacles.map((o) => o.x)]).filter((v) => v > 0 && v <= room.width);
  const sizes = [footprint({ ...item, rot: 0 }), footprint({ ...item, rot: 90 })];

  let best = null;
  for (const left of lefts) {
    for (const top of tops) {
      for (const right of rights) {
        if (right <= left) continue;
        // Самый нижний край, до которого полоса [left, right) свободна от top.
        let bottom = room.length;
        for (const o of obstacles) {
          if (o.x < right && o.x + o.w > left && o.y + o.l > top) {
            bottom = Math.min(bottom, Math.max(o.y, top));
          }
        }
        const gw = right - left;
        const gl = bottom - top;
        if (gl <= 0) continue;
        for (const f of sizes) {
          const dw = Math.max(0, f.w - gw);
          const dl = Math.max(0, f.l - gl);
          if (!best || dw + dl < best.byWidth + best.byLength) {
            best = { byWidth: dw, byLength: dl };
          }
        }
      }
    }
  }
  // Свободных участков нет вовсе (комната занята целиком).
  if (!best) {
    const f = sizes[0];
    best = { byWidth: f.w, byLength: f.l };
    for (const s of sizes) {
      if (s.w + s.l < best.byWidth + best.byLength) best = { byWidth: s.w, byLength: s.l };
    }
  }
  return { ...best, byHeight };
}

// ---------- окно ----------
// Окно: { side: 'top'|'bottom'|'left'|'right', offset, width, height, sill }.
// side — стена на плане; offset — от левого (для верхней/нижней) или
// верхнего (для левой/правой) угла стены до края окна; sill — высота подоконника.

export const WINDOW_SIDES = ['top', 'right', 'bottom', 'left'];

export function wallLength(side, room) {
  return side === 'top' || side === 'bottom' ? room.width : room.length;
}

// Подгоняет окно под комнату: не шире стены, не выше потолка, целые см.
export function fitWindow(win, room) {
  const side = WINDOW_SIDES.includes(win.side) ? win.side : 'bottom';
  const len = wallLength(side, room);
  const width = Math.max(30, Math.min(Math.round(win.width), len - 10));
  const sill = Math.max(0, Math.min(Math.round(win.sill), room.height - 40));
  const height = Math.max(30, Math.min(Math.round(win.height), room.height - 5 - sill));
  const offset = Math.max(0, Math.min(Math.round(win.offset), len - width));
  return { side, offset, width, height, sill };
}

// Окно в мировых координатах 3D (X — ширина, Z — длина, Y — вверх):
// центр проёма на внутренней плоскости стены, нормаль внутрь комнаты,
// ось u вдоль стены, полуширина и полувысота.
export function windowFrame(win, room) {
  const cy = win.sill + win.height / 2;
  const along = win.offset + win.width / 2;
  const half = [win.width / 2, win.height / 2];
  switch (win.side) {
    case 'top': return { center: [along, cy, 0], normal: [0, 0, 1], u: [1, 0, 0], half };
    case 'left': return { center: [0, cy, along], normal: [1, 0, 0], u: [0, 0, 1], half };
    case 'right': return { center: [room.width, cy, along], normal: [-1, 0, 0], u: [0, 0, 1], half };
    default: return { center: [along, cy, room.length], normal: [0, 0, -1], u: [1, 0, 0], half };
  }
}

// Куда поставить окно, если тянуть его мышью к точке p (см на плане):
// ближайшая стена и центр окна под курсором.
export function windowAt(p, win, room) {
  const d = {
    top: Math.abs(p.y), bottom: Math.abs(p.y - room.length), left: Math.abs(p.x), right: Math.abs(p.x - room.width),
  };
  let side = win.side;
  for (const s of WINDOW_SIDES) if (d[s] < d[side] - 0.01) side = s;
  if (win.width > wallLength(side, room) - 10) side = win.side; // на короткую стену не помещается
  const along = side === 'top' || side === 'bottom' ? p.x : p.y;
  return fitWindow({ ...win, side, offset: along - win.width / 2 }, room);
}

// ---------- базовый набор мебели ----------
// Поворот по умолчанию — спинкой к стене: у верхней 0°, у правой 90°,
// у нижней 180°, у левой 270°.
const WALL_ROT = { top: 0, right: 90, bottom: 180, left: 270, center: 0 };

// Зоны перед дверными проёмами (глубиной depth см внутрь комнаты), чтобы мебель не перекрывала проход.
export function doorClearanceRects(room, depth = 110, pad = 12) {
  if (!room.doors || !room.doors.length) return [];
  return room.doors.map((d) => {
    const w = (d.width || 90) + pad * 2;
    const o = Math.max(0, (d.offset || 0) - pad);
    switch (d.side) {
      case 'top': return { x: o, y: 0, w: Math.min(w, room.width - o), l: Math.min(depth, room.length) };
      case 'bottom': return { x: o, y: Math.max(0, room.length - depth), w: Math.min(w, room.width - o), l: Math.min(depth, room.length) };
      case 'left': return { x: 0, y: o, w: Math.min(depth, room.width), l: Math.min(w, room.length - o) };
      default: return { x: Math.max(0, room.width - depth), y: o, w: Math.min(depth, room.width), l: Math.min(w, room.length - o) };
    }
  });
}

// Желаемая позиция предмета: у стены wall, на доле t вдоль неё (0 — начало, 1 — конец).
export function anchorPosition(item, room, wall, t = 0.5) {
  const f = footprint(item);
  const along = (len, size) => Math.round(Math.max(0, len - size) * Math.min(1, Math.max(0, t)));
  switch (wall) {
    case 'top': return { x: along(room.width, f.w), y: 0 };
    case 'bottom': return { x: along(room.width, f.w), y: room.length - f.l };
    case 'left': return { x: 0, y: along(room.length, f.l) };
    case 'right': return { x: room.width - f.w, y: along(room.length, f.l) };
    default: return { x: Math.round((room.width - f.w) / 2), y: Math.round((room.length - f.l) / 2) };
  }
}

// Расставляет набор: каждый предмет ставится как можно ближе к своей желаемой
// позиции (через findPlace). Возвращает { placed, skipped }.
// set — [{ id, wall, t, rot }], catalog — [{ id, name, w, l, h }].
export function placeSet(set, catalog, room, existing = [], firstId = 1) {
  const virtualDoors = doorClearanceRects(room).map((r, i) => ({
    id: -1000 - i, x: r.x, y: r.y, w: r.w, l: r.l, h: 10, rot: 0,
  }));
  const items = [...existing, ...virtualDoors];
  const placed = [];
  const skipped = [];
  let nextId = firstId;
  for (const entry of set) {
    const c = catalog.find((x) => x.id === entry.id);
    if (!c) continue;
    const rot = entry.rot ?? WALL_ROT[entry.wall] ?? 0;
    const item = { id: nextId, catalogId: c.id, name: c.name, w: c.w, l: c.l, h: c.h, rot, x: 0, y: 0 };
    Object.assign(item, anchorPosition(item, room, entry.wall, entry.t));
    const place = findPlace(item, room, items);
    if (!place) {
      skipped.push(item);
      continue;
    }
    Object.assign(item, place);
    items.push(item);
    placed.push(item);
    nextId += 1;
  }
  return { placed, skipped };
}

// ---------- многокомнатная квартира ----------

export function apartmentBounds(apartment) {
  let width = 0;
  let length = 0;
  let height = 0;
  let areaCm2 = 0;
  for (const r of apartment.rooms) {
    width = Math.max(width, r.x + r.width);
    length = Math.max(length, r.y + r.length);
    height = Math.max(height, r.height);
    areaCm2 += r.width * r.length;
  }
  return {
    width,
    length,
    height: height || 300,
    areaSqm: Math.round((areaCm2 / 10000) * 10) / 10,
  };
}

export function roomAt(apartment, x, z) {
  for (const r of apartment.rooms) {
    if (x >= r.x && x <= r.x + r.width && z >= r.y && z <= r.y + r.length) return r;
  }
  return null;
}

// Проходима ли точка (x, z) в квартире с радиусом игрока radius.
export function canWalkApartment(apartment, x, z, radius = 22, ghost = false, wallThickness = 12) {
  let inWalkable = false;
  for (const r of apartment.rooms) {
    if (
      x >= r.x + radius
      && x <= r.x + r.width - radius
      && z >= r.y + radius
      && z <= r.y + r.length - radius
    ) {
      inWalkable = true;
      break;
    }
    if (r.doors) {
      const margin = 2;
      const reach = radius + wallThickness + 6;
      for (const d of r.doors) {
        if (d.open === false) continue;
        const dw = d.width || 90;
        const doff = d.offset || 0;
        if (d.side === 'top' || d.side === 'bottom') {
          const wy = d.side === 'top' ? r.y : r.y + r.length;
          if (x >= r.x + doff + margin && x <= r.x + doff + dw - margin && Math.abs(z - wy) <= reach) {
            inWalkable = true;
            break;
          }
        } else {
          const wx = d.side === 'left' ? r.x : r.x + r.width;
          if (z >= r.y + doff + margin && z <= r.y + doff + dw - margin && Math.abs(x - wx) <= reach) {
            inWalkable = true;
            break;
          }
        }
      }
      if (inWalkable) break;
    }
  }
  if (!inWalkable) return false;
  if (ghost) return true;
  for (const r of apartment.rooms) {
    for (const it of r.items || []) {
      const f = footprint(it);
      const rx = r.x + it.x;
      const rz = r.y + it.y;
      const cx = Math.max(rx, Math.min(x, rx + f.w));
      const cz = Math.max(rz, Math.min(z, rz + f.l));
      if (Math.hypot(x - cx, z - cz) < radius) return false;
    }
  }
  return true;
}
