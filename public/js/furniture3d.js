// 3D-модели мебели из простых коробок (без DOM и WebGL — чистые данные).
// Мировые оси: X — ширина комнаты, Z — длина комнаты (ось Y плана), Y — вверх.
// Коробка: { x0, y0, z0, x1, y1, z1, color: [r, g, b] }, всё в см.
// Модель всегда лежит внутри габарита предмета: footprint × высота h.

const C = {
  wood: [0.66, 0.49, 0.33],
  woodDark: [0.43, 0.30, 0.19],
  woodLight: [0.84, 0.74, 0.60],
  fabric: [0.47, 0.56, 0.66],
  fabricDark: [0.36, 0.44, 0.53],
  linen: [0.94, 0.93, 0.89],
  pillow: [0.99, 0.99, 0.97],
  blanket: [0.62, 0.71, 0.80],
  white: [0.93, 0.93, 0.91],
  metal: [0.33, 0.34, 0.37],
  steel: [0.72, 0.74, 0.77],
  red: [0.9, 0.2, 0.2],
  ceramic: [0.97, 0.97, 0.98],
  black: [0.12, 0.12, 0.13],
  stone: [0.42, 0.42, 0.45],
  terracotta: [0.72, 0.4, 0.27],
  leaf: [0.24, 0.52, 0.24],
  water: [0.62, 0.8, 0.9],
  toyRed: [0.85, 0.3, 0.28],
  toyYellow: [0.95, 0.78, 0.25],
};

// Локальные координаты предмета: u — по ширине (0..w), v — по длине (0..l),
// y — по высоте (0..h). Сторона v = 0 — «спинка», прислоняется к стене.
// Детали обрезаются по габариту — для очень маленьких размеров модель не вылезет наружу.
function makeBuilder(boxes, w, l, h) {
  const clip = (a, max) => Math.min(max, Math.max(0, a));
  return (u0, y0, v0, u1, y1, v1, color) => {
    [u0, u1] = [clip(u0, w), clip(u1, w)];
    [y0, y1] = [clip(y0, h), clip(y1, h)];
    [v0, v1] = [clip(v0, l), clip(v1, l)];
    if (u1 - u0 > 0.01 && y1 - y0 > 0.01 && v1 - v0 > 0.01) {
      boxes.push({ u0, y0, v0, u1, y1, v1, color });
    }
  };
}

// Корпусная мебель: цоколь, корпус, столешница, двери/ящики с ручками спереди.
function cabinet(add, w, l, h, {
  doors = 0, drawers = 0, body = C.wood, facade = C.woodLight, topColor = C.woodDark, top: topH = 3,
} = {}) {
  const plinth = Math.min(8, h * 0.08);
  const top = Math.min(topH, h * 0.05 * (topH / 3));
  const front = Math.min(1.5, l * 0.05); // толщина фасадных деталей
  const inset = Math.min(2, w * 0.05, l * 0.05);
  add(inset, 0, inset, w - inset, plinth, l - inset, C.woodDark);
  add(0, plinth, 0, w, h - top, l - front, body);
  add(0, h - top, 0, w, h, l, topColor);
  const fy0 = plinth + 1;
  const fy1 = h - top - 1;
  if (doors > 0) {
    const dw = w / doors;
    for (let i = 0; i < doors; i++) {
      add(i * dw + 0.5, fy0, l - front, (i + 1) * dw - 0.5, fy1, l, facade);
      const hx = i % 2 === 0 ? (i + 1) * dw - 6 : i * dw + 4;
      const hy = Math.min(fy1 - 4, fy0 + (fy1 - fy0) * 0.5);
      add(hx, hy - 8, l - front, hx + 2, hy + 8, l, C.metal);
    }
  }
  if (drawers > 0) {
    const dh = (fy1 - fy0) / drawers;
    for (let i = 0; i < drawers; i++) {
      add(0.5, fy0 + i * dh + 0.5, l - front, w - 0.5, fy0 + (i + 1) * dh - 0.5, l, facade);
      const hy = fy0 + (i + 0.5) * dh;
      add(w / 2 - 8, hy - 1, l - front, w / 2 + 8, hy + 1, l, C.metal);
    }
  }
}

function bed(add, w, l, h) {
  const head = Math.min(6, l * 0.05);
  const frame = h * 0.55;
  const mattressTop = h * 0.9;
  add(0, 0, 0, w, h, head, C.woodDark); // изголовье
  add(0, 0, head, w, frame, l, C.wood); // каркас
  add(2, frame, head + 1, w - 2, mattressTop, l - 2, C.linen); // матрас
  add(2, mattressTop, head + l * 0.3, w - 2, mattressTop + Math.min(2, h - mattressTop), l - 2, C.blanket); // одеяло
  const pillows = w >= 120 ? 2 : 1;
  const pw = (w - 10) / pillows;
  const pl = Math.min(40, l * 0.2);
  for (let i = 0; i < pillows; i++) {
    add(5 + i * pw + 2, mattressTop, head + 4, 5 + (i + 1) * pw - 2, h, head + 4 + pl, C.pillow);
  }
}

function sofa(add, w, l, h) {
  const arm = Math.min(18, w * 0.12);
  const back = Math.min(22, l * 0.25);
  const base = h * 0.4;
  const seat = h * 0.52;
  add(0, 0, 0, w, base, l, C.fabricDark);
  add(arm, base, back, w - arm, seat, l - 1, C.fabric); // подушки сиденья
  add(0, base, 0, w, h, back, C.fabricDark); // спинка
  add(0, base, back, arm, h * 0.7, l, C.fabricDark); // подлокотники
  add(w - arm, base, back, w, h * 0.7, l, C.fabricDark);
}

function table(add, w, l, h) {
  const top = Math.min(4, h * 0.08);
  const leg = Math.min(6, w * 0.1, l * 0.1);
  add(0, h - top, 0, w, h, l, C.wood);
  for (const [u, v] of [[2, 2], [w - 2 - leg, 2], [2, l - 2 - leg], [w - 2 - leg, l - 2 - leg]]) {
    add(u, 0, v, u + leg, h - top, v + leg, C.woodDark);
  }
}

function desk(add, w, l, h) {
  table(add, w, l, h);
  // тумба с ящиками справа под столешницей
  const top = Math.min(4, h * 0.08);
  const cw = Math.min(40, w * 0.35);
  add(w - cw - 2, 0, 2, w - 2, h - top, l - 3, C.woodLight);
  const dh = (h - top) / 3;
  for (let i = 1; i < 3; i++) add(w - cw - 2, i * dh - 0.5, l - 3, w - 2, i * dh + 0.5, l - 2, C.woodDark);
}

function chair(add, w, l, h) {
  const seatY = Math.min(46, h * 0.5);
  const seatT = Math.min(3, h * 0.05);
  const leg = Math.min(4, w * 0.1, l * 0.1);
  for (const [u, v] of [[1, 1], [w - 1 - leg, 1], [1, l - 1 - leg], [w - 1 - leg, l - 1 - leg]]) {
    add(u, 0, v, u + leg, seatY, v + leg, C.woodDark);
  }
  add(0, seatY, 0, w, seatY + seatT, l, C.wood);
  add(1, seatY + seatT, 1, w - 1, h, 1 + Math.min(3, l * 0.08), C.wood); // спинка
}

function shelf(add, w, l, h) {
  const side = Math.min(2.5, w * 0.06);
  add(0, 0, 0, side, h, l, C.wood);
  add(w - side, 0, 0, w, h, l, C.wood);
  add(side, 0, 0, w - side, h, Math.min(1, l * 0.05), C.woodDark); // задняя стенка
  const count = Math.max(2, Math.round(h / 35));
  for (let i = 0; i <= count; i++) {
    const y = Math.min(h - 2, (h - 2) * (i / count));
    add(side, y, 0, w - side, y + 2, l, C.wood);
  }
}

function armchair(add, w, l, h) {
  sofa(add, w, l, h);
}

function coffeeTable(add, w, l, h) {
  table(add, w, l, h);
  add(4, h * 0.25, 4, w - 4, h * 0.25 + 2, l - 4, C.woodDark); // нижняя полка
}

function stool(add, w, l, h) {
  const leg = Math.min(4, w * 0.12, l * 0.12);
  for (const [u, v] of [[2, 2], [w - 2 - leg, 2], [2, l - 2 - leg], [w - 2 - leg, l - 2 - leg]]) {
    add(u, 0, v, u + leg, h - 3, v + leg, C.woodDark);
  }
  add(0, h - 3, 0, w, h, l, C.wood);
}

function toyBox(add, w, l, h) {
  add(0, 0, 0, w, h - 4, l, C.toyYellow);
  add(0, h - 4, 0, w, h, l, C.toyRed);           // крышка
  add(w * 0.35, h * 0.35, l - 1, w * 0.65, h * 0.6, l, C.toyRed); // аппликация спереди
}

function plant(add, w, l, h) {
  const pot = Math.min(h * 0.3, 35);
  add(w * 0.18, 0, l * 0.18, w * 0.82, pot, l * 0.82, C.terracotta);
  add(w * 0.46, pot, l * 0.46, w * 0.54, h * 0.55, l * 0.54, C.woodDark); // стебель
  add(0, h * 0.45, 0, w, h * 0.8, l, C.leaf);
  add(w * 0.15, h * 0.8, l * 0.15, w * 0.85, h, l * 0.85, [0.3, 0.6, 0.28]);
}

// Кухонные модули: белый корпус, серая столешница
function kitchenCabinet(add, w, l, h) {
  cabinet(add, w, l, h, { doors: w > 60 ? 2 : 1, body: C.white, facade: C.ceramic, topColor: C.stone, top: 4 });
}

function sinkUnit(add, w, l, h) {
  kitchenCabinet(add, w, l, h);
  add(w * 0.2, h - 1.5, l * 0.25, w * 0.8, h, l * 0.8, C.steel);     // чаша мойки
  add(w * 0.47, h - 4, 2, w * 0.53, h, 6, C.steel);                    // смеситель (не выше h)
}

function stove(add, w, l, h) {
  add(0, 0, 0, w, h - 3, l - 1, C.white);
  add(0, h - 3, 0, w, h, l, C.black);                                  // варочная поверхность
  for (const [u, v] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.7], [0.72, 0.7]]) {
    add(w * u - 7, h - 0.5, l * v - 7, w * u + 7, h, l * v + 7, C.metal); // конфорки
  }
  add(w * 0.1, h * 0.15, l - 1, w * 0.9, h * 0.65, l, C.black);        // стекло духовки
  add(w * 0.1, h * 0.72, l - 1, w * 0.9, h * 0.8, l, C.metal);         // панель ручек
}

function fridge(add, w, l, h) {
  add(0, 0, 0, w, h, l - 1.5, C.ceramic);
  const split = h * 0.62;
  add(0.5, 1, l - 1.5, w - 0.5, split - 0.5, l, C.white);              // нижняя дверь
  add(0.5, split + 0.5, l - 1.5, w - 0.5, h - 1, l, C.white);          // верхняя дверь
  add(w - 7, split - 30, l - 1.5, w - 5, split - 8, l, C.steel);
  add(w - 7, split + 8, l - 1.5, w - 5, split + 30, l, C.steel);
}

function washer(add, w, l, h) {
  add(0, 0, 0, w, h, l - 1, C.ceramic);
  add(w * 0.2, h * 0.15, l - 1, w * 0.8, h * 0.15 + w * 0.6, l, C.black); // люк
  add(w * 0.28, h * 0.15 + w * 0.08, l - 1.2, w * 0.72, h * 0.15 + w * 0.52, l, C.water);
  add(2, h - 12, l - 1, w - 2, h - 3, l, C.steel);                       // панель управления
}

function bathtub(add, w, l, h) {
  const wall = Math.min(8, w * 0.1, l * 0.1);
  add(0, 0, 0, w, h * 0.3, l, C.ceramic);                 // дно
  add(wall, h * 0.3, wall, w - wall, h * 0.32, l - wall, C.water);
  add(0, h * 0.3, 0, wall, h, l, C.ceramic);              // борта
  add(w - wall, h * 0.3, 0, w, h, l, C.ceramic);
  add(wall, h * 0.3, 0, w - wall, h, wall, C.ceramic);
  add(wall, h * 0.3, l - wall, w - wall, h, l, C.ceramic);
  add(4, h - 6, wall * 0.3, 10, h, wall, C.steel);        // смеситель на борту
}

