// Генератор 16-этажного элитного жилого комплекса и позиционно-зависимых планировок квартир (1–3 комнаты).
import { placeSet, fitWindow, apartmentBounds } from './geometry.js';

export const WALL_T = 12; // толщина стен и перегородок, см
export const DOOR_W = 90;
export const DOOR_H = 215;

// Детерминированный ГПСЧ (Mulberry32)
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// Слоты квартир на типовом этаже (6 квартир по периметру корпуса)
export const FLOOR_SLOTS = [
  { index: 0, code: 'NW', corner: true, exterior: ['top', 'left'], label: { ru: 'СЗ угловая', uz: 'ShG burchak' }, mapPos: { col: 0, row: 0 } },
  { index: 1, code: 'N', corner: false, exterior: ['top'], label: { ru: 'Северная', uz: 'Shimoliy' }, mapPos: { col: 1, row: 0 } },
  { index: 2, code: 'NE', corner: true, exterior: ['top', 'right'], label: { ru: 'СВ угловая', uz: 'ShSh burchak' }, mapPos: { col: 2, row: 0 } },
  { index: 3, code: 'SW', corner: true, exterior: ['bottom', 'left'], label: { ru: 'ЮЗ угловая', uz: 'JG burchak' }, mapPos: { col: 0, row: 1 } },
  { index: 4, code: 'S', corner: false, exterior: ['bottom'], label: { ru: 'Южная', uz: 'Janubiy' }, mapPos: { col: 1, row: 1 } },
  { index: 5, code: 'SE', corner: true, exterior: ['bottom', 'right'], label: { ru: 'ЮВ угловая', uz: 'JSh burchak' }, mapPos: { col: 2, row: 1 } },
];

let nextDoorUid = 1;

// Добавляет парный дверной проём между двумя смежными комнатами.
// Вертикальная стена: roomLeft (справа) ↔ roomRight (слева)
// Горизонтальная стена: roomTop (снизу) ↔ roomBottom (сверху)
function connectRooms(a, b, rng) {
  // Проверяем горизонтальное соседство (a слева от b)
  if (Math.abs((a.x + a.width + WALL_T) - b.x) <= 2) {
    const y0 = Math.max(a.y, b.y);
    const y1 = Math.min(a.y + a.length, b.y + b.length);
    const overlap = y1 - y0;
    if (overlap >= DOOR_W + 30) {
      const margin = Math.min(25, Math.floor((overlap - DOOR_W) / 2));
      const worldY = randInt(rng, y0 + margin, y1 - DOOR_W - margin);
      const doorId = `d-${nextDoorUid++}`;
      a.doors.push({ doorId, side: 'right', offset: worldY - a.y, width: DOOR_W, height: DOOR_H, to: b.id, open: true });
      b.doors.push({ doorId, side: 'left', offset: worldY - b.y, width: DOOR_W, height: DOOR_H, to: a.id, open: true });
      return true;
    }
  }
  // Проверяем горизонтальное соседство (b слева от a)
  if (Math.abs((b.x + b.width + WALL_T) - a.x) <= 2) {
    return connectRooms(b, a, rng);
  }
  // Проверяем вертикальное соседство (a сверху от b)
  if (Math.abs((a.y + a.length + WALL_T) - b.y) <= 2) {
    const x0 = Math.max(a.x, b.x);
    const x1 = Math.min(a.x + a.width, b.x + b.width);
    const overlap = x1 - x0;
    if (overlap >= DOOR_W + 30) {
      const margin = Math.min(25, Math.floor((overlap - DOOR_W) / 2));
      const worldX = randInt(rng, x0 + margin, x1 - DOOR_W - margin);
      const doorId = `d-${nextDoorUid++}`;
      a.doors.push({ doorId, side: 'bottom', offset: worldX - a.x, width: DOOR_W, height: DOOR_H, to: b.id, open: true });
      b.doors.push({ doorId, side: 'top', offset: worldX - b.x, width: DOOR_W, height: DOOR_H, to: a.id, open: true });
      return true;
    }
  }
  // Проверяем вертикальное соседство (b сверху от a)
  if (Math.abs((b.y + b.length + WALL_T) - a.y) <= 2) {
    return connectRooms(b, a, rng);
  }
  return false;
}

