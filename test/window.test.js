import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitWindow, windowAt, windowFrame, rotated, checkItem } from '../public/js/geometry.js';
import { roomBoxes, landscapeBoxes, lampBoxes, WALL_T } from '../public/js/furniture3d.js';

const room = { width: 400, length: 350, height: 270 };
const win = { side: 'bottom', offset: 140, width: 120, height: 140, sill: 85 };

test('поворот сразу на 180° и 270°', () => {
  const sofa = { id: 1, w: 200, l: 90, h: 85, x: 100, y: 100, rot: 0 };
  const r180 = rotated(sofa, room, 180);
  assert.deepEqual({ x: r180.x, y: r180.y, rot: r180.rot }, { x: 100, y: 100, rot: 180 });
  const r270 = rotated(sofa, room, 270);
  assert.deepEqual({ x: r270.x, y: r270.y, rot: r270.rot }, { x: 155, y: 45, rot: 270 });
  // 270° у стены — тоже прижимается к стене
  const corner = rotated({ ...sofa, x: 0, y: 0 }, room, 270);
  assert.deepEqual(checkItem(corner, room, [corner]), []);
  assert.equal(corner.x, 0);
});

test('окно подгоняется под размеры комнаты', () => {
  assert.deepEqual(fitWindow(win, room), win);
  const big = fitWindow({ side: 'left', offset: 999, width: 900, height: 400, sill: 200 }, room);
  assert.equal(big.width, 340);           // не шире стены (350) минус 10
  assert.equal(big.offset, 10);           // 999 обрезан до 350 − 340
  assert.ok(big.sill + big.height <= room.height - 5);
});

test('fitWindow держит окно в пределах стены', () => {
  const w = fitWindow({ side: 'top', offset: 380, width: 100, height: 100, sill: 80 }, room);
  assert.equal(w.offset + w.width, 400);
});

test('окно тянется мышью к ближайшей стене', () => {
  const right = windowAt({ x: 405, y: 120 }, win, room);
  assert.equal(right.side, 'right');
  assert.equal(right.offset, 60); // центр окна под курсором: 120 − 60
  const top = windowAt({ x: 50, y: -5 }, win, room);
  assert.deepEqual([top.side, top.offset], ['top', 0]);
});

test('рамка окна в 3D: центр, нормаль внутрь комнаты', () => {
  const f = windowFrame(win, room);
  assert.deepEqual(f.center, [200, 155, 350]);
  assert.deepEqual(f.normal, [0, 0, -1]);
  assert.deepEqual(windowFrame({ ...win, side: 'left' }, room).normal, [1, 0, 0]);
});

test('в стене с окном есть сквозной проём', () => {
  const boxes = roomBoxes(room, win).walls.bottom;
  // точка в середине проёма внутри толщины стены не занята стеной (рама — только тонкие планки)
  const inHole = (x, y) => boxes.some((b) => b.x0 < x && x < b.x1 && b.y0 < y && y < b.y1 && b.z0 < 355 && 355 < b.z1);
  assert.equal(inHole(170, 180), false);
  assert.equal(inHole(230, 120), false);
  assert.equal(inHole(100, 150), true);  // рядом с окном — стена
  assert.equal(inHole(170, 50), true);   // под подоконником — стена
  // другие стены без проёма
  assert.equal(roomBoxes(room, win).walls.top.length, 1);
});

test('ландшафт не залезает в дом, люстра — под потолком в центре', () => {
  for (const b of landscapeBoxes(room)) {
    const overlapsHouse = b.x0 < room.width + WALL_T && b.x1 > -WALL_T && b.z0 < room.length + WALL_T && b.z1 > -WALL_T && b.y1 > 0;
    assert.equal(overlapsHouse, false, JSON.stringify(b));
  }
  for (const b of lampBoxes(room)) {
    assert.ok(b.y1 <= room.height && b.y0 > room.height - 70);
    assert.ok(b.x0 > 150 && b.x1 < 250);
  }
});