function shower(add, w, l, h) {
  add(0, 0, 0, w, 15, l, C.ceramic);                      // поддон
  add(0, 15, 0, w, h, 2, [0.86, 0.9, 0.93]);              // задняя стенка
  add(0, 15, 0, 2, h, l, [0.86, 0.9, 0.93]);              // боковая стенка
  add(w - 3, 15, l - 3, w, h, l, C.steel);                // стойки стеклянной двери
  add(w - 3, 15, 2, w, h, 5, C.steel);
  add(2, 15, l - 3, 5, h, l, C.steel);
  add(2, h - 3, l - 3, w, h, l, C.steel);                 // верхняя планка
  add(w - 3, h - 3, 2, w, h, l, C.steel);
  add(w * 0.4, h - 30, 2, w * 0.6, h - 26, 14, C.steel);  // лейка
}

function washbasin(add, w, l, h) {
  cabinet(add, w, l, h - 12, { doors: 1, body: C.white, facade: C.ceramic, topColor: C.white });
  add(0, h - 12, 0, w, h - 4, l, C.ceramic);              // раковина
  add(w * 0.2, h - 4.5, l * 0.3, w * 0.8, h - 4, l * 0.85, C.water);
  add(w * 0.46, h - 4, 2, w * 0.54, h, 8, C.steel);       // смеситель
}

function smallBasin(add, w, l, h) {
  add(w * 0.35, 0, 0, w * 0.65, h - 15, l * 0.5, C.ceramic); // ножка-пьедестал
  add(0, h - 15, 0, w, h - 4, l, C.ceramic);
  add(w * 0.2, h - 4.5, l * 0.3, w * 0.8, h - 4, l * 0.85, C.water);
  add(w * 0.45, h - 4, 2, w * 0.55, h, 7, C.steel);
}

function toilet(add, w, l, h) {
  const tank = Math.min(18, l * 0.28);
  add(0, h * 0.5, 0, w, h, tank, C.ceramic);              // бачок у стены
  add(w * 0.25, 0, tank * 0.6, w * 0.75, h * 0.45, l * 0.8, C.ceramic); // основание
  add(0, h * 0.4, tank, w, h * 0.5, l, C.ceramic);        // чаша
  add(1, h * 0.5, tank + 1, w - 1, h * 0.53, l - 1, C.white); // сиденье
  add(w * 0.4, h - 1, tank * 0.3, w * 0.6, h, tank * 0.7, C.steel); // кнопка смыва
}

function bench(add, w, l, h) {
  const leg = Math.min(5, w * 0.08, l * 0.1);
  for (const [u, v] of [[2, 2], [w - 2 - leg, 2], [2, l - 2 - leg], [w - 2 - leg, l - 2 - leg]]) {
    add(u, 0, v, u + leg, h - 10, v + leg, C.woodDark);
  }
  add(0, h - 10, 0, w, h - 7, l, C.wood);
  add(1, h - 7, 1, w - 1, h, l - 1, C.fabric);            // мягкое сиденье
}

function coatRack(add, w, l, h) {
  add(w * 0.15, 0, l * 0.15, w * 0.85, 4, l * 0.85, C.woodDark); // основание
  add(w * 0.45, 4, l * 0.45, w * 0.55, h, l * 0.55, C.wood);     // стойка
  add(0, h - 20, l * 0.46, w, h - 16, l * 0.54, C.wood);         // крючки крест-накрест
  add(w * 0.46, h - 30, 0, w * 0.54, h - 26, l, C.wood);
}

const MODELS = {
  wardrobe: (add, w, l, h) => cabinet(add, w, l, h, { doors: 2 }),
  dresser: (add, w, l, h) => cabinet(add, w, l, h, { drawers: 3 }),
  nightstand: (add, w, l, h) => cabinet(add, w, l, h, { drawers: 1 }),
  'tv-stand': (add, w, l, h) => cabinet(add, w, l, h, { doors: 2, body: C.woodDark }),
  'bed-double': bed,
  'bed-single': bed,
  sofa,
  armchair,
  'coffee-table': coffeeTable,
  'dining-table': table,
  'small-table': table,
  desk,
  chair,
  stool,
  shelf,
  'shoe-rack': shelf,
  'toy-box': toyBox,
  plant,
  'kitchen-cabinet': kitchenCabinet,
  'sink-unit': sinkUnit,
  stove,
  fridge,
  washer,
  bathtub,
  shower,
  washbasin,
  'small-basin': smallBasin,
  toilet,
  'bath-cabinet': (add, w, l, h) => cabinet(add, w, l, h, { doors: 1, body: C.white, facade: C.ceramic, topColor: C.white }),
  bench,
  'coat-rack': coatRack,
};

// Коробки предмета в мировых координатах. Поворот по часовой стрелке на плане:
// лицевая сторона (v = l) при 0° смотрит в +Z, 90° — в −X, 180° — в −Z, 270° — в +X.
function place(item, b) {
  const { x, y, w, l } = item;
  switch (item.rot) {
    case 90: return { x0: x + (l - b.v1), x1: x + (l - b.v0), z0: y + b.u0, z1: y + b.u1 };
    case 180: return { x0: x + (w - b.u1), x1: x + (w - b.u0), z0: y + (l - b.v1), z1: y + (l - b.v0) };
    case 270: return { x0: x + b.v0, x1: x + b.v1, z0: y + (w - b.u1), z1: y + (w - b.u0) };
    default: return { x0: x + b.u0, x1: x + b.u1, z0: y + b.v0, z1: y + b.v1 };
  }
}

const SELECT = [0.25, 0.55, 0.95];

export function furnitureBoxes(item, { bad = false, selected = false } = {}) {
  const local = [];
  const { w, l, h } = item;
  const add = makeBuilder(local, w, l, h);
  const model = MODELS[item.catalogId];
  if (model) model(add, w, l, h);
  else add(0, 0, 0, w, h, l, C.wood);

  return local.map((b) => {
    let color = b.color;
    if (bad) color = color.map((c, i) => c * 0.35 + C.red[i] * 0.65);
    else if (selected) color = color.map((c, i) => c * 0.7 + SELECT[i] * 0.3);
    return { ...place(item, b), y0: b.y0, y1: b.y1, color };
  });
}

export const WALL_T = 12; // толщина стены, см

// Стена с проёмом. a — координата вдоль стены, d — поперёк (толщина), y — вверх.
// toWorld переводит локальную коробку в мировую. inner — d внутренней грани,
// inward — в какую сторону по d находится комната (+1 или −1).
function wallWithHole({ a0, a1, d0, d1, H, hole, toWorld, inner, inward, wall }) {
  const frame = [0.97, 0.97, 0.95];
  const boxes = [];
  const add = (b, color) => {
    if (b.a1 - b.a0 > 0.01 && b.y1 - b.y0 > 0.01 && b.d1 - b.d0 > 0.01) boxes.push({ ...toWorld(b), color });
  };
  if (!hole) {
    add({ a0, a1, y0: 0, y1: H, d0, d1 }, wall);
    return boxes;
  }
  const { o, w, s, h } = hole;
  add({ a0, a1: o, y0: 0, y1: H, d0, d1 }, wall);
  add({ a0: o + w, a1, y0: 0, y1: H, d0, d1 }, wall);
  add({ a0: o, a1: o + w, y0: 0, y1: s, d0, d1 }, wall);
  add({ a0: o, a1: o + w, y0: s + h, y1: H, d0, d1 }, wall);
  // рама посередине толщины стены: контур, вертикальный импост и перекладина
  const mid = (d0 + d1) / 2;
  const fd0 = mid - 3;
  const fd1 = mid + 3;
  const f = 5;
  add({ a0: o, a1: o + f, y0: s, y1: s + h, d0: fd0, d1: fd1 }, frame);
  add({ a0: o + w - f, a1: o + w, y0: s, y1: s + h, d0: fd0, d1: fd1 }, frame);
  add({ a0: o, a1: o + w, y0: s, y1: s + f, d0: fd0, d1: fd1 }, frame);
  add({ a0: o, a1: o + w, y0: s + h - f, y1: s + h, d0: fd0, d1: fd1 }, frame);
  add({ a0: o + w / 2 - 2, a1: o + w / 2 + 2, y0: s, y1: s + h, d0: fd0, d1: fd1 }, frame);
  add({ a0: o, a1: o + w, y0: s + h * 0.62 - 2, y1: s + h * 0.62 + 2, d0: fd0, d1: fd1 }, frame);
  // подоконник выступает в комнату на 4 см
  const sd0 = inward > 0 ? mid : inner - 4;
  const sd1 = inward > 0 ? inner + 4 : mid;
  add({ a0: o - 5, a1: o + w + 5, y0: s - 3, y1: s, d0: sd0, d1: sd1 }, frame);
  return boxes;
}

export const DEFAULT_STYLE = { floor: [0.76, 0.6, 0.44], wall: [0.92, 0.89, 0.83], tile: 50 };

// Пол, стены с окном (каждая отдельно, чтобы в обзоре прятать ближние) и потолок.
// style — цвета пола и стен по типу комнаты (кухня, ванная…).
export function roomBoxes(room, win = null, style = DEFAULT_STYLE) {
  const wall = style.wall || DEFAULT_STYLE.wall;
  const W = room.width;
  const L = room.length;
  const H = room.height;
  const t = WALL_T;
  const hole = (side) => (win && win.side === side ? { o: win.offset, w: win.width, s: win.sill, h: win.height } : null);
  const xz = (b) => ({ x0: b.a0, x1: b.a1, y0: b.y0, y1: b.y1, z0: b.d0, z1: b.d1 }); // верхняя/нижняя
  const zx = (b) => ({ x0: b.d0, x1: b.d1, y0: b.y0, y1: b.y1, z0: b.a0, z1: b.a1 }); // левая/правая
  return {
    floor: [{ x0: -t, y0: -6, z0: -t, x1: W + t, y1: 0, z1: L + t, color: style.floor || DEFAULT_STYLE.floor }],
    walls: {
      top: wallWithHole({ a0: 0, a1: W, d0: -t, d1: 0, H, hole: hole('top'), toWorld: xz, inner: 0, inward: 1 , wall }),
      bottom: wallWithHole({ a0: 0, a1: W, d0: L, d1: L + t, H, hole: hole('bottom'), toWorld: xz, inner: L, inward: -1 , wall }),
      left: wallWithHole({ a0: -t, a1: L + t, d0: -t, d1: 0, H, hole: hole('left'), toWorld: zx, inner: 0, inward: 1 , wall }),
      right: wallWithHole({ a0: -t, a1: L + t, d0: W, d1: W + t, H, hole: hole('right'), toWorld: zx, inner: W, inward: -1 , wall }),
    },
    ceiling: [{ x0: -t, y0: H, z0: -t, x1: W + t, y1: H + 4, z1: L + t, color: [0.97, 0.97, 0.96] }],
  };
}

// Люстра в центре потолка. emit: 1 — светящаяся лампа.
export function lampBoxes(room) {
  const cx = room.width / 2;
  const cz = room.length / 2;
  const H = room.height;
  const box = (hw, y0, y1, color, emit = 0) => ({ x0: cx - hw, x1: cx + hw, z0: cz - hw, z1: cz + hw, y0, y1, color, emit });
  return [
    box(1, H - 35, H, C.metal),
    box(23, H - 52, H - 35, [0.95, 0.9, 0.78]),
    box(9, H - 58, H - 52, [1.0, 0.92, 0.72], 1),
  ];
}

// Детерминированный генератор случайных чисел — ландшафт одинаковый при каждой сборке.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const GROUND_Y = -6;
export const YARD = 900; // забор на таком расстоянии от стен, см