function makeRoom(id, type, x, y, width, length, height, catalogRooms) {
  const meta = catalogRooms.find((r) => r.id === type) || catalogRooms[0];
  return {
    id,
    type,
    name: meta ? meta.name : { ru: type, uz: type },
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    length: Math.round(length),
    height,
    style: meta ? meta.style : { floor: [0.75, 0.58, 0.42], wall: [0.92, 0.89, 0.84], tile: 50 },
    windows: [],
    doors: [],
    items: [],
  };
}

function addWindow(room, side, height, rng, panoramic = false) {
  const wallLen = side === 'top' || side === 'bottom' ? room.width : room.length;
  if (wallLen < 120) return;
  const maxW = wallLen - 50;
  const w = panoramic
    ? Math.min(maxW, randInt(rng, 180, Math.max(190, Math.floor(wallLen * 0.68))))
    : Math.min(maxW, randInt(rng, 120, Math.max(130, Math.floor(wallLen * 0.52))));
  const sill = panoramic ? 45 : 80;
  const wh = Math.min(height - sill - 25, panoramic ? 200 : 155);
  const offset = Math.round((wallLen - w) / 2);
  room.windows.push(fitWindow({ side, offset, width: w, height: wh, sill }, room));
}

// Зеркалирует комнаты по X и/или Y в пределах общего габарита квартиры,
// чтобы угловые квартиры (NW, NE, SW, SE) имели окна ровно на своих наружных стенах.
function mirrorApartmentRooms(rooms, flipX, flipY) {
  if (!flipX && !flipY) return;
  let maxX = 0;
  let maxY = 0;
  for (const r of rooms) {
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.length);
  }
  const flipSideX = (s) => (s === 'left' ? 'right' : s === 'right' ? 'left' : s);
  const flipSideY = (s) => (s === 'top' ? 'bottom' : s === 'bottom' ? 'top' : s);
  for (const r of rooms) {
    if (flipX) {
      r.x = maxX - (r.x + r.width);
      for (const w of r.windows) {
        if (w.side === 'top' || w.side === 'bottom') w.offset = r.width - w.offset - w.width;
        w.side = flipSideX(w.side);
      }
      for (const d of r.doors) {
        if (d.side === 'top' || d.side === 'bottom') d.offset = r.width - d.offset - d.width;
        d.side = flipSideX(d.side);
      }
    }
    if (flipY) {
      r.y = maxY - (r.y + r.length);
      for (const w of r.windows) {
        if (w.side === 'left' || w.side === 'right') w.offset = r.length - w.offset - w.width;
        w.side = flipSideY(w.side);
      }
      for (const d of r.doors) {
        if (d.side === 'left' || d.side === 'right') d.offset = r.length - d.offset - d.width;
        d.side = flipSideY(d.side);
      }
    }
  }
}

