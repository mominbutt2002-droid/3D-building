import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eyeLevel, gazePitch } from '../public/js/scene3d.js';

test('уровень глаз зависит от роста и не выше потолка', () => {
  assert.equal(eyeLevel(170, 270), 159);
  assert.equal(eyeLevel(190, 270), 178);
  assert.equal(eyeLevel(150, 270), 140);
  assert.equal(eyeLevel(230, 220), 212); // выше потолка — камера под потолком
});

test('высокий человек смотрит вниз сильнее, наклон в разумных пределах', () => {
  const short = gazePitch(eyeLevel(150, 270), 300);
  const tall = gazePitch(eyeLevel(195, 270), 300);
  assert.ok(tall < short && short < 0);
  assert.ok(gazePitch(250, 10) >= -0.45);
  assert.equal(gazePitch(60, 300), 0); // глаза ниже 90 см — взгляд не вверх, а прямо
});