// Полноценный современный мегаполис вокруг ЖК (учитывает высоту этажа):
// проспекты с разметкой, переходами и потоком машин, открытые парковки, большой городской парк с озером и фонтаном,
// кварталы небоскрёбов и жилых домов, телебашня со смотровой капсулой и вышки связи.
export function landscapeBoxes(room, floor = 1) {
  const rnd = random(20261202);
  const W = room.width;
  const L = room.length;
  const cx = W / 2;
  const cz = L / 2;
  const elev = Math.max(0, floor - 1) * 310;
  const gy = GROUND_Y - elev;
  const out = [];
  const box = (x0, y0, z0, x1, y1, z1, color, emit = 0) => out.push({ x0, y0, z0, x1, y1, z1, color, emit });
  const shade = (c, k) => c.map((v) => Math.min(1, v * k));
  const R = 18500;

  // Базовая городская поверхность (зелёная основа кварталов)
  box(cx - R, gy - 90, cz - R, cx + R, gy, cz + R, [0.34, 0.5, 0.28]);

  // Границы свободной зоны вокруг нашего ЖК (гарантирует отсутствие пересечений с домом и стилобатом)
  const nz1 = -880;
  const nz0 = -1680;       // Северный бульвар (ширина 800)
  const sz0 = L + 960;
  const sz1 = L + 1800;    // Южный проспект (ширина 840)
  const wx1 = -920;
  const wx0 = -1720;       // Западный проспект (ширина 800)
  const ex0 = W + 920;
  const ex1 = W + 1720;    // Восточный проспект (ширина 800)

  const asphalt = [0.22, 0.24, 0.27];
  const sidewalk = [0.74, 0.75, 0.73];
  const whiteLine = [0.92, 0.93, 0.94];
  const poleCol = [0.28, 0.3, 0.34];
  const warmLamp = [1.0, 0.9, 0.68];
  const redBeacon = [1.0, 0.18, 0.18];

  // ---------- помощники: 3D-машина, дерево, фонарь, вышка, небоскрёб ----------
  const addStreetCar = (x, z, alongX, dirSign, bodyCol, isBus = false) => {
    const len = isBus ? 420 : 210;
    const wid = isBus ? 115 : 96;
    const hBody = isBus ? 145 : 46;
    const hTop = isBus ? 155 : 88;
    const hw = (alongX ? len : wid) / 2;
    const hd = (alongX ? wid : len) / 2;
    box(x - hw, gy + 12, z - hd, x + hw, gy + 12 + hBody, z + hd, bodyCol);
    box(x - hw * 0.65, gy + 12 + hBody, z - hd * 0.82, x + hw * 0.65, gy + 12 + hTop, z + hd * 0.82, isBus ? [0.9, 0.92, 0.95] : bodyCol);
    // Стёкла и колёса
    box(x - hw * 0.68, gy + 14 + hBody * 0.7, z - hd * 0.86, x + hw * 0.68, gy + 8 + hTop, z + hd * 0.86, [0.22, 0.32, 0.42]);
    box(x - hw * 0.8, gy + 2, z - hd - 3, x + hw * 0.8, gy + 26, z + hd + 3, C.black);
    // Фары и стоп-сигналы (светятся ночью: emit = 4)
    if (alongX) {
      const fx = dirSign > 0 ? x + hw : x - hw;
      const bx = dirSign > 0 ? x - hw : x + hw;
      box(fx - 3, gy + 26, z - hd + 12, fx + 3, gy + 40, z + hd - 12, [1.0, 0.97, 0.85], 4);
      box(bx - 3, gy + 28, z - hd + 12, bx + 3, gy + 40, z + hd - 12, redBeacon, 4);
    } else {
      const fz = dirSign > 0 ? z + hd : z - hd;
      const bz = dirSign > 0 ? z - hd : z + hd;
      box(x - hw + 12, gy + 26, fz - 3, x + hw - 12, gy + 40, fz + 3, [1.0, 0.97, 0.85], 4);
      box(x - hw + 12, gy + 28, bz - 3, x + hw - 12, gy + 40, bz + 3, redBeacon, 4);
    }
  };

  const addTree = (x, z, k = 1, pine = false) => {
    if (pine) {
      const green = shade([0.18, 0.44, 0.24], 0.9 + rnd() * 0.25);
      box(x - 12 * k, gy, z - 12 * k, x + 12 * k, gy + 90 * k, z + 12 * k, [0.4, 0.27, 0.16]);
      [220, 165, 110, 60].forEach((wd, j) => {
        const hw = (wd * k) / 2;
        const y0 = gy + (70 + j * 80) * k;
        box(x - hw, y0, z - hw, x + hw, y0 + 100 * k, z + hw, shade(green, 1 + j * 0.06));
      });
    } else {
      const green = shade([0.28, 0.56, 0.24], 0.88 + rnd() * 0.28);
      box(x - 13 * k, gy, z - 13 * k, x + 13 * k, gy + 165 * k, z + 13 * k, [0.44, 0.3, 0.18]);
      const c1 = 125 * k;
      box(x - c1, gy + 140 * k, z - c1, x + c1, gy + 330 * k, z + c1, green);
      const c2 = 85 * k;
      box(x - c2 + 15, gy + 300 * k, z - c2 - 10, x + c2 + 15, gy + 420 * k, z + c2 - 10, shade(green, 1.12));
    }
  };

  const addStreetLamp = (x, z) => {
    box(x - 5, gy, z - 5, x + 5, gy + 290, z + 5, poleCol);
    box(x - 22, gy + 285, z - 12, x + 22, gy + 298, z + 12, poleCol);
    box(x - 18, gy + 278, z - 9, x + 18, gy + 285, z + 9, warmLamp, 4);
  };

  // ---------- 1. СЕТЬ ГОРОДСКИХ ДОРОГ, ПЕРЕКРЁСТКИ И ПОТОК МАШИН ----------
  const roadLen = 14500;
  const hRoads = [
    [nz0, nz1],
    [sz0, sz1],
    [-5800, -5150],
    [L + 5200, L + 5850],
  ];
  const vRoads = [
    [wx0, wx1],
    [ex0, ex1],
    [-5900, -5250],
    [W + 5250, W + 5900],
  ];

  // Горизонтальные проспекты (тротуары, полотно, пунктирная разметка, фонари)
  for (const [rz0, rz1] of hRoads) {
    const midZ = (rz0 + rz1) / 2;
    box(cx - roadLen, gy, rz0 - 95, cx + roadLen, gy + 10, rz1 + 95, sidewalk);
    box(cx - roadLen, gy + 2, rz0, cx + roadLen, gy + 12, rz1, asphalt);
    box(cx - roadLen, gy + 12, midZ - 14, cx + roadLen, gy + 16, midZ + 14, [0.3, 0.52, 0.28]); // зелёный разделитель
    for (let x = cx - 11000; x <= cx + 11000; x += 480) {
      box(x, gy + 12.5, rz0 + (midZ - rz0) * 0.5 - 4, x + 210, gy + 13.5, rz0 + (midZ - rz0) * 0.5 + 4, whiteLine);
      box(x, gy + 12.5, midZ + (rz1 - midZ) * 0.5 - 4, x + 210, gy + 13.5, midZ + (rz1 - midZ) * 0.5 + 4, whiteLine);
    }
    for (let x = cx - 9000; x <= cx + 9000; x += 1350) {
      addStreetLamp(x, rz0 - 55);
      addStreetLamp(x + 650, rz1 + 55);
    }
  }

  // Вертикальные проспекты
  for (const [rx0, rx1] of vRoads) {
    const midX = (rx0 + rx1) / 2;
    box(rx0 - 95, gy, cz - roadLen, rx1 + 95, gy + 9, cz + roadLen, sidewalk);
    box(rx0, gy + 2, cz - roadLen, rx1, gy + 12.2, cz + roadLen, asphalt);
    for (let z = cz - 11000; z <= cz + 11000; z += 480) {
      box(midX - 5, gy + 12.6, z, midX + 5, gy + 13.6, z + 210, whiteLine);
    }
    for (let z = cz - 9000; z <= cz + 9000; z += 1450) {
      addStreetLamp(rx0 - 55, z);
    }
  }

  // Пешеходные переходы «зебра» на 4 главных перекрёстках вокруг ЖК
  for (const [ix0, ix1] of [[wx0, wx1], [ex0, ex1]]) {
    for (const [iz0, iz1] of [[nz0, nz1], [sz0, sz1]]) {
      box(ix0, gy + 2, iz0, ix1, gy + 12.8, iz1, asphalt); // чистый квадрат перекрёстка
      for (let s = ix0 + 60; s < ix1 - 60; s += 90) {
        box(s, gy + 13, iz0 - 110, s + 42, gy + 14, iz0 - 20, whiteLine);
        box(s, gy + 13, iz1 + 20, s + 42, gy + 14, iz1 + 110, whiteLine);
      }
    }
  }

  // Автомобили и автобусы на проспектах
  const trafficPalette = [
    [0.86, 0.88, 0.9], [0.16, 0.28, 0.52], [0.76, 0.18, 0.2],
    [0.95, 0.76, 0.16], [0.18, 0.2, 0.24], [0.22, 0.56, 0.48],
  ];
  for (let i = 0; i < 16; i++) {
    const x1 = cx - 8200 + i * 1080 + (rnd() - 0.5) * 260;
    const col1 = trafficPalette[i % trafficPalette.length];
    addStreetCar(x1, nz0 + 190, true, 1, col1, i % 6 === 0);
    addStreetCar(x1 + 420, nz1 - 190, true, -1, trafficPalette[(i + 2) % trafficPalette.length], false);
    addStreetCar(x1 + 210, sz0 + 200, true, 1, trafficPalette[(i + 3) % trafficPalette.length], i % 7 === 2);
    addStreetCar(x1 - 180, sz1 - 200, true, -1, trafficPalette[(i + 4) % trafficPalette.length], false);
  }
  for (let i = 0; i < 12; i++) {
    const z1 = cz - 7200 + i * 1220 + (rnd() - 0.5) * 240;
    if (Math.abs(z1 - (nz0 + nz1) / 2) > 550 && Math.abs(z1 - (sz0 + sz1) / 2) > 550) {
      addStreetCar(wx0 + 200, z1, false, 1, trafficPalette[(i + 1) % trafficPalette.length], false);
      addStreetCar(ex1 - 200, z1 + 300, false, -1, trafficPalette[(i + 5) % trafficPalette.length], i % 5 === 0);
    }
  }

  // ---------- 2. БОЛЬШОЙ ГОРОДСКОЙ ПАРК С ОЗЕРОМ, МОСТИКОМ И ФОНТАНОМ ----------
  // Расположен прямо напротив северного фасада ЖК (между Северным бульваром и дальним проспектом)
  const pkX0 = wx1 + 180;
  const pkX1 = ex0 - 180 + 2200;
  const pkZ0 = -5020;
  const pkZ1 = nz0 - 160;
  const pkMidX = (pkX0 + pkX1) / 2;
  const pkMidZ = (pkZ0 + pkZ1) / 2;

  // Изумрудный газон парка и живая изгородь по периметру
  box(pkX0, gy + 1, pkZ0, pkX1, gy + 8, pkZ1, [0.28, 0.58, 0.28]);
  // Главные прогулочные аллеи (крест-накрест) и центральная площадь
  box(pkMidX - 140, gy + 8, pkZ0 + 60, pkMidX + 140, gy + 13, pkZ1 - 40, [0.84, 0.81, 0.75]);
  box(pkX0 + 80, gy + 8, pkMidZ - 120, pkX1 - 80, gy + 13, pkMidZ + 120, [0.84, 0.81, 0.75]);
  box(pkMidX - 420, gy + 8, pkMidZ - 380, pkMidX + 420, gy + 14, pkMidZ + 380, [0.87, 0.84, 0.78]);

  // Центральный многоярусный фонтан в парке
  box(pkMidX - 180, gy + 14, pkMidZ - 180, pkMidX + 180, gy + 48, pkMidZ + 180, [0.9, 0.9, 0.88]);
  box(pkMidX - 155, gy + 42, pkMidZ - 155, pkMidX + 155, gy + 54, pkMidZ + 155, [0.32, 0.72, 0.88]);
  box(pkMidX - 65, gy + 54, pkMidZ - 65, pkMidX + 65, gy + 115, pkMidZ + 65, [0.92, 0.92, 0.9]);
  box(pkMidX - 24, gy + 115, pkMidZ - 24, pkMidX + 24, gy + 185, pkMidZ + 24, [0.68, 0.9, 0.98], 4);

  // Живописное парковое озеро с набережной и пешеходным мостиком (восточная часть парка)
  const lkX0 = pkMidX + 620;
  const lkX1 = pkX1 - 260;
  const lkZ0 = pkZ0 + 380;
  const lkZ1 = pkZ1 - 420;
  if (lkX1 - lkX0 > 500) {
    box(lkX0 - 35, gy + 8, lkZ0 - 35, lkX1 + 35, gy + 20, lkZ1 + 35, [0.82, 0.8, 0.76]);
    box(lkX0, gy + 10, lkZ0, lkX1, gy + 22, lkZ1, [0.24, 0.62, 0.78]);
    // Арочный деревянный мостик через озеро
    const brZ0 = (lkZ0 + lkZ1) / 2 - 85;
    const brZ1 = (lkZ0 + lkZ1) / 2 + 85;
    box(lkX0 - 40, gy + 22, brZ0, lkX1 + 40, gy + 46, brZ1, [0.62, 0.44, 0.28]);
    box(lkX0 - 40, gy + 46, brZ0, lkX1 + 40, gy + 82, brZ0 + 10, [0.88, 0.88, 0.86]);
    box(lkX0 - 40, gy + 46, brZ1 - 10, lkX1 + 40, gy + 82, brZ1, [0.88, 0.88, 0.86]);
  }

  // Клумбы с цветами, скамейки, беседка-пергола и деревья в парке
  for (const [fx, fz, col] of [
    [pkMidX - 340, pkMidZ - 300, [0.95, 0.42, 0.52]],
    [pkMidX + 260, pkMidZ - 300, [0.98, 0.8, 0.32]],
    [pkMidX - 340, pkMidZ + 230, [0.8, 0.5, 0.94]],
    [pkMidX + 260, pkMidZ + 230, [0.96, 0.48, 0.38]],
  ]) {
    box(fx, gy + 14, fz, fx + 95, gy + 32, fz + 80, [0.26, 0.56, 0.28]);
    box(fx + 12, gy + 32, fz + 12, fx + 83, gy + 46, fz + 68, col);
    // Скамейки у площади
    box(fx, gy + 14, fz - 36, fx + 85, gy + 36, fz - 14, C.wood);
  }
  for (let i = 0; i < 42; i++) {
    const tx = pkX0 + 140 + rnd() * (pkX1 - pkX0 - 280);
    const tz = pkZ0 + 140 + rnd() * (pkZ1 - pkZ0 - 280);
    const onPath = Math.abs(tx - pkMidX) < 460 || Math.abs(tz - pkMidZ) < 220;
    const inLake = tx > lkX0 - 90 && tx < lkX1 + 90 && tz > lkZ0 - 90 && tz < lkZ1 + 90;
    if (!onPath && !inLake) addTree(tx, tz, 0.85 + rnd() * 0.55, i % 3 === 0);
  }

  // ---------- 3. ОТКРЫТЫЕ ГОРОДСКИЕ ПАРКОВКИ С МАШИНАМИ ----------
  const buildParkingLot = (lx0, lz0, lw, ll) => {
    box(lx0 - 30, gy + 2, lz0 - 30, lx0 + lw + 30, gy + 12, lz0 + ll + 30, sidewalk);
    box(lx0, gy + 4, lz0, lx0 + lw, gy + 14, lz0 + ll, [0.25, 0.27, 0.3]);
    // Будка охраны и шлагбаум на въезде
    box(lx0 + 40, gy + 14, lz0 + 25, lx0 + 160, gy + 175, lz0 + 135, [0.85, 0.86, 0.88]);
    box(lx0 + 160, gy + 72, lz0 + 65, lx0 + 360, gy + 82, lz0 + 78, [0.92, 0.22, 0.22]);
    // Разметка парковочных мест и припаркованные 3D-машины в 2 ряда
    const cols = Math.floor((lw - 240) / 180);
    for (let c = 0; c < cols; c++) {
      const bx = lx0 + 180 + c * 180;
      for (const rowZ of [lz0 + 180, lz0 + ll - 390]) {
        box(bx, gy + 14.5, rowZ, bx + 8, gy + 16, rowZ + 220, whiteLine);
        if ((c * 3 + Math.round(rowZ)) % 4 !== 0) {
          addStreetCar(bx + 90, rowZ + 110, false, 1, trafficPalette[(c + (rowZ > lz0 + 400 ? 2 : 0)) % trafficPalette.length], false);
        }
      }
    }
    addStreetLamp(lx0 + lw * 0.3, lz0 + ll / 2);
    addStreetLamp(lx0 + lw * 0.75, lz0 + ll / 2);
  };
  // Юго-западная и юго-восточная открытые парковки
  buildParkingLot(-5050, sz1 + 180, 3100, 1450);
  buildParkingLot(ex1 + 180, sz1 + 180, 3100, 1450);

  // ---------- 4. СОВРЕМЕННЫЕ НЕБОСКРЁБЫ, БИЗНЕС-ЦЕНТРЫ И ЖИЛЫЕ КВАРТАЛЫ ----------
  const addModernBuilding = (bx, bz, bw, bd, bh, styleIdx) => {
    const facades = [
      { body: [0.22, 0.28, 0.36], glass: [0.42, 0.64, 0.84], trim: [0.88, 0.89, 0.9] },
      { body: [0.85, 0.82, 0.77], glass: [0.38, 0.56, 0.72], trim: [0.76, 0.62, 0.42] },
      { body: [0.32, 0.35, 0.4], glass: [0.52, 0.72, 0.86], trim: [0.92, 0.92, 0.94] },
      { body: [0.74, 0.66, 0.58], glass: [0.36, 0.52, 0.68], trim: [0.24, 0.26, 0.3] },
    ];
    const st = facades[styleIdx % facades.length];
    const x0 = bx - bw / 2;
    const x1 = bx + bw / 2;
    const z0 = bz - bd / 2;
    const z1 = bz + bd / 2;

    // Стилобат и основной объём
    box(x0 - 40, gy, z0 - 40, x1 + 40, gy + 160, z1 + 40, st.trim);
    box(x0, gy + 160, z0, x1, gy + bh, z1, st.body);

    // Стеклянные витражи на всех 4 фасадах
    box(x0 + 45, gy + 200, z0 - 8, x1 - 45, gy + bh - 110, z1 + 8, st.glass);
    box(x0 - 8, gy + 200, z0 + 45, x1 + 8, gy + bh - 110, z1 - 45, st.glass);

    // Горизонтальные межэтажные пояса и светящиеся вечерние окна (emit = 4)
    const stepY = 460;
    for (let y = 360; y < bh - 220; y += stepY) {
      box(x0 - 12, gy + y, z0 - 12, x1 + 12, gy + y + 26, z1 + 12, st.trim);
      if (((Math.round(y / stepY) + styleIdx) % 3) === 0) {
        box(x0 + bw * 0.2, gy + y + 50, z0 - 11, x0 + bw * 0.65, gy + y + 210, z1 + 11, [1.0, 0.92, 0.72], 4);
      }
    }

    // Ступенчатая корона небоскрёба с контурной подсветкой и шпилем (для высоких башен)
    if (bh > 3800) {
      const topH = 480;
      box(x0 + bw * 0.14, gy + bh, z0 + bd * 0.14, x1 - bw * 0.14, gy + bh + topH, z1 - bd * 0.14, st.glass);
      box(x0 + bw * 0.12, gy + bh + topH, z0 + bd * 0.12, x1 - bw * 0.12, gy + bh + topH + 38, z1 - bd * 0.12, warmLamp, 4);
      if (styleIdx % 2 === 0) {
        box(bx - 16, gy + bh + topH + 38, bz - 16, bx + 16, gy + bh + topH + 520, bz + 16, st.trim);
        box(bx - 24, gy + bh + topH + 520, bz - 24, bx + 24, gy + bh + topH + 565, bz + 24, redBeacon, 4);
      }
    }
  };

  // Кварталы застройки (строго вне дорог, парка, парковок и нашего дома!)
  const buildingPlots = [
    // Южный деловой квартал (напротив главного входа через Южный проспект)
    [cx - 950, sz1 + 1100, 1250, 980, 4400, 0],
    [cx + 950, sz1 + 1150, 1320, 1020, 5600, 2],
    [cx, sz1 + 2950, 1550, 1100, 6800, 1],
    [-3400, sz1 + 2950, 1300, 960, 3900, 3],
    [W + 3400, sz1 + 2950, 1350, 980, 4700, 0],
    // Западный квартал (вид из угловых квартир NW / SW)
    [-3400, cz - 450, 1280, 1100, 5100, 2],
    [-3400, cz + 1250, 1180, 960, 3400, 1],
    [-3550, -3300, 1350, 1050, 6200, 0],
    // Восточный квартал (вид из угловых квартир NE / SE и окон лестницы)
    [W + 3350, cz - 400, 1300, 1080, 5400, 1],
    [W + 3350, cz + 1300, 1220, 980, 3700, 3],
    // Северный дальний деловой сити за парком (панорама с этажей)
    [cx - 2400, -7300, 1500, 1200, 7400, 0],
    [cx, -7500, 1650, 1300, 8600, 2],
    [cx + 2500, -7300, 1480, 1180, 6900, 1],
    [-7300, -3200, 1500, 1200, 5800, 3],
    [-7400, 1600, 1450, 1150, 4900, 0],
    [W + 7300, -2800, 1550, 1220, 6400, 2],
    [W + 7300, 2100, 1420, 1120, 4600, 1],
    [cx - 3800, L + 7400, 1550, 1200, 5900, 2],
    [cx + 3800, L + 7400, 1500, 1180, 6300, 0],
  ];
  buildingPlots.forEach(([bx, bz, bw, bd, bh, st]) => addModernBuilding(bx, bz, bw, bd, bh, st));

  // Башни-близнецы с парящим стеклянным небесным мостом (Skybridge) на северо-западе
  addModernBuilding(-7200, -7100, 1200, 1100, 7800, 0);
  addModernBuilding(-5300, -7100, 1200, 1100, 7800, 0);
  box(-6600, gy + 5100, -7400, -5900, gy + 5480, -6800, [0.52, 0.74, 0.9]);
  box(-6600, gy + 5480, -7410, -5900, gy + 5510, -6790, warmLamp, 4);

  // ---------- 5. ТЕЛЕБАШНЯ СО СМОТРОВОЙ КАПСУЛОЙ И ВЫШКИ СВЯЗИ ----------
  // Главная городская телебашня (высота ~98 м в масштабе горизонта) на северо-востоке за парком
  const tvX = W + 4400;
  const tvZ = -4100;
  const steelTower = [0.76, 0.79, 0.84];
  // Опорное основание и сужающийся ствол башни
  box(tvX - 420, gy, tvZ - 420, tvX + 420, gy + 380, tvZ + 420, [0.3, 0.33, 0.38]);
  box(tvX - 240, gy + 380, tvZ - 240, tvX + 240, gy + 2400, tvZ + 240, steelTower);
  box(tvX - 155, gy + 2400, tvZ - 155, tvX + 155, gy + 5400, tvZ + 155, steelTower);
  // Двухуровневая панорамная смотровая капсула / вращающийся ресторан
  box(tvX - 460, gy + 5400, tvZ - 460, tvX + 460, gy + 5620, tvZ + 460, [0.24, 0.27, 0.32]);
  box(tvX - 520, gy + 5620, tvZ - 520, tvX + 520, gy + 6020, tvZ + 520, [0.45, 0.75, 0.92], 4);
  box(tvX - 440, gy + 6020, tvZ - 440, tvX + 440, gy + 6220, tvZ + 440, [0.88, 0.89, 0.92]);
  // Красно-белый антенный шпиль и сигнальные авиационные огни
  for (let s = 0; s < 6; s++) {
    const sy0 = gy + 6220 + s * 560;
    const hw = Math.max(24, 95 - s * 13);
    box(tvX - hw, sy0, tvZ - hw, tvX + hw, sy0 + 560, tvZ + hw, s % 2 === 0 ? [0.9, 0.22, 0.22] : [0.95, 0.95, 0.96]);
  }
  box(tvX - 42, gy + 9580, tvZ - 42, tvX + 42, gy + 9720, tvZ + 42, redBeacon, 4);
  box(tvX - 480, gy + 6220, tvZ - 480, tvX - 410, gy + 6290, tvZ - 410, redBeacon, 4);
  box(tvX + 410, gy + 6220, tvZ + 410, tvX + 480, gy + 6290, tvZ + 480, redBeacon, 4);

  // 2 современные решётчатые вышки сотовой связи / радиорелейные мачты
  const addCellTower = (mx, mz, mh) => {
    const tiers = 5;
    const th = mh / tiers;
    for (let i = 0; i < tiers; i++) {
      const w = 160 * (1 - i * 0.15);
      const y0 = gy + i * th;
      box(mx - w, y0, mz - w, mx - w + 24, y0 + th, mz - w + 24, steelTower);
      box(mx + w - 24, y0, mz - w, mx + w, y0 + th, mz - w + 24, steelTower);
      box(mx - w, y0, mz + w - 24, mx - w + 24, y0 + th, mz + w, steelTower);
      box(mx + w - 24, y0, mz + w - 24, mx + w, y0 + th, mz + w, steelTower);
      box(mx - w - 8, y0 + th - 18, mz - w - 8, mx + w + 8, y0 + th, mz + w + 8, i % 2 === 0 ? [0.88, 0.24, 0.24] : [0.94, 0.94, 0.96]);
    }
    // Антенные панели и параболические релейные тарелки на вершине
    box(mx - 120, gy + mh * 0.82, mz - 120, mx + 120, gy + mh * 0.88, mz + 120, [0.95, 0.95, 0.97]);
    box(mx - 18, gy + mh, mz - 18, mx + 18, gy + mh + 360, mz + 18, steelTower);
    box(mx - 32, gy + mh + 360, mz - 32, mx + 32, gy + mh + 430, mz + 32, redBeacon, 4);
  };
  addCellTower(-4500, -1100, 4800);
  addCellTower(W + 4600, L + 3400, 5200);

  // Аллеи деревьев вдоль бульваров
  for (let x = -4800; x <= W + 4800; x += 620) {
    if (x < wx0 - 150 || x > ex1 + 150 || (x > wx1 + 150 && x < ex0 - 150)) {
      addTree(x, sz0 - 180, 0.82, false);
    }
  }

  // ---------- 6. ГОРНАЯ ГРЯДА НА ДАЛЬНЕМ ГОРИЗОНТЕ ----------
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + rnd() * 0.16;
    const r = 13500 + rnd() * 2600;
    const x = cx + Math.cos(ang) * r;
    const z = cz + Math.sin(ang) * r;
    const levels = 5;
    const baseW = 3200 + rnd() * 1600;
    const stepH = 520 + rnd() * 260;
    for (let j = 0; j < levels; j++) {
      const hw = (baseW / 2) * (1 - j / (levels + 0.6));
      const snow = j >= levels - 2;
      const color = snow ? [0.93, 0.95, 0.98] : shade([0.44, 0.49, 0.55], 1 + j * 0.05);
      box(x - hw, gy + j * stepH, z - hw * 0.7, x + hw, gy + (j + 1) * stepH, z + hw * 0.7, color);
    }
  }
  return out;
}