// Генерирует планировку угловой квартиры (2 или 3 комнаты).
// Базовая ориентация: NW (наружные стены — top и left), затем зеркалируется под NE / SW / SE.
function buildCornerLayout(roomCount, height, rng, catalogRooms, slotCode) {
  const rooms = [];
  const livingW = randInt(rng, 420, 490);
  const livingL = randInt(rng, 380, 440);
  const kitchenW = randInt(rng, 310, 370);
  const hallW = livingW + WALL_T + kitchenW - 220; // или компактная сетка

  // Двухрядная сетка для NW:
  // Верхний ряд (у наружной стены top): [living (NW угол)] | [kitchen] | (для 3К: [bedroom2/kids])
  // Нижний ряд: [bedroom1 (у left стены)] | [hallway] | [bathroom] (+ [toilet] для 3К)
  const topL = livingL;
  const botL = randInt(rng, 310, 360);
  const leftW = livingW;

  if (roomCount === 3) {
    const midW = randInt(rng, 300, 350); // кухня
    const rightW = randInt(rng, 320, 380); // детская/кабинет
    const bathW = 230;
    const toiletW = 150;
    const hallRealW = midW + rightW - bathW - toiletW - WALL_T;

    const living = makeRoom('living', 'living', 0, 0, leftW, topL, height, catalogRooms);
    const kitchen = makeRoom('kitchen', 'kitchen', leftW + WALL_T, 0, midW, topL, height, catalogRooms);
    const kids = makeRoom('kids', 'kids', leftW + WALL_T + midW + WALL_T, 0, rightW, topL, height, catalogRooms);

    const bedroom = makeRoom('bedroom', 'bedroom', 0, topL + WALL_T, leftW, botL, height, catalogRooms);
    const hallway = makeRoom('hallway', 'hallway', leftW + WALL_T, topL + WALL_T, hallRealW, botL, height, catalogRooms);
    const bath = makeRoom('bathroom', 'bathroom', leftW + WALL_T + hallRealW + WALL_T, topL + WALL_T, bathW, botL, height, catalogRooms);
    const toilet = makeRoom('toilet', 'toilet', leftW + WALL_T + hallRealW + WALL_T + bathW + WALL_T, topL + WALL_T, toiletW, botL, height, catalogRooms);

    // Окна угловой 3К квартиры: гостиная на 2 стены (top + left), кухня (top), детская (top), спальня (left)
    addWindow(living, 'top', height, rng, true);
    addWindow(living, 'left', height, rng, true);
    addWindow(kitchen, 'top', height, rng, false);
    addWindow(kids, 'top', height, rng, false);
    addWindow(bedroom, 'left', height, rng, false);

    // Двери: все комнаты связаны через прихожую и гостиную
    connectRooms(hallway, living, rng) || connectRooms(kitchen, living, rng);
    connectRooms(hallway, kitchen, rng);
    connectRooms(hallway, bedroom, rng);
    connectRooms(hallway, bath, rng);
    connectRooms(kitchen, kids, rng) || connectRooms(hallway, kids, rng);
    connectRooms(bath, toilet, rng);

    rooms.push(living, kitchen, kids, bedroom, hallway, bath, toilet);
  } else {
    // 2-комнатная угловая (или просторная 2К с панорамным углом)
    const rightW = randInt(rng, 420, 480);
    const bathW = 240;
    const hallRealW = rightW - bathW - WALL_T;

    const living = makeRoom('living', 'living', 0, 0, leftW, topL, height, catalogRooms);
    const kitchen = makeRoom('kitchen', 'kitchen', leftW + WALL_T, 0, rightW, topL, height, catalogRooms);
    const bedroom = makeRoom('bedroom', 'bedroom', 0, topL + WALL_T, leftW, botL, height, catalogRooms);
    const hallway = makeRoom('hallway', 'hallway', leftW + WALL_T, topL + WALL_T, hallRealW, botL, height, catalogRooms);
    const bath = makeRoom('bathroom', 'bathroom', leftW + WALL_T + hallRealW + WALL_T, topL + WALL_T, bathW, botL, height, catalogRooms);

    addWindow(living, 'top', height, rng, true);
    addWindow(living, 'left', height, rng, true);
    addWindow(kitchen, 'top', height, rng, false);
    addWindow(bedroom, 'left', height, rng, false);

    connectRooms(hallway, living, rng) || connectRooms(kitchen, living, rng);
    connectRooms(hallway, kitchen, rng);
    connectRooms(hallway, bedroom, rng);
    connectRooms(hallway, bath, rng);

    rooms.push(living, kitchen, bedroom, hallway, bath);
  }

  const flipX = slotCode.includes('E');
  const flipY = slotCode.includes('S');
  mirrorApartmentRooms(rooms, flipX, flipY);
  return rooms;
}

