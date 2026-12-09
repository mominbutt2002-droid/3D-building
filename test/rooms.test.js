import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeSet, checkItem } from '../public/js/geometry.js';

const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));
const room = { width: 400, length: 350, height: 270 };

test('каталог: у каждого вида комнаты есть мебель, базовый набор ссылается на существующие предметы', () => {
  const roomIds = new Set(catalog.rooms.map((r) => r.id));
  for (const it of catalog.items) {
    assert.ok(it.rooms.length > 0, it.id);
    for (const r of it.rooms) assert.ok(roomIds.has(r), `${it.id}: ${r}`);
  }
  for (const r of catalog.rooms) {
    assert.ok(r.name.ru && r.name.uz, r.id);
    assert.ok(catalog.items.some((it) => it.rooms.includes(r.id)), `пустой список для ${r.id}`);
    for (const e of r.base) {
      const it = catalog.items.find((x) => x.id === e.id);
      assert.ok(it, `${r.id}: нет предмета ${e.id}`);
      assert.ok(it.rooms.includes(r.id), `${r.id}: ${e.id} не подходит этой комнате`);
    }
  }
});

test('базовый набор каждой комнаты помещается в комнату 4×3.5 м без ошибок', () => {
  for (const r of catalog.rooms) {
    const { placed, skipped } = placeSet(r.base, catalog.items, room);
    assert.equal(skipped.length, 0, `${r.id}: ${skipped.map((s) => s.catalogId)}`);
    assert.equal(placed.length, r.base.length);
    for (const it of placed) assert.deepEqual(checkItem(it, room, placed), [], `${r.id}/${it.catalogId}`);
    assert.equal(new Set(placed.map((p) => p.id)).size, placed.length);
  }
});

test('кухонный гарнитур стоит у верхней стены лицом в комнату', () => {
  const kitchen = catalog.rooms.find((r) => r.id === 'kitchen');
  const { placed } = placeSet(kitchen.base, catalog.items, room);
  for (const it of placed.filter((p) => ['fridge', 'sink-unit', 'stove'].includes(p.catalogId))) {
    assert.equal(it.y, 0, it.catalogId);
    assert.equal(it.rot, 0, it.catalogId);
  }
});

test('в маленькой комнате лишнее пропускается, а не ставится поверх', () => {
  const tiny = { width: 120, length: 110, height: 250 };
  const bedroom = catalog.rooms.find((r) => r.id === 'bedroom');
  const { placed, skipped } = placeSet(bedroom.base, catalog.items, tiny, [], 10);
  assert.ok(skipped.some((s) => s.catalogId === 'bed-double'));
  for (const it of placed) assert.deepEqual(checkItem(it, tiny, placed), []);
  placed.forEach((p, i) => assert.equal(p.id, 10 + i));
});