// ---------- многокомнатная квартира и 16-этажное здание ----------

// ---------- декоративные элементы: комнатные цветы, вазы и картины ----------

// Напольное кашпо с пышным растением и цветами (не мешает проходу).
function decorPlantBoxes(cx, cz, scale = 1, flowerCol = [0.95, 0.42, 0.52]) {
  const s = scale;
  const potR = 14 * s;
  const potH = 28 * s;
  const boxes = [
    // Современное кашпо (матовый графит / керамика с золотистым ободком)
    { x0: cx - potR * 0.82, y0: 0, z0: cz - potR * 0.82, x1: cx + potR * 0.82, y1: potH * 0.35, z1: cz + potR * 0.82, color: [0.24, 0.26, 0.29] },
    { x0: cx - potR, y0: potH * 0.3, z0: cz - potR, x1: cx + potR, y1: potH, z1: cz + potR, color: [0.94, 0.93, 0.9] },
    { x0: cx - potR - 0.5, y0: potH - 3, z0: cz - potR - 0.5, x1: cx + potR + 0.5, y1: potH, z1: cz + potR + 0.5, color: [0.82, 0.68, 0.38] },
    { x0: cx - potR + 2, y0: potH - 2, z0: cz - potR + 2, x1: cx + potR - 2, y1: potH + 1, z1: cz + potR - 2, color: C.woodDark },
    // Стебли
    { x0: cx - 2 * s, y0: potH, z0: cz - 2 * s, x1: cx + 2 * s, y1: potH + 46 * s, z1: cz + 2 * s, color: [0.2, 0.44, 0.2] },
    // Ярусы листьев
    { x0: cx - 22 * s, y0: potH + 16 * s, z0: cz - 18 * s, x1: cx + 22 * s, y1: potH + 34 * s, z1: cz + 18 * s, color: C.leaf },
    { x0: cx - 17 * s, y0: potH + 32 * s, z0: cz - 21 * s, x1: cx + 17 * s, y1: potH + 52 * s, z1: cz + 21 * s, color: [0.28, 0.58, 0.28] },
    { x0: cx - 11 * s, y0: potH + 48 * s, z0: cz - 11 * s, x1: cx + 11 * s, y1: potH + 64 * s, z1: cz + 11 * s, color: [0.34, 0.64, 0.32] },
  ];
  // Бутоны цветов
  if (flowerCol) {
    boxes.push(
      { x0: cx - 14 * s, y0: potH + 38 * s, z0: cz - 12 * s, x1: cx - 5 * s, y1: potH + 47 * s, z1: cz - 3 * s, color: flowerCol },
      { x0: cx + 5 * s, y0: potH + 44 * s, z0: cz + 4 * s, x1: cx + 14 * s, y1: potH + 53 * s, z1: cz + 13 * s, color: flowerCol },
      { x0: cx - 4 * s, y0: potH + 58 * s, z0: cz - 4 * s, x1: cx + 6 * s, y1: potH + 68 * s, z1: cz + 6 * s, color: flowerCol },
    );
  }
  return boxes;
}