// Генерирует планировку рядовой/внутренней квартиры (1 или 2 комнаты).
// Базовая ориентация: N (наружная стена — top), для S зеркалируется по Y.
function buildInnerLayout(roomCount, height, rng, catalogRooms, slotCode) {
  const rooms = [];
  const topL = randInt(rng, 350, 410);
  const botL = randInt(rng, 220, 260);
  const swapSides = rng() < 0.5;

  if (roomCount === 2) {
    const livingW = randInt(rng, 380, 440);
    const kitchenW = randInt(rng, 290, 340);
    const bedroomW = randInt(rng, 340, 380);
    const totalW = livingW + WALL_T + kitchenW + WALL_T + bedroomW;
    const bathW = 200;
    const hallW = totalW - bathW - WALL_T;

    const living = makeRoom('living', 'living', 0, 0, livingW, topL, height, catalogRooms);
    const kitchen = makeRoom('kitchen', 'kitchen', livingW + WALL_T, 0, kitchenW, topL, height, catalogRooms);
    const bedroom = makeRoom('bedroom', 'bedroom', livingW + WALL_T + kitchenW + WALL_T, 0, bedroomW, topL, height, catalogRooms);

    const hallway = makeRoom('hallway', 'hallway', 0, topL + WALL_T, hallW, botL, height, catalogRooms);
    const bath = makeRoom('bathroom', 'bathroom', hallW + WALL_T, topL + WALL_T, bathW, botL, height, catalogRooms);

    addWindow(living, 'top', height, rng, false);
    addWindow(kitchen, 'top', height, rng, false);
    addWindow(bedroom, 'top', height, rng, false);

    connectRooms(hallway, living, rng);
    connectRooms(hallway, kitchen, rng);
    connectRooms(hallway, bedroom, rng) || connectRooms(kitchen, bedroom, rng);
    connectRooms(hallway, bath, rng);

    rooms.push(living, kitchen, bedroom, hallway, bath);
  } else {
    // 1-комнатная квартира
    const livingW = randInt(rng, 380, 440);
    const kitchenW = randInt(rng, 320, 360);
    const totalW = livingW + WALL_T + kitchenW;
    const bathW = 210;
    const hallW = totalW - bathW - WALL_T;

    const living = makeRoom('living', 'living', 0, 0, livingW, topL, height, catalogRooms);
    const kitchen = makeRoom('kitchen', 'kitchen', livingW + WALL_T, 0, kitchenW, topL, height, catalogRooms);
    const hallway = makeRoom('hallway', 'hallway', 0, topL + WALL_T, hallW, botL, height, catalogRooms);
    const bath = makeRoom('bathroom', 'bathroom', hallW + WALL_T, topL + WALL_T, bathW, botL, height, catalogRooms);

    addWindow(living, 'top', height, rng, false);
    addWindow(kitchen, 'top', height, rng, false);

    connectRooms(hallway, living, rng);
    connectRooms(hallway, kitchen, rng) || connectRooms(living, kitchen, rng);
    connectRooms(hallway, bath, rng);

    rooms.push(living, kitchen, hallway, bath);
  }

  const flipY = slotCode === 'S';
  mirrorApartmentRooms(rooms, swapSides, flipY);
  return rooms;
}

// Расставляет мебель во всех комнатах квартиры с учётом дверных проёмов.
function furnishApartment(rooms, catalogData, rng, shuffle = false) {
  let nextId = 1;
  const walls = ['top', 'right', 'bottom', 'left'];
  for (const room of rooms) {
    if (room.isCommon) continue;
    const roomMeta = catalogData.rooms.find((r) => r.id === room.type);
    if (!roomMeta || !roomMeta.base) continue;
    let set = roomMeta.base.map((entry) => ({
      ...entry,
      wall: shuffle && entry.wall !== 'center' && rng() < 0.65 ? pick(rng, walls) : entry.wall,
      t: shuffle
        ? Number((rng()).toFixed(2))
        : (entry.t !== undefined ? Math.min(1, Math.max(0, entry.t + (rng() - 0.5) * 0.14)) : undefined),
    }));
    if (shuffle) {
      // Перемешиваем порядок расстановки для новых комбинаций
      set = [...set].sort(() => rng() - 0.5);
    }
    const { placed } = placeSet(set, catalogData.items, room, [], nextId);
    room.items = placed;
    nextId += placed.length + 1;
  }
}

// Случайным образом переставляет мебель в существующей квартире (не перекрывая двери).
export function shuffleApartmentFurniture(apartment, catalogData, seed = Date.now()) {
  const rng = createRng(seed >>> 0);
  furnishApartment(apartment.rooms, catalogData, rng, true);
}

// Открывает/закрывает конкретную дверь (обновляет обе стороны проёма).
export function toggleDoor(apartment, doorId) {
  let nextState = null;
  for (const rm of apartment.rooms) {
    for (const d of rm.doors || []) {
      if (d.doorId === doorId) {
        if (nextState === null) nextState = d.open === false;
        d.open = nextState;
      }
    }
  }
  return nextState;
}

export function setAllDoors(apartment, open) {
  for (const rm of apartment.rooms) {
    for (const d of rm.doors || []) d.open = open;
  }
}

