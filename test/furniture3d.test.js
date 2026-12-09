import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { furnitureBoxes, roomBoxes } from '../public/js/furniture3d.js';
import { rectOf } from '../public/js/geometry.js';

const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8')).items;
const EPS = 1e-9;

function assertInside(item) {
  const r = rectOf(item);
  const boxes = furnitureBoxes(item);
  assert.ok(boxes.length > 0, `${item.catalogId}: нет деталей`);
  for (const b of boxes) {
    assert.ok(b.x0 >= r.x - EPS && b.x1 <= r.x + r.w + EPS, `${item.catalogId} rot ${item.rot}: X вне габарита`);
    assert.ok(b.z0 >= r.y - EPS && b.z1 <= r.y + r.l + EPS, `${item.catalogId} rot ${item.rot}: Z вне габарита`);
    assert.ok(b.y0 >= -EPS && b.y1 <= item.h + EPS, `${item.catalogId}: выше своей высоты`);
    assert.ok(b.x1 > b.x0 && b.y1 > b.y0 && b.z1 > b.z0, `${item.catalogId}: пустая деталь`);
  }
  // модель занимает весь габарит по ширине и длине
  const minX = Math.min(...boxes.map((b) => b.x0));
  const maxX = Math.max(...boxes.map((b) => b.x1));
  const minZ = Math.min(...boxes.map((b) => b.z0));
  const maxZ = Math.max(...boxes.map((b) => b.z1));
  assert.ok(Math.abs(minX - r.x) < 1e-6 && Math.abs(maxX - (r.x + r.w)) < 1e-6, `${item.catalogId} rot ${item.rot}: не на всю ширину`);
  assert.ok(Math.abs(minZ - r.y) < 1e-6 && Math.abs(maxZ - (r.y + r.l)) < 1e-6, `${item.catalogId} rot ${item.rot}: не на всю длину`);
}

test('3D-модели каталога лежат строго в габаритах предмета (оба поворота)', () => {
  for (const c of catalog) {
    for (const rot of [0, 90, 180, 270]) {
      assertInside({ id: 1, catalogId: c.id, w: c.w, l: c.l, h: c.h, x: 37, y: 52, rot });
    }
  }
});

test('3D-модели не вылезают из габарита и при крошечных размерах', () => {
  for (const c of catalog) {
    for (const rot of [0, 90, 180, 270]) {
      const boxes = furnitureBoxes({ id: 1, catalogId: c.id, w: 3, l: 2, h: 1, x: 0, y: 0, rot });
      const r = rectOf({ w: 3, l: 2, x: 0, y: 0, rot });
      for (const b of boxes) {
        assert.ok(b.x0 >= -EPS && b.x1 <= r.w + EPS && b.z0 >= -EPS && b.z1 <= r.l + EPS && b.y1 <= 1 + EPS, c.id);
      }
    }
  }
});

test('неизвестный предмет — простая коробка; ошибочный — красноватый', () => {
  const item = { id: 1, catalogId: 'unknown', w: 50, l: 40, h: 30, x: 10, y: 20, rot: 0 };
  const [box] = furnitureBoxes(item);
  assert.deepEqual([box.x0, box.y0, box.z0, box.x1, box.y1, box.z1], [10, 0, 20, 60, 30, 60]);
  const [bad] = furnitureBoxes(item, { bad: true });
  assert.ok(bad.color[0] > bad.color[1] && bad.color[0] > bad.color[2]);
});

test('стены комнаты стоят снаружи пола комнаты', () => {
  const rb = roomBoxes({ width: 400, length: 350, height: 270 });
  assert.equal(rb.walls.left[0].x1, 0);
  assert.equal(rb.walls.right[0].x0, 400);
  assert.equal(rb.walls.top[0].z1, 0);
  assert.equal(rb.walls.bottom[0].z0, 350);
  assert.equal(rb.ceiling[0].y0, 270);
});

test('лицевая сторона в 3D смотрит туда же, куда метка на плане', () => {
  // спинка дивана (v = 0) — самая высокая деталь у задней стороны
  const sofa = (rot) => ({ id: 1, catalogId: 'sofa', w: 200, l: 90, h: 85, x: 100, y: 100, rot });
  const back = (rot) => furnitureBoxes(sofa(rot)).find((b) => b.y1 === 85 && b.x1 - b.x0 > 0 && (b.x1 - b.x0 >= 100 || b.z1 - b.z0 >= 100));
  // 0°: перед вниз плана (+Z) → спинка у z = 100
  assert.equal(back(0).z0, 100);
  // 90°: перед влево (−X) → спинка справа, у x = 100 + 90
  assert.equal(back(90).x1, 190);
  // 180°: перед вверх (−Z) → спинка снизу, у z = 100 + 90
  assert.equal(back(180).z1, 190);
  // 270°: перед вправо (+X) → спинка слева, у x = 100
  assert.equal(back(270).x0, 100);
});

test('выбранный предмет подсвечивается, ошибка важнее выбора', () => {
  const item = { id: 1, catalogId: 'unknown', w: 50, l: 40, h: 30, x: 0, y: 0, rot: 0 };
  const [plain] = furnitureBoxes(item);
  const [sel] = furnitureBoxes(item, { selected: true });
  const [both] = furnitureBoxes(item, { selected: true, bad: true });
  assert.ok(sel.color[2] > plain.color[2]);
  assert.deepEqual(both.color, furnitureBoxes(item, { bad: true })[0].color);
});