// Настольная ваза с живыми цветами (ставится на журнальный/обеденный стол, комод или письменный стол).
function tableVaseBoxes(cx, topY, cz, flowerCol = [0.96, 0.52, 0.44]) {
  return [
    { x0: cx - 6, y0: topY, z0: cz - 6, x1: cx + 6, y1: topY + 16, z1: cz + 6, color: [0.82, 0.9, 0.95] },
    { x0: cx - 1.5, y0: topY + 14, z0: cz - 1.5, x1: cx + 1.5, y1: topY + 26, z1: cz + 1.5, color: C.leaf },
    { x0: cx - 9, y0: topY + 20, z0: cz - 9, x1: cx + 9, y1: topY + 28, z1: cz + 9, color: [0.28, 0.58, 0.28] },
    { x0: cx - 7, y0: topY + 25, z0: cz - 3, x1: cx - 1, y1: topY + 32, z1: cz + 4, color: flowerCol },
    { x0: cx + 1, y0: topY + 26, z0: cz - 6, x1: cx + 7, y1: topY + 33, z1: cz + 1, color: [0.98, 0.85, 0.42] },
    { x0: cx - 2, y0: topY + 28, z0: cz + 1, x1: cx + 5, y1: topY + 35, z1: cz + 7, color: flowerCol },
  ];
}

// Проверяет, свободен ли участок стены [a0, a1] от окон и дверей.
function isWallSpanFree(room, side, a0, a1) {
  const pad = 18;
  for (const w of room.windows || []) {
    if (w.side === side && a0 < w.offset + w.width + pad && a1 > w.offset - pad) return false;
  }
  for (const d of room.doors || []) {
    const dw = d.width || 90;
    if (d.side === side && a0 < d.offset + dw + pad && a1 > d.offset - pad) return false;
  }
  return true;
}

// Картина в раме с паспарту, абстрактным/пейзажным сюжетом и галерейной подсветкой сверху.
function wallPaintingBoxes(room, side, centerAlong, pw, ph, y0, theme = 0) {
  const a0 = centerAlong - pw / 2;
  const a1 = centerAlong + pw / 2;
  if (a0 < 20 || (side === 'top' || side === 'bottom' ? a1 > room.width - 20 : a1 > room.length - 20)) return [];
  if (!isWallSpanFree(room, side, a0, a1)) return [];

  const palettes = [
    { bg: [0.95, 0.93, 0.88], c1: [0.18, 0.36, 0.56], c2: [0.88, 0.62, 0.34], c3: [0.24, 0.5, 0.46] }, // морской закат
    { bg: [0.94, 0.92, 0.9], c1: [0.76, 0.38, 0.32], c2: [0.22, 0.26, 0.32], c3: [0.86, 0.74, 0.48] },  // геометрия Баухаус
    { bg: [0.92, 0.95, 0.91], c1: [0.24, 0.48, 0.32], c2: [0.52, 0.72, 0.48], c3: [0.9, 0.55, 0.62] },  // ботаника и цветы
  ];
  const pal = palettes[theme % palettes.length];
  const frameCol = [0.26, 0.2, 0.15];
  const gold = [0.84, 0.7, 0.38];

  // Перевод локальных координат картины (u вдоль стены, d от стены внутрь комнаты) в мировые
  const put = (u0, u1, py0, py1, d0, d1, color, emit = 0) => {
    if (side === 'top') return { x0: room.x + u0, x1: room.x + u1, y0: py0, y1: py1, z0: room.y + d0, z1: room.y + d1, color, emit };
    if (side === 'bottom') return { x0: room.x + u0, x1: room.x + u1, y0: py0, y1: py1, z0: room.y + room.length - d1, z1: room.y + room.length - d0, color, emit };
    if (side === 'left') return { x0: room.x + d0, x1: room.x + d1, y0: py0, y1: py1, z0: room.y + u0, z1: room.y + u1, color, emit };
    return { x0: room.x + room.width - d1, x1: room.x + room.width - d0, y0: py0, y1: py1, z0: room.y + u0, z1: room.y + u1, color, emit };
  };

  const y1 = y0 + ph;
  return [
    // Рама и паспарту
    put(a0, a1, y0, y1, 0.2, 3.2, frameCol),
    put(a0 + 4, a1 - 4, y0 + 4, y1 - 4, 3.0, 3.8, pal.bg),
    // Художественная композиция на холсте
    put(a0 + 10, a0 + pw * 0.58, y0 + 10, y0 + ph * 0.62, 3.8, 4.3, pal.c1),
    put(a0 + pw * 0.42, a1 - 10, y0 + ph * 0.38, y1 - 10, 4.0, 4.5, pal.c2),
    put(a0 + pw * 0.25, a0 + pw * 0.72, y0 + ph * 0.22, y0 + ph * 0.5, 4.3, 4.7, pal.c3),
    // Галерейная лампа подсветки над картиной
    put(centerAlong - pw * 0.28, centerAlong + pw * 0.28, y1 + 5, y1 + 8, 0.5, 8, gold),
    put(centerAlong - pw * 0.25, centerAlong + pw * 0.25, y1 + 4, y1 + 5, 4, 7.5, [1.0, 0.95, 0.82], 1),
  ];
}