// Присоединяет к прихожей современный межквартирный холл этажа, лифт и просторную двухмаршевую лестницу с площадкой.
function attachFloorLobby(rooms, height, slotCode, floor) {
  const hall = rooms.find((r) => r.type === 'hallway');
  if (!hall) return [];
  const onTop = slotCode.includes('S'); // у южных квартир прихожая сверху (y = 0)
  const lobbyW = 660;
  const lobbyL = 260;
  const lobbyX = Math.max(0, Math.round(hall.x + hall.width / 2 - lobbyW / 2));
  const lobbyY = onTop ? -(lobbyL + WALL_T) : (hall.y + hall.length + WALL_T);

  const lobby = {
    id: 'floor-lobby',
    type: 'lobby',
    isCommon: true,
    floor,
    name: { ru: `Холл ${floor} этажа`, uz: `${floor}-qavat xolli` },
    x: lobbyX,
    y: lobbyY,
    width: lobbyW,
    length: lobbyL,
    height,
    style: { floor: [0.85, 0.84, 0.81], wall: [0.28, 0.25, 0.22], tile: 60 },
    windows: [],
    doors: [],
    items: [],
  };

  // Входная дверь между прихожей и холлом этажа
  const doorId = `d-${nextDoorUid++}`;
  const doorOffsetHall = Math.max(10, Math.round(hall.width / 2 - DOOR_W / 2));
  const worldDoorX = hall.x + doorOffsetHall;
  hall.doors.push({
    doorId, side: onTop ? 'top' : 'bottom', offset: doorOffsetHall, width: DOOR_W, height: DOOR_H, to: lobby.id, open: true, entrance: true,
  });
  lobby.doors.push({
    doorId, side: onTop ? 'bottom' : 'top', offset: worldDoorX - lobby.x, width: DOOR_W, height: DOOR_H, to: hall.id, open: true, entrance: true,
  });

  // Лифт (слева от холла — выход из лифта ведёт строго в холл!)
  const elevW = 190;
  const elevL = 190;
  const elevator = {
    id: 'floor-elevator',
    type: 'elevator',
    isCommon: true,
    floor,
    name: { ru: 'Лифт', uz: 'Lift' },
    x: lobbyX - elevW - WALL_T,
    y: lobbyY + Math.round((lobbyL - elevL) / 2),
    width: elevW,
    length: elevL,
    height,
    style: { floor: [0.35, 0.37, 0.4], wall: [0.72, 0.74, 0.78], tile: 45 },
    windows: [],
    doors: [],
    items: [],
  };
  const elevDoorId = `d-${nextDoorUid++}`;
  lobby.doors.push({
    doorId: elevDoorId, side: 'left', offset: Math.round((lobbyL - 100) / 2), width: 100, height: DOOR_H, to: elevator.id, open: true,
  });
  elevator.doors.push({
    doorId: elevDoorId, side: 'right', offset: Math.round((elevL - 100) / 2), width: 100, height: DOOR_H, to: lobby.id, open: true,
  });

  // Двухмаршевая лестничная клетка (справа от холла): площадка входа + марши + межэтажная площадка с окном
  const stairsW = 360;
  const stairsL = lobbyL;
  const stairs = {
    id: 'floor-stairs',
    type: 'stairs',
    isCommon: true,
    floor,
    name: { ru: 'Лестница', uz: 'Zina' },
    x: lobbyX + lobbyW + WALL_T,
    y: lobbyY,
    width: stairsW,
    length: stairsL,
    height,
    style: { floor: [0.78, 0.77, 0.74], wall: [0.88, 0.86, 0.82], tile: 50 },
    windows: floor >= 1 ? [{ side: 'right', offset: 60, width: 140, height: 150, sill: 85 }] : [],
    doors: [],
    items: [],
  };
  const stairsDoorId = `d-${nextDoorUid++}`;
  lobby.doors.push({
    doorId: stairsDoorId, side: 'right', offset: Math.round((lobbyL - 100) / 2), width: 100, height: DOOR_H, to: stairs.id, open: true,
  });
  stairs.doors.push({
    doorId: stairsDoorId, side: 'left', offset: Math.round((stairsL - 100) / 2), width: 100, height: DOOR_H, to: lobby.id, open: true,
  });

  return [lobby, elevator, stairs];
}

// Генерирует подземный паркинг (-1 этаж, floor = 0): Лифт → Лифтовой холл → Подземный паркинг + Лестница.
export function generateParkingLevel() {
  const height = 320;
  const parkW = 1360;
  const parkL = 820;
  const lobbyW = 660;
  const lobbyL = 260;
  const lobbyX = Math.round((parkW - lobbyW) / 2);
  const lobbyY = parkL + WALL_T;

  const parking = {
    id: 'parking-hall',
    type: 'parking',
    floor: 0,
    name: { ru: 'Подземный паркинг (-1)', uz: 'Yer osti avtoturargohi (-1)' },
    x: 0,
    y: 0,
    width: parkW,
    length: parkL,
    height,
    style: { floor: [0.28, 0.3, 0.33], wall: [0.74, 0.75, 0.77], tile: 100 },
    windows: [],
    doors: [],
    items: [],
  };

  const lobby = {
    id: 'floor-lobby',
    type: 'lobby',
    isCommon: true,
    floor: 0,
    name: { ru: 'Холл паркинга (-1)', uz: 'Avtoturargoh xolli (-1)' },
    x: lobbyX,
    y: lobbyY,
    width: lobbyW,
    length: lobbyL,
    height,
    style: { floor: [0.85, 0.84, 0.81], wall: [0.28, 0.25, 0.22], tile: 60 },
    windows: [],
    doors: [],
    items: [],
  };

  // Широкий проём из холла паркинга в зону парковки
  const pDoorId = `d-${nextDoorUid++}`;
  const doorW = 140;
  const hallOff = Math.round((lobbyW - doorW) / 2);
  parking.doors.push({
    doorId: pDoorId, side: 'bottom', offset: lobbyX + hallOff, width: doorW, height: 230, to: lobby.id, open: true, entrance: true,
  });
  lobby.doors.push({
    doorId: pDoorId, side: 'top', offset: hallOff, width: doorW, height: 230, to: parking.id, open: true, entrance: true,
  });

  // Лифт (выход строго в холл паркинга!)
  const elevW = 190;
  const elevL = 190;
  const elevator = {
    id: 'floor-elevator',
    type: 'elevator',
    isCommon: true,
    floor: 0,
    name: { ru: 'Лифт', uz: 'Lift' },
    x: lobbyX - elevW - WALL_T,
    y: lobbyY + Math.round((lobbyL - elevL) / 2),
    width: elevW,
    length: elevL,
    height,
    style: { floor: [0.35, 0.37, 0.4], wall: [0.72, 0.74, 0.78], tile: 45 },
    windows: [],
    doors: [],
    items: [],
  };
  const elevDoorId = `d-${nextDoorUid++}`;
  lobby.doors.push({
    doorId: elevDoorId, side: 'left', offset: Math.round((lobbyL - 100) / 2), width: 100, height: DOOR_H, to: elevator.id, open: true,
  });
  elevator.doors.push({
    doorId: elevDoorId, side: 'right', offset: Math.round((elevL - 100) / 2), width: 100, height: DOOR_H, to: lobby.id, open: true,
  });

  // Лестница из паркинга на 1 этаж
  const stairsW = 360;
  const stairsL = lobbyL;
  const stairs = {
    id: 'floor-stairs',
    type: 'stairs',
    isCommon: true,
    floor: 0,
    name: { ru: 'Лестница', uz: 'Zina' },
    x: lobbyX + lobbyW + WALL_T,
    y: lobbyY,
    width: stairsW,
    length: stairsL,
    height,
    style: { floor: [0.78, 0.77, 0.74], wall: [0.88, 0.86, 0.82], tile: 50 },
    windows: [],
    doors: [],
    items: [],
  };
  const stairsDoorId = `d-${nextDoorUid++}`;
  lobby.doors.push({
    doorId: stairsDoorId, side: 'right', offset: Math.round((lobbyL - 100) / 2), width: 100, height: DOOR_H, to: stairs.id, open: true,
  });
  stairs.doors.push({
    doorId: stairsDoorId, side: 'left', offset: Math.round((stairsL - 100) / 2), width: 100, height: DOOR_H, to: lobby.id, open: true,
  });

  return {
    id: 'PARKING-B1',
    number: 'P1',
    floor: 0,
    slotIndex: 0,
    slotCode: 'P',
    corner: false,
    isParking: true,
    positionLabel: { ru: 'Подземный паркинг', uz: 'Yer osti avtoturargohi' },
    roomCount: 0,
    height,
    areaSqm: Math.round((parkW * parkL) / 1000) / 10,
    width: parkW,
    length: parkL,
    priceUsd: 25000,
    status: 'available',
    rooms: [parking, lobby, elevator, stairs],
  };
}