// Стена с произвольным набором проёмов (окна и двери).
function wallWithOpenings({ a0, a1, d0, d1, H, holes = [], toWorld, inner, inward, wall, wallMat = 0 }) {
  const frame = [0.97, 0.97, 0.95];
  const doorFrame = C.woodDark;
  const doorLeaf = [0.56, 0.4, 0.25];
  const brass = [0.85, 0.72, 0.35];
  const curtain = [0.84, 0.8, 0.74];
  const boxes = [];
  const add = (b, color, mat = 0) => {
    if (b.a1 - b.a0 > 0.01 && b.y1 - b.y0 > 0.01 && b.d1 - b.d0 > 0.01) boxes.push({ ...toWorld(b), color, mat });
  };

  const sorted = [...holes]
    .filter((h) => h.w > 1 && h.o < a1 && h.o + h.w > a0)
    .sort((x, y) => x.o - y.o);

  let cursor = a0;
  for (const hole of sorted) {
    const o = Math.max(a0, hole.o);
    const end = Math.min(a1, hole.o + hole.w);
    if (end <= o) continue;
    if (o > cursor) add({ a0: cursor, a1: o, y0: 0, y1: H, d0, d1 }, wall, wallMat);
    const s = Math.max(0, hole.s || 0);
    const h = Math.min(H - s, hole.h || 210);
    if (s > 0) add({ a0: o, a1: end, y0: 0, y1: s, d0, d1 }, wall, wallMat);
    if (s + h < H) add({ a0: o, a1: end, y0: s + h, y1: H, d0, d1 }, wall, wallMat);

    if (hole.type === 'window') {
      const mid = (d0 + d1) / 2;
      const fd0 = mid - 3;
      const fd1 = mid + 3;
      const f = 5;
      const w = end - o;
      add({ a0: o, a1: o + f, y0: s, y1: s + h, d0: fd0, d1: fd1 }, frame);
      add({ a0: end - f, a1: end, y0: s, y1: s + h, d0: fd0, d1: fd1 }, frame);
      add({ a0: o, a1: end, y0: s, y1: s + f, d0: fd0, d1: fd1 }, frame);
      add({ a0: o, a1: end, y0: s + h - f, y1: s + h, d0: fd0, d1: fd1 }, frame);
      add({ a0: o + w / 2 - 2, a1: o + w / 2 + 2, y0: s, y1: s + h, d0: fd0, d1: fd1 }, frame);
      add({ a0: o, a1: end, y0: s + h * 0.62 - 2, y1: s + h * 0.62 + 2, d0: fd0, d1: fd1 }, frame);
      const sd0 = inward > 0 ? mid : inner - 4;
      const sd1 = inward > 0 ? inner + 4 : mid;
      add({ a0: o - 5, a1: end + 5, y0: s - 3, y1: s, d0: sd0, d1: sd1 }, frame);
      // Шторы по бокам окна внутри комнаты
      const cd0 = inward > 0 ? inner + 1 : inner - 9;
      const cd1 = inward > 0 ? inner + 9 : inner - 1;
      const cw = Math.min(26, (end - o) * 0.22);
      add({ a0: o - 8, a1: o + cw, y0: 4, y1: Math.min(H - 6, s + h + 16), d0: cd0, d1: cd1 }, curtain);
      add({ a0: end - cw, a1: end + 8, y0: 4, y1: Math.min(H - 6, s + h + 16), d0: cd0, d1: cd1 }, curtain);
    } else if (hole.type === 'door') {
      const f = 4;
      add({ a0: o, a1: o + f, y0: 0, y1: s + h, d0, d1 }, doorFrame);
      add({ a0: end - f, a1: end, y0: 0, y1: s + h, d0, d1 }, doorFrame);
      add({ a0: o, a1: end, y0: s + h - f, y1: s + h, d0, d1 }, doorFrame);
      // Дверное полотно: закрыто (в проёме) или открыто (повёрнуто на 90° внутрь)
      if (hole.drawLeaf) {
        const mid = (d0 + d1) / 2;
        const leafH = s + h - f;
        const leafW = end - o - 2 * f;
        if (hole.open === false) {
          add({ a0: o + f, a1: end - f, y0: 0, y1: leafH, d0: mid - 2, d1: mid + 2 }, doorLeaf);
          add({ a0: end - f - 10, a1: end - f - 4, y0: 96, y1: 102, d0: mid - 4, d1: mid + 4 }, brass);
        } else {
          const ld0 = inward > 0 ? inner : inner - leafW;
          const ld1 = inward > 0 ? inner + leafW : inner;
          add({ a0: o + f, a1: o + f + 4, y0: 0, y1: leafH, d0: ld0, d1: ld1 }, doorLeaf);
        }
      }
    }
    cursor = end;
  }
  if (cursor < a1) add({ a0: cursor, a1, y0: 0, y1: H, d0, d1 }, wall, wallMat);
  return boxes;
}