// Генерирует одну квартиру по этажу, слоту и дополнительному seed-сдвигу.
export function generateApartment(floor, slot, catalogData, extraSeed = 0) {
  const seed = (floor * 1009 + slot.index * 137 + extraSeed * 7919 + 424242) >>> 0;
  const rng = createRng(seed);

  const height = floor === 1 ? 350 : floor >= 15 ? 330 : 300;
  // Угловые — 2 или 3 комнаты; внутренние — 1 или 2 комнаты
  const roomCount = slot.corner
    ? (floor >= 13 || rng() < 0.55 ? 3 : 2)
    : (rng() < 0.55 ? 1 : 2);

  const rooms = slot.corner
    ? buildCornerLayout(roomCount, height, rng, catalogData.rooms, slot.code)
    : buildInnerLayout(roomCount, height, rng, catalogData.rooms, slot.code);

  // Сначала вычисляем площадь только жилых/частных помещений квартиры
  const bounds = apartmentBounds({ rooms });

  // Присоединяем современный холл этажа, лифт и лестницу, затем расставляем мебель
  const commonRooms = attachFloorLobby(rooms, height, slot.code, floor);
  const allRooms = [...rooms, ...commonRooms];
  furnishApartment(allRooms, catalogData, rng);

  const unitNumber = (floor - 1) * FLOOR_SLOTS.length + slot.index + 1;

  // Элитная цена за м² зависит от этажа и видовых характеристик (угловая дороже)
  const pricePerSqm = 2100 + floor * 45 + (slot.corner ? 220 : 0);
  const priceUsd = Math.round((bounds.areaSqm * pricePerSqm) / 500) * 500;
  const status = rng() < 0.22 ? 'reserved' : 'available';

  return {
    id: `F${floor}-U${slot.index + 1}`,
    number: unitNumber,
    floor,
    slotIndex: slot.index,
    slotCode: slot.code,
    corner: slot.corner,
    exterior: slot.exterior,
    positionLabel: slot.label,
    roomCount,
    height,
    areaSqm: bounds.areaSqm,
    width: bounds.width,
    length: bounds.length,
    priceUsd,
    status,
    seed,
    rooms: allRooms,
  };
}