// Собирает всю 3D-геометрию многокомнатной квартиры: полы, стены с окнами и дверями, потолки, люстры, декор, холл, лифт и лестницу.
export function apartmentBoxes(apartment, { selectedId = null, badIds = new Set() } = {}) {
  const floor = [];
  const furniture = [];
  const lamps = [];
  const ceiling = [];
  const exteriorWalls = { top: [], bottom: [], left: [], right: [] };
  const interiorWalls = [];
  const t = WALL_T;
  const halfT = t / 2;
  const drawnDoorLeaves = new Set();

  const hasNeighbor = (room, side) => {
    for (const other of apartment.rooms) {
      if (other.id === room.id) continue;
      if (side === 'left' && Math.abs((other.x + other.width + t) - room.x) <= 2
        && other.y < room.y + room.length && other.y + other.length > room.y) return true;
      if (side === 'right' && Math.abs((room.x + room.width + t) - other.x) <= 2
        && other.y < room.y + room.length && other.y + other.length > room.y) return true;
      if (side === 'top' && Math.abs((other.y + other.length + t) - room.y) <= 2
        && other.x < room.x + room.width && other.x + other.width > room.x) return true;
      if (side === 'bottom' && Math.abs((room.y + room.length + t) - other.y) <= 2
        && other.x < room.x + room.width && other.x + other.width > room.x) return true;
    }
    return false;
  };

  for (const r of apartment.rooms) {
    const style = r.style || DEFAULT_STYLE;
    const wall = style.wall || DEFAULT_STYLE.wall;
    const W = r.width;
    const L = r.length;
    const H = r.height;

    const isTileRoom = r.type === 'kitchen' || r.type === 'bathroom' || r.type === 'toilet';
    const isParking = r.type === 'parking';
    const isCommon = Boolean(r.isCommon);
    const floorMat = isParking ? 0 : isCommon ? 4 : isTileRoom ? 2 : 1; // 1=паркет, 2=кафель, 4=мрамор холла
    const wallMat = isParking ? 0 : isCommon ? 4 : isTileRoom ? 2 : 3;  // 2=кафель, 3=обои, 4=рейки/мрамор

    // Пол комнаты
    floor.push({
      x0: r.x - halfT, y0: -6, z0: r.y - halfT,
      x1: r.x + W + halfT, y1: 0, z1: r.y + L + halfT,
      color: style.floor || DEFAULT_STYLE.floor,
      mat: floorMat,
    });

    ceiling.push({
      x0: r.x - halfT, y0: H, z0: r.y - halfT,
      x1: r.x + W + halfT, y1: H + 4, z1: r.y + L + halfT,
      color: [0.97, 0.97, 0.96],
    });

    // Плинтус в жилых комнатах
    if (!isTileRoom && !isCommon && !isParking) {
      const pb = C.woodDark;
      furniture.push(
        { x0: r.x, y0: 0, z0: r.y, x1: r.x + W, y1: 8, z1: r.y + 2, color: pb },
        { x0: r.x, y0: 0, z0: r.y + L - 2, x1: r.x + W, y1: 8, z1: r.y + L, color: pb },
      );
    }

    // Ковёр, картины и комнатные цветы в жилых помещениях
    if (r.type === 'living' || r.type === 'bedroom' || r.type === 'kids') {
      const rw = Math.min(220, W * 0.5);
      const rl = Math.min(165, L * 0.44);
      const rx0 = r.x + W / 2 - rw / 2;
      const rz0 = r.y + L / 2 - rl / 2;
      furniture.push(
        {
          x0: rx0, y0: 0, z0: rz0, x1: rx0 + rw, y1: 1.6, z1: rz0 + rl,
          color: r.type === 'living' ? [0.76, 0.72, 0.65] : r.type === 'bedroom' ? [0.82, 0.78, 0.76] : [0.74, 0.84, 0.78],
        },
        // Внутренняя рамка узора ковра
        {
          x0: rx0 + 14, y0: 1.6, z0: rz0 + 14, x1: rx0 + rw - 14, y1: 2.0, z1: rz0 + rl - 14,
          color: r.type === 'living' ? [0.85, 0.81, 0.74] : [0.88, 0.85, 0.83],
        },
      );

      // Картины на свободных от окон и дверей стенах комнаты
      const themeBase = r.type === 'living' ? 0 : r.type === 'bedroom' ? 1 : 2;
      let painted = 0;
      for (const side of ['bottom', 'right', 'left', 'top']) {
        if (painted >= 2) break;
        const wallLen = side === 'top' || side === 'bottom' ? W : L;
        const pw = r.type === 'living' ? 110 : 85;
        const ph = r.type === 'living' ? 74 : 62;
        const pBoxes = wallPaintingBoxes(r, side, wallLen * 0.5, pw, ph, 132, themeBase + painted);
        if (pBoxes.length) {
          furniture.push(...pBoxes);
          painted += 1;
        }
      }

      // Напольные кашпо с цветами в свободных углах комнаты
      const corners = [
        [r.x + 28, r.y + 28],
        [r.x + W - 28, r.y + 28],
        [r.x + 28, r.y + L - 28],
        [r.x + W - 28, r.y + L - 28],
      ];
      const nearDoor = (px, pz) => (r.doors || []).some((d) => {
        const dw = d.width || 90;
        const dx = d.side === 'top' || d.side === 'bottom' ? r.x + d.offset + dw / 2 : (d.side === 'left' ? r.x : r.x + W);
        const dz = d.side === 'left' || d.side === 'right' ? r.y + d.offset + dw / 2 : (d.side === 'top' ? r.y : r.y + L);
        return Math.hypot(px - dx, pz - dz) < 95;
      });
      let plantsAdded = 0;
      const blooms = [[0.95, 0.42, 0.52], [0.96, 0.72, 0.32], [0.78, 0.52, 0.92]];
      for (let ci = 0; ci < corners.length && plantsAdded < 2; ci++) {
        const [cx, cz] = corners[ci];
        if (!nearDoor(cx, cz)) {
          furniture.push(...decorPlantBoxes(cx, cz, r.type === 'living' ? 1.05 : 0.9, blooms[(ci + themeBase) % blooms.length]));
          plantsAdded += 1;
        }
      }
    } else if (r.type === 'kitchen' || r.type === 'hallway') {
      // Картина/постер на свободной стене кухни или прихожей + цветок
      for (const side of ['right', 'left', 'bottom', 'top']) {
        const wallLen = side === 'top' || side === 'bottom' ? W : L;
        const pBoxes = wallPaintingBoxes(r, side, wallLen * 0.5, 72, 54, 138, r.type === 'kitchen' ? 2 : 1);
        if (pBoxes.length) {
          furniture.push(...pBoxes);
          break;
        }
      }
    }

    // Люстра / линейный светильник
    if (isParking) {
      for (const lz of [r.y + 180, r.y + L / 2, r.y + L - 180]) {
        lamps.push({ x0: r.x + 80, y0: H - 8, z0: lz - 10, x1: r.x + W - 80, y1: H, z1: lz + 10, color: [0.95, 0.98, 1.0], emit: 1 });
      }
    } else if (isCommon) {
      lamps.push(
        { x0: r.x + 40, y0: H - 10, z0: r.y + L / 2 - 8, x1: r.x + W - 40, y1: H, z1: r.y + L / 2 + 8, color: [1.0, 0.95, 0.82], emit: 1 },
      );
    } else {
      for (const lb of lampBoxes(r)) {
        lamps.push({ ...lb, x0: lb.x0 + r.x, x1: lb.x1 + r.x, z0: lb.z0 + r.y, z1: lb.z1 + r.y });
      }
    }

    // Современный дизайн холла, лифта, лестницы с площадкой и подземного паркинга
    if (r.type === 'lobby') {
      // Золотистые номерки квартир рядом с каждой входной дверью в холле
      for (const d of r.doors || []) {
        if (!d.entrance) continue;
        const dw = d.width || 90;
        const px = r.x + d.offset + dw + 8;
        if (px + 18 < r.x + W) {
          const pz0 = d.side === 'top' ? r.y + 0.5 : r.y + L - 2.5;
          const pz1 = d.side === 'top' ? r.y + 2.5 : r.y + L - 0.5;
          furniture.push({ x0: px, y0: 156, z0: pz0, x1: px + 18, y1: 174, z1: pz1, color: [0.85, 0.72, 0.35] });
        }
      }

      // Позиции картин вдоль коридора (2 для малого холла, 4 для длинного этажного коридора)
      const artFracs = W > 1400 ? [0.16, 0.38, 0.62, 0.84] : [0.24, 0.76];
      const artPositions = artFracs.map((f) => W * f);

      // Деревянные декоративные рейки на южной стене (строго вне дверных проёмов и ниш картин)
      for (let x = r.x + 30; x < r.x + W - 30; x += 28) {
        const lx = x - r.x;
        const inArtZone = artPositions.some((ap) => Math.abs(lx - ap) < 56);
        if (!inArtZone && isWallSpanFree(r, 'bottom', lx - 10, lx + 20)) {
          furniture.push({ x0: x, y0: 10, z0: r.y + L - 4, x1: x + 10, y1: H - 20, z1: r.y + L, color: C.wood });
        }
      }

      // Настенные бра с тёплым светом вдоль свободных участков стен
      for (let sx = r.x + 120; sx < r.x + W - 100; sx += 480) {
        const lx = sx - r.x;
        if (isWallSpanFree(r, 'bottom', lx - 20, lx + 20)) {
          furniture.push(
            { x0: sx - 5, y0: 158, z0: r.y + L - 8, x1: sx + 5, y1: 196, z1: r.y + L - 4, color: [0.85, 0.72, 0.35] },
            { x0: sx - 3, y0: 162, z0: r.y + L - 10, x1: sx + 3, y1: 192, z1: r.y + L - 8, color: [1.0, 0.93, 0.78], emit: 1 },
          );
        }
      }

      // Дизайнерские картины в холле с галерейной подсветкой (на свободных участках стен)
      artFracs.forEach((frac, i) => {
        furniture.push(...wallPaintingBoxes(r, 'top', W * frac, 94, 64, 128, i));
        furniture.push(...wallPaintingBoxes(r, 'bottom', W * frac, 94, 64, 128, i + 1));
      });

      // Пышные цветы в кашпо вдоль этажного коридора (только у свободных от дверей стен)
      const plantStops = W > 1400 ? [55, W * 0.33, W * 0.67, W - 55] : [48, W - 48];
      const lobbyBlooms = [[0.96, 0.48, 0.56], [0.98, 0.78, 0.36], [0.82, 0.56, 0.94], [0.95, 0.45, 0.45]];
      plantStops.forEach((lx, idx) => {
        if (isWallSpanFree(r, 'top', lx - 35, lx + 35)) {
          furniture.push(...decorPlantBoxes(r.x + lx, r.y + 34, 1.05, lobbyBlooms[idx % lobbyBlooms.length]));
        }
        if (isWallSpanFree(r, 'bottom', lx - 35, lx + 35)) {
          furniture.push(...decorPlantBoxes(r.x + lx, r.y + L - 34, 1.05, lobbyBlooms[(idx + 2) % lobbyBlooms.length]));
        }
      });

      // Длинное мраморное кашпо-клумба с живыми цветами вдоль акцентной стены (если там нет двери)
      if (isWallSpanFree(r, 'bottom', W * 0.5 - 95, W * 0.5 + 95)) {
        const bx0 = r.x + W * 0.5 - 75;
        const bx1 = r.x + W * 0.5 + 75;
        const bz0 = r.y + L - 34;
        const bz1 = r.y + L - 6;
        furniture.push(
          { x0: bx0, y0: 0, z0: bz0, x1: bx1, y1: 34, z1: bz1, color: [0.9, 0.89, 0.86] },
          { x0: bx0 + 4, y0: 32, z0: bz0 + 4, x1: bx1 - 4, y1: 35, z1: bz1 - 4, color: C.woodDark },
          { x0: bx0 + 8, y0: 34, z0: bz0 + 6, x1: bx1 - 8, y1: 62, z1: bz1 - 6, color: [0.26, 0.56, 0.28] },
          { x0: bx0 + 18, y0: 58, z0: bz0 + 10, x1: bx0 + 42, y1: 70, z1: bz1 - 10, color: [0.96, 0.46, 0.54] },
          { x0: bx0 + 64, y0: 60, z0: bz0 + 10, x1: bx0 + 90, y1: 72, z1: bz1 - 10, color: [0.98, 0.86, 0.42] },
          { x0: bx1 - 42, y0: 58, z0: bz0 + 10, x1: bx1 - 18, y1: 70, z1: bz1 - 10, color: [0.84, 0.54, 0.94] },
        );
      }
      // Табличка этажа у лифта
      furniture.push({ x0: r.x + 8, y0: 145, z0: r.y + 20, x1: r.x + 14, y1: 195, z1: r.y + 65, color: [0.85, 0.72, 0.35] });
    } else if (r.type === 'elevator') {
      // Кабина лифта: зеркало на задней стенке, поручень и панель кнопок
      furniture.push(
        { x0: r.x + 6, y0: 90, z0: r.y + 25, x1: r.x + 10, y1: 215, z1: r.y + L - 25, color: [0.76, 0.84, 0.9] },
        { x0: r.x + 10, y0: 84, z0: r.y + 20, x1: r.x + 16, y1: 88, z1: r.y + L - 20, color: C.steel },
        { x0: r.x + W - 12, y0: 100, z0: r.y + 12, x1: r.x + W - 4, y1: 158, z1: r.y + 36, color: [0.15, 0.16, 0.18] },
      );
    } else if (r.type === 'stairs') {
      // Двухмаршевая лестница: входная площадка (0..110), ступени (110..250) и межэтажная площадка (250..W)
      const steps = 7;
      const runStart = r.x + 110;
      const runLen = 140;
      const stepW = runLen / steps;
      const fl = r.floor ?? 1;
      // Марш ВВЕРХ (северная половина, если этаж < 16) + межэтажная площадка
      if (fl < 16) {
        for (let i = 0; i < steps; i++) {
          const sx0 = runStart + i * stepW;
          const sh = (i + 1) * 14;
          furniture.push({ x0: sx0, y0: 0, z0: r.y + 14, x1: sx0 + stepW + 1, y1: sh, z1: r.y + L / 2 - 10, color: [0.74, 0.72, 0.68] });
        }
        // Просторная межэтажная площадка после верхнего марша (не упирается в стену!)
        furniture.push({
          x0: runStart + runLen, y0: 0, z0: r.y + 8,
          x1: r.x + W - 4, y1: steps * 14, z1: r.y + L / 2 - 6, color: [0.8, 0.78, 0.74],
        });
        // Зелёный указатель подъёма
        furniture.push({ x0: runStart, y0: 1, z0: r.y + 40, x1: runStart + 18, y1: 3, z1: r.y + L / 2 - 35, color: [0.22, 0.72, 0.42] });
      }
      // Марш ВНИЗ (южная половина, если этаж > 0, включая спуск в паркинг)
      if (fl > 0) {
        for (let i = 0; i < steps; i++) {
          const sx0 = runStart + i * stepW;
          const sh = (steps - i) * 12;
          furniture.push({ x0: sx0, y0: 0, z0: r.y + L / 2 + 10, x1: sx0 + stepW + 1, y1: sh, z1: r.y + L - 14, color: [0.64, 0.62, 0.58] });
        }
        // Площадка после нижнего марша
        furniture.push({
          x0: runStart + runLen, y0: 0, z0: r.y + L / 2 + 6,
          x1: r.x + W - 4, y1: 8, z1: r.y + L - 8, color: [0.7, 0.68, 0.64],
        });
        // Янтарный указатель спуска
        furniture.push({ x0: runStart, y0: 1, z0: r.y + L / 2 + 35, x1: runStart + 18, y1: 3, z1: r.y + L - 40, color: [0.92, 0.65, 0.2] });
      }
      // Разделительные стальные перила между маршами
      furniture.push(
        { x0: runStart, y0: 0, z0: r.y + L / 2 - 4, x1: r.x + W - 20, y1: 95, z1: r.y + L / 2 + 4, color: C.steel },
      );
    } else if (r.type === 'parking') {
      // Подземный паркинг: жёлтая разметка машиномест, колонны и 3D-автомобили
      const yellow = [0.95, 0.78, 0.18];
      const pillarCol = [0.62, 0.64, 0.67];
      // Несущие колонны с жёлто-чёрной полосой безопасности
      for (const px of [r.x + 360, r.x + W - 360]) {
        for (const pz of [r.y + 240, r.y + L - 240]) {
          furniture.push(
            { x0: px - 22, y0: 0, z0: pz - 22, x1: px + 22, y1: H, z1: pz + 22, color: pillarCol },
            { x0: px - 23, y0: 60, z0: pz - 23, x1: px + 23, y1: 110, z1: pz + 23, color: yellow },
            { x0: px - 23.5, y0: 78, z0: pz - 23.5, x1: px + 23.5, y1: 92, z1: pz + 23.5, color: C.black },
          );
        }
      }
      // Разметка 8 парковочных мест (4 у северной стены, 4 у южной стены)
      const bayW = 260;
      const bayL = 230;
      const carColors = [[0.16, 0.24, 0.42], [0.85, 0.86, 0.88], [0.58, 0.14, 0.16], [0.18, 0.2, 0.22]];
      let carIdx = 0;
      for (let i = 0; i < 4; i++) {
        const bx = r.x + 110 + i * (bayW + 30);
        // Верхний ряд машиномест
        furniture.push(
          { x0: bx, y0: 0, z0: r.y + 20, x1: bx + 6, y1: 1.5, z1: r.y + 20 + bayL, color: yellow },
          { x0: bx + bayW - 6, y0: 0, z0: r.y + 20, x1: bx + bayW, y1: 1.5, z1: r.y + 20 + bayL, color: yellow },
        );
        // Автомобили на части мест (чтобы были и занятые, и свободные места)
        if (i === 0 || i === 2 || i === 3) {
          const cx0 = bx + 35;
          const cz0 = r.y + 35;
          const cw = 190;
          const cl = 200;
          const body = carColors[carIdx++ % carColors.length];
          furniture.push(
            // Колёса
            { x0: cx0 - 4, y0: 0, z0: cz0 + 22, x1: cx0 + cw + 4, y1: 32, z1: cz0 + 56, color: C.black },
            { x0: cx0 - 4, y0: 0, z0: cz0 + cl - 56, x1: cx0 + cw + 4, y1: 32, z1: cz0 + cl - 22, color: C.black },
            // Кузов и салон
            { x0: cx0, y0: 18, z0: cz0, x1: cx0 + cw, y1: 78, z1: cz0 + cl, color: body },
            { x0: cx0 + 14, y0: 78, z0: cz0 + 38, x1: cx0 + cw - 14, y1: 132, z1: cz0 + cl - 42, color: body },
            // Лобовое и заднее стекло
            { x0: cx0 + 18, y0: 82, z0: cz0 + 35, x1: cx0 + cw - 18, y1: 126, z1: cz0 + cl - 39, color: [0.22, 0.3, 0.38] },
            // Фары спереди
            { x0: cx0 + 14, y0: 48, z0: cz0 + cl - 2, x1: cx0 + 44, y1: 62, z1: cz0 + cl + 2, color: [1.0, 0.97, 0.85], emit: 1 },
            { x0: cx0 + cw - 44, y0: 48, z0: cz0 + cl - 2, x1: cx0 + cw - 14, y1: 62, z1: cz0 + cl + 2, color: [1.0, 0.97, 0.85], emit: 1 },
          );
        }
      }
    }

    // Мебель комнаты + настольные вазы с живыми цветами на столах и комодах
    for (const it of r.items || []) {
      const fboxes = furnitureBoxes(it, { bad: badIds.has(it.id), selected: it.id === selectedId });
      for (const fb of fboxes) {
        furniture.push({ ...fb, x0: fb.x0 + r.x, x1: fb.x1 + r.x, z0: fb.z0 + r.y, z1: fb.z1 + r.y });
      }
      if (it.catalogId === 'coffee-table' || it.catalogId === 'dining-table' || it.catalogId === 'dresser') {
        const fw = it.rot % 180 === 90 ? it.l : it.w;
        const fl = it.rot % 180 === 90 ? it.w : it.l;
        furniture.push(...tableVaseBoxes(r.x + it.x + fw / 2, it.h, r.y + it.y + fl / 2));
      }
    }

    // Стены с проёмами (окна + интерактивные двери)
    const holesFor = (side) => [
      ...(r.windows || []).filter((w) => w.side === side).map((w) => ({
        type: 'window', o: w.offset, w: w.width, s: w.sill, h: w.height,
      })),
      ...(r.doors || []).filter((d) => d.side === side).map((d) => {
        const key = d.doorId || `${r.id}-${side}-${d.offset}`;
        const drawLeaf = !drawnDoorLeaves.has(key);
        if (drawLeaf) drawnDoorLeaves.add(key);
        return {
          type: 'door', o: d.offset, w: d.width || 90, s: 0, h: d.height || 215, open: d.open !== false, drawLeaf,
        };
      }),
    ];

    const xz = (b) => ({ x0: r.x + b.a0, x1: r.x + b.a1, y0: b.y0, y1: b.y1, z0: r.y + b.d0, z1: r.y + b.d1 });
    const zx = (b) => ({ x0: r.x + b.d0, x1: r.x + b.d1, y0: b.y0, y1: b.y1, z0: r.y + b.a0, z1: r.y + b.a1 });

    const sideSpecs = [
      { side: 'top', a0: 0, a1: W, d0: hasNeighbor(r, 'top') ? -halfT : -t, d1: 0, toWorld: xz, inner: 0, inward: 1 },
      { side: 'bottom', a0: 0, a1: W, d0: L, d1: L + (hasNeighbor(r, 'bottom') ? halfT : t), toWorld: xz, inner: L, inward: -1 },
      { side: 'left', a0: -halfT, a1: L + halfT, d0: hasNeighbor(r, 'left') ? -halfT : -t, d1: 0, toWorld: zx, inner: 0, inward: 1 },
      { side: 'right', a0: -halfT, a1: L + halfT, d0: W, d1: W + (hasNeighbor(r, 'right') ? halfT : t), toWorld: zx, inner: W, inward: -1 },
    ];

    for (const sp of sideSpecs) {
      const boxes = wallWithOpenings({
        a0: sp.a0, a1: sp.a1, d0: sp.d0, d1: sp.d1, H,
        holes: holesFor(sp.side), toWorld: sp.toWorld, inner: sp.inner, inward: sp.inward, wall, wallMat,
      });
      if (hasNeighbor(r, sp.side)) {
        interiorWalls.push(...boxes);
      } else {
        exteriorWalls[sp.side].push(...boxes);
      }
    }
  }

  return {
    static: [...floor, ...furniture, ...lamps, ...interiorWalls],
    walls: exteriorWalls,
    ceiling,
  };
}

// 3D-модель современной 16-этажной элитной резиденции: панорамный стеклянный фасад,
// консольные стеклянные балконы с озеленением, дизайнерская входная группа, въезд в паркинг и скай-терраса пентхаусов.
export function buildingBoxes(building, selectedFloor = 1, selectedSlotIndex = 0) {
  const out = [];
  const box = (x0, y0, z0, x1, y1, z1, color, emit = 0) => out.push({ x0, y0, z0, x1, y1, z1, color, emit });

  const W = 2850; // ширина корпуса (28.5 м)
  const L = 1860; // глубина корпуса (18.6 м)
  const floorH = 310;
  const lobbyH = 460;

  const graphite = [0.17, 0.2, 0.24];
  const porcelain = [0.93, 0.92, 0.9];
  const bronze = [0.76, 0.62, 0.42];
  const glassDeep = [0.32, 0.5, 0.68];
  const glassSky = [0.48, 0.68, 0.85];
  const glassRail = [0.68, 0.82, 0.92];
  const warmGlow = [1.0, 0.9, 0.68];
  const selectColor = [0.18, 0.58, 0.98];
  const isParkingSel = selectedFloor === 0;

  // Благоустроенная площадь-стилобат, подъездная аллея, клумбы с цветами и въезд в подземный паркинг (P)
  box(-650, -14, -550, W + 650, 22, L + 780, [0.74, 0.74, 0.72]);
  box(-650, -16, L + 480, W + 650, 18, L + 760, [0.26, 0.28, 0.31]); // подъездная дорога
  // Рампа въезда в подземный паркинг слева от башни
  box(-520, -12, 320, -120, 26, L - 120, isParkingSel ? selectColor : graphite);
  box(-490, -10, 360, -150, 8, L - 140, [0.22, 0.24, 0.27]);
  box(-520, 26, L - 160, -120, 195, L - 120, isParkingSel ? selectColor : bronze); // портал паркинга

  // Ландшафтные клумбы с цветами, деревьями и подсветкой у главного входа
  for (const [kx0, kx1] of [[120, W * 0.3 - 40], [W * 0.7 + 40, W - 120]]) {
    box(kx0, 22, L + 90, kx1, 56, L + 310, porcelain);
    box(kx0 + 14, 54, L + 104, kx1 - 14, 82, L + 296, [0.26, 0.56, 0.28]);
    box(kx0 + 40, 78, L + 140, kx0 + 130, 96, L + 240, [0.95, 0.45, 0.54]);
    box(kx1 - 150, 78, L + 150, kx1 - 50, 96, L + 250, [0.98, 0.82, 0.36]);
    // Светильники-болларды вдоль дорожки
    box(kx0 - 24, 22, L + 330, kx0 - 10, 95, L + 344, graphite);
    box(kx0 - 22, 95, L + 332, kx0 - 12, 112, L + 342, warmGlow, 1);
  }
  // Зеркальный декоративный водоём перед лобби
  box(W * 0.32, 22, L + 220, W * 0.68, 34, L + 390, [0.38, 0.68, 0.82]);

  // Двусветное дизайнерское гранд-лобби (1 уровень стилобата) с консольным бронзовым козырьком
  box(0, 22, 0, W, lobbyH, L, isParkingSel ? selectColor : graphite);
  box(80, 22, -6, W - 80, lobbyH - 35, L + 6, glassDeep);
  box(W * 0.3, 22, L - 10, W * 0.7, lobbyH - 25, L + 24, warmGlow, 0.75); // тёплый свет гранд-лобби
  box(W * 0.24, lobbyH - 38, L, W * 0.76, lobbyH + 4, L + 210, bronze);   // парящий козырёк
  box(W * 0.26, lobbyH - 42, L + 20, W * 0.74, lobbyH - 38, L + 190, warmGlow, 1);

  let y = lobbyH;
  const cols = 3;
  const colW = W / cols;
  const halfL = L / 2;

  for (let f = 1; f <= building.floorsCount; f++) {
    const isPenthouse = f >= 15;
    const h = f === 1 ? 350 : isPenthouse ? 340 : floorH;
    const isSelFloor = f === selectedFloor;
    const inset = isPenthouse ? 150 : 0; // террасный отступ пентхаусов 15–16 этажей

    // Горизонтальные архитектурные пояса из светлого керамогранита и бронзы
    box(-26 + inset, y, -26 + inset, W + 26 - inset, y + 22, L + 26 - inset, isSelFloor ? selectColor : porcelain);
    box(-30 + inset, y + 22, -30 + inset, W + 30 - inset, y + 30, L + 30 - inset, isSelFloor ? warmGlow : bronze, isSelFloor ? 1 : 0);

    // Озеленение на открытых террасах 15-го этажа (переход к пентхаусам)
    if (f === 15) {
      for (const tx of [40, W - 130]) {
        box(tx, y + 4, 40, tx + 90, y + 55, L - 40, [0.28, 0.58, 0.3]);
        box(tx + 15, y + 55, 120, tx + 75, y + 72, 240, [0.96, 0.48, 0.56]);
      }
    }

    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        const slotIdx = row * 3 + col; // 0:NW, 1:N, 2:NE, 3:SW, 4:S, 5:SE
        const isSelected = isSelFloor && slotIdx === selectedSlotIndex;
        const x0 = Math.max(inset, col * colW) + 8;
        const x1 = Math.min(W - inset, (col + 1) * colW) - 8;
        const z0 = row === 0 ? inset + 8 : halfL + 8;
        const z1 = row === 0 ? halfL - 8 : L - inset - 8;

        // Графитовый каркас и вертикальные пилоны
        const frameCol = isSelected ? selectColor : graphite;
        box(x0, y + 30, z0, x1, y + h, z1, frameCol);

        // Панорамное остекление в пол (curtain wall) на северном и южном фасадах
        const litRoom = (f * 5 + col * 3 + row) % 7 === 0;
        const winCol = isSelected ? warmGlow : litRoom ? [0.78, 0.85, 0.9] : ((f + col) % 2 === 0 ? glassSky : glassDeep);
        const winEmit = isSelected ? 0.95 : (litRoom ? 0.25 : 0);
        const zFace0 = row === 0 ? inset - 6 : L - inset - 4;
        const zFace1 = row === 0 ? inset + 6 : L - inset + 6;
        box(x0 + 24, y + 34, zFace0, x1 - 24, y + h - 12, zFace1, winCol, winEmit);

        // Вертикальные бронзовые ламели на фасаде
        const midX = (x0 + x1) / 2;
        box(midX - 6, y + 30, zFace0 - 6, midX + 6, y + h, zFace1 + 6, bronze);

        // Панорамное угловое остекление на западном и восточном фасадах
        if (col === 0 || col === 2) {
          const xFace0 = col === 0 ? inset - 6 : W - inset - 4;
          const xFace1 = col === 0 ? inset + 6 : W - inset + 6;
          box(xFace0, y + 34, z0 + 26, xFace1, y + h - 12, z1 - 26, winCol, winEmit);
        }

        // Консольные стеклянные балконы с живыми растениями (шахматный современный ритм на фасаде)
        const hasBalcony = !isPenthouse && ((col !== 1 && f % 2 === 0) || (col === 1 && f % 2 === 1));
        if (hasBalcony) {
          const bDepth = 95;
          const bz0 = row === 0 ? inset - bDepth : L - inset;
          const bz1 = row === 0 ? inset : L - inset + bDepth;
          const bx0 = x0 + 55;
          const bx1 = x1 - 55;
          // Плита балкона и стеклянное ограждение
          box(bx0, y + 8, bz0, bx1, y + 24, bz1, isSelected ? selectColor : porcelain);
          const rz0 = row === 0 ? bz0 : bz1 - 6;
          const rz1 = row === 0 ? bz0 + 6 : bz1;
          box(bx0, y + 24, rz0, bx1, y + 118, rz1, glassRail);
          box(bx0, y + 118, rz0 - 1, bx1, y + 123, rz1 + 1, bronze);
          // Цветочное кашпо на балконе
          box(bx0 + 24, y + 24, bz0 + 18, bx0 + 135, y + 62, bz1 - 18, [0.28, 0.58, 0.3]);
          if ((f + col) % 2 === 0) {
            box(bx0 + 40, y + 60, bz0 + 26, bx0 + 95, y + 74, bz1 - 26, [0.95, 0.46, 0.54]);
          }
        }
      }
    }
    y += h;
  }

  // Современная архитектурная корона крыши с перголой, садом и контурной LED-подсветкой
  const pIn = 150;
  box(pIn - 45, y, pIn - 45, W - pIn + 45, y + 36, L - pIn + 45, graphite);
  box(pIn - 50, y + 36, pIn - 50, W - pIn + 50, y + 48, L - pIn + 50, warmGlow, 1);
  // Парящая архитектурная рама-пергола над пентхаусами
  const rX0 = W * 0.18;
  const rX1 = W * 0.82;
  const rZ0 = L * 0.2;
  const rZ1 = L * 0.8;
  for (const [px, pz] of [[rX0, rZ0], [rX1 - 36, rZ0], [rX0, rZ1 - 36], [rX1 - 36, rZ1 - 36]]) {
    box(px, y + 48, pz, px + 36, y + 260, pz + 36, graphite);
  }
  box(rX0 - 20, y + 260, rZ0 - 20, rX1 + 20, y + 292, rZ1 + 20, porcelain);
  box(rX0 - 24, y + 292, rZ0 - 24, rX1 + 24, y + 306, rZ1 + 24, bronze);
  for (let lx = rX0 + 60; lx < rX1 - 60; lx += 110) {
    box(lx, y + 248, rZ0, lx + 22, y + 260, rZ1, bronze); // ламели перголы
  }
  // Сад на эксплуатируемой кровле
  box(rX0 + 80, y + 48, rZ0 + 80, rX1 - 80, y + 95, rZ1 - 80, [0.26, 0.56, 0.28]);

  return out;
}