// Собирает единую связанную 3D-сцену ВСЕГО ЭТАЖА: все 6 квартир этажа (3 северные + 3 южные),
// объединённые просторным современным центральным коридором-холлом с лифтом (слева) и двухмаршевой лестницей (справа).
export function composeFloorScene(floor, units) {
  const height = units[0]?.height || 300;
  const corridorL = 280;

  // Вычисляем габариты северного ряда (NW=0, N=1, NE=2) и южного ряда (SW=3, S=4, SE=5)
  const northUnits = [units[0], units[1], units[2]];
  const southUnits = [units[3], units[4], units[5]];
  const maxNorthLen = Math.max(...northUnits.map((u) => u.length));

  const nx = [0, northUnits[0].width + WALL_T, northUnits[0].width + WALL_T + northUnits[1].width + WALL_T];
  const northTotalW = nx[2] + northUnits[2].width;

  const sx = [0, southUnits[0].width + WALL_T, southUnits[0].width + WALL_T + southUnits[1].width + WALL_T];
  const southTotalW = sx[2] + southUnits[2].width;

  const corridorW = Math.max(northTotalW, southTotalW);
  const corridorY = maxNorthLen + WALL_T;
  const southY = corridorY + corridorL + WALL_T;

  const lobby = {
    id: 'floor-lobby',
    type: 'lobby',
    isCommon: true,
    floor,
    name: { ru: `Холл ${floor} этажа`, uz: `${floor}-qavat xolli` },
    x: 0,
    y: corridorY,
    width: corridorW,
    length: corridorL,
    height,
    style: { floor: [0.85, 0.84, 0.81], wall: [0.28, 0.25, 0.22], tile: 60 },
    windows: [],
    doors: [],
    items: [],
  };

  const allRooms = [];

  // Размещаем все 6 квартир вокруг центрального холла этажа
  units.forEach((u, idx) => {
    const isSouth = idx >= 3;
    const dx = isSouth ? sx[idx - 3] : nx[idx];
    const dy = isSouth ? southY : (maxNorthLen - u.length);
    const prefix = `u${idx}-`;
    const privRooms = u.rooms.filter((r) => !r.isCommon);

    for (const r of privRooms) {
      const clonedDoors = (r.doors || [])
        .filter((d) => !d.entrance)
        .map((d) => ({ ...d, to: d.to ? `${prefix}${d.to}` : d.to }));

      const roomCopy = {
        ...r,
        id: `${prefix}${r.id}`,
        origRoomId: r.id,
        unitSlotIndex: u.slotIndex,
        unitNumber: u.number,
        x: r.x + dx,
        y: r.y + dy,
        doors: clonedDoors,
        items: r.items, // общая ссылка на массив мебели квартиры — изменения видны сразу
      };

      // Подключаем прихожую каждой из 6 квартир входной дверью к общему холлу этажа
      if (r.type === 'hallway') {
        const entDoorId = `fd-${floor}-${idx}`;
        const doorW = Math.min(96, Math.max(80, roomCopy.width - 24));
        const offHall = Math.round((roomCopy.width - doorW) / 2);
        const worldDoorX = roomCopy.x + offHall;
        roomCopy.doors.push({
          doorId: entDoorId,
          side: isSouth ? 'top' : 'bottom',
          offset: offHall,
          width: doorW,
          height: DOOR_H,
          to: lobby.id,
          open: true,
          entrance: true,
          unitNumber: u.number,
        });
        lobby.doors.push({
          doorId: entDoorId,
          side: isSouth ? 'bottom' : 'top',
          offset: worldDoorX - lobby.x,
          width: doorW,
          height: DOOR_H,
          to: roomCopy.id,
          open: true,
          entrance: true,
          unitNumber: u.number,
        });
      }
      allRooms.push(roomCopy);
    }
  });

  // Лифт на западном (левом) торце центрального коридора
  const elevW = 200;
  const elevL = 200;
  const elevator = {
    id: 'floor-elevator',
    type: 'elevator',
    isCommon: true,
    floor,
    name: { ru: 'Лифт', uz: 'Lift' },
    x: -elevW - WALL_T,
    y: corridorY + Math.round((corridorL - elevL) / 2),
    width: elevW,
    length: elevL,
    height,
    style: { floor: [0.35, 0.37, 0.4], wall: [0.72, 0.74, 0.78], tile: 45 },
    windows: [],
    doors: [],
    items: [],
  };
  const elevDoorId = `fd-${floor}-elev`;
  lobby.doors.push({
    doorId: elevDoorId, side: 'left', offset: Math.round((corridorL - 120) / 2), width: 120, height: DOOR_H, to: elevator.id, open: true,
  });
  elevator.doors.push({
    doorId: elevDoorId, side: 'right', offset: Math.round((elevL - 120) / 2), width: 120, height: DOOR_H, to: lobby.id, open: true,
  });

  // Двухмаршевая лестница с окном на восточном (правом) торце центрального коридора
  const stairsW = 360;
  const stairsL = corridorL;
  const stairs = {
    id: 'floor-stairs',
    type: 'stairs',
    isCommon: true,
    floor,
    name: { ru: 'Лестница', uz: 'Zina' },
    x: corridorW + WALL_T,
    y: corridorY,
    width: stairsW,
    length: stairsL,
    height,
    style: { floor: [0.78, 0.77, 0.74], wall: [0.88, 0.86, 0.82], tile: 50 },
    windows: [{ side: 'right', offset: 70, width: 140, height: 150, sill: 85 }],
    doors: [],
    items: [],
  };
  const stairsDoorId = `fd-${floor}-stairs`;
  lobby.doors.push({
    doorId: stairsDoorId, side: 'right', offset: Math.round((corridorL - 120) / 2), width: 120, height: DOOR_H, to: stairs.id, open: true,
  });
  stairs.doors.push({
    doorId: stairsDoorId, side: 'left', offset: Math.round((stairsL - 120) / 2), width: 120, height: DOOR_H, to: lobby.id, open: true,
  });

  allRooms.push(lobby, elevator, stairs);
  const maxTotalY = southY + Math.max(...southUnits.map((u) => u.length));

  return {
    id: `FLOOR-${floor}`,
    isFloorScene: true,
    floor,
    height,
    width: corridorW,
    length: maxTotalY,
    rooms: allRooms,
  };
}

// Генерирует всё 16-этажное здание + подземный паркинг (-1 этаж).
export function generateBuilding(catalogData, { floors = 16, extraSeed = 0 } = {}) {
  const buildingFloors = [];
  for (let f = 1; f <= floors; f++) {
    const units = FLOOR_SLOTS.map((slot) => generateApartment(f, slot, catalogData, extraSeed));
    buildingFloors.push({ floor: f, units, floorScene: composeFloorScene(f, units) });
  }
  return {
    name: { ru: 'ЖК «Горизонт Палас»', uz: '«Horizont Palace» TJM' },
    floorsCount: floors,
    parking: generateParkingLevel(),
    floors: buildingFloors,
  };
}
