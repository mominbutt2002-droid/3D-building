import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateBuilding, shuffleApartmentFurniture, toggleDoor, setAllDoors } from '../public/js/building.js';
import { checkItem, canWalkApartment, roomAt } from '../public/js/geometry.js';
import { apartmentBoxes, buildingBoxes } from '../public/js/furniture3d.js';

const catalogData = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));

test('16-этажное здание: 16 этажей, 1–3 комнаты в каждой квартире и расстановка мебели', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  assert.equal(bld.floorsCount, 16);
  assert.equal(bld.floors.length, 16);

  for (const fl of bld.floors) {
    assert.equal(fl.units.length, 6);
    for (const apt of fl.units) {
      assert.ok(apt.roomCount >= 1 && apt.roomCount <= 3, `roomCount=${apt.roomCount}`);
      assert.ok(apt.areaSqm > 35, `areaSqm=${apt.areaSqm}`);
      let totalItems = 0;
      for (const rm of apt.rooms) {
        totalItems += (rm.items || []).length;
        for (const it of rm.items || []) {
          const problems = checkItem(it, rm, rm.items);
          assert.equal(problems.length, 0, `${apt.id}/${rm.id}/${it.catalogId}: ${JSON.stringify(problems)}`);
        }
      }
      assert.ok(totalItems >= 8, `expected furniture in ${apt.id}, got ${totalItems}`);
    }
  }
});

test('угловые квартиры отличаются от рядовых окнами на две стороны света', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  const fl = bld.floors[7]; // 8-й этаж
  const corner = fl.units.find((u) => u.corner);
  const inner = fl.units.find((u) => !u.corner);

  const cornerSides = new Set(corner.rooms.filter((r) => !r.isCommon).flatMap((r) => (r.windows || []).map((w) => w.side)));
  const innerSides = new Set(inner.rooms.filter((r) => !r.isCommon).flatMap((r) => (r.windows || []).map((w) => w.side)));

  assert.equal(cornerSides.size, 2, `угловая должна иметь окна на 2 стены, получено: ${[...cornerSides]}`);
  assert.equal(innerSides.size, 1, `рядовая должна иметь окна на 1 стену, получено: ${[...innerSides]}`);
});

test('все комнаты в каждой квартире связаны дверными проёмами (достижимость из прихожей)', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  for (const fl of bld.floors) {
    for (const apt of fl.units) {
      const hall = apt.rooms.find((r) => r.type === 'hallway');
      assert.ok(hall, `нет прихожей в ${apt.id}`);
      const visited = new Set([hall.id]);
      const queue = [hall];
      while (queue.length) {
        const cur = queue.shift();
        for (const d of cur.doors || []) {
          if (d.to && !visited.has(d.to)) {
            visited.add(d.to);
            const next = apt.rooms.find((r) => r.id === d.to);
            if (next) queue.push(next);
          }
        }
      }
      assert.equal(visited.size, apt.rooms.length, `не все комнаты достижимы в ${apt.id}`);
    }
  }
});

test('canWalkApartment: проход через дверь разрешён, сквозь стену запрещён', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  const apt = bld.floors[4].units[0];
  const hall = apt.rooms.find((r) => r.type === 'hallway');
  const door = hall.doors[0];
  assert.ok(door);

  // Точка прямо в центре дверного проёма
  let dx;
  let dz;
  if (door.side === 'top' || door.side === 'bottom') {
    dx = hall.x + door.offset + door.width / 2;
    dz = door.side === 'top' ? hall.y : hall.y + hall.length;
  } else {
    dx = door.side === 'left' ? hall.x : hall.x + hall.width;
    dz = hall.y + door.offset + door.width / 2;
  }
  assert.equal(canWalkApartment(apt, dx, dz, 22, true), true);
  // Точка за пределами квартиры запрещена
  assert.equal(canWalkApartment(apt, -100, -100, 22, true), false);
  // roomAt определяет комнату в её центре
  const found = roomAt(apt, hall.x + hall.width / 2, hall.y + hall.length / 2);
  assert.equal(found?.id, hall.id);
});

test('3D-геометрия квартиры и 16-этажного здания строится без ошибок', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  const apt = bld.floors[0].units[0];
  const ab = apartmentBoxes(apt);
  assert.ok(ab.static.length > 50);
  assert.ok(ab.ceiling.length === apt.rooms.length);

  const tb = buildingBoxes(bld, 8, 0);
  assert.ok(tb.length > 100);
});

test('двери открываются/закрываются, перестановка мебели не перекрывает проходы, холл/лифт/лестница доступны', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  const apt = bld.floors[7].units[0];
  const hall = apt.rooms.find((r) => r.type === 'hallway');
  const door = hall.doors[0];
  assert.ok(door?.doorId);

  let dx;
  let dz;
  if (door.side === 'top' || door.side === 'bottom') {
    dx = hall.x + door.offset + door.width / 2;
    dz = door.side === 'top' ? hall.y : hall.y + hall.length;
  } else {
    dx = door.side === 'left' ? hall.x : hall.x + hall.width;
    dz = hall.y + door.offset + door.width / 2;
  }

  // Открытая дверь пропускает, закрытая блокирует
  assert.equal(canWalkApartment(apt, dx, dz, 18, true), true);
  toggleDoor(apt, door.doorId);
  assert.equal(canWalkApartment(apt, dx, dz, 18, true), false);
  setAllDoors(apt, true);
  assert.equal(canWalkApartment(apt, dx, dz, 18, true), true);

  // Случайная перестановка мебели не создаёт пересечений
  shuffleApartmentFurniture(apt, catalogData, 999);
  for (const rm of apt.rooms) {
    for (const it of rm.items || []) {
      assert.equal(checkItem(it, rm, rm.items).length, 0);
    }
  }

  // Наличие холла этажа, лифта и лестницы + материалы (паркет, кафель, обои, мрамор)
  assert.ok(apt.rooms.some((r) => r.type === 'lobby'));
  assert.ok(apt.rooms.some((r) => r.type === 'elevator'));
  assert.ok(apt.rooms.some((r) => r.type === 'stairs'));
  const ab = apartmentBoxes(apt);
  const mats = new Set(ab.static.map((b) => b.mat).filter(Boolean));
  assert.ok(mats.has(1) && mats.has(2) && mats.has(3) && mats.has(4), `mats=${[...mats]}`);
});

test('лифт всегда выводит сначала в холл (а не в комнату), включая подземный паркинг (-1)', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  assert.ok(bld.parking, 'должен быть подземный паркинг');
  const pb = apartmentBoxes(bld.parking);
  assert.ok(pb.static.length > 40, '3D-геометрия паркинга (машины, колонны, разметка)');

  const allScenes = [bld.parking, ...bld.floors.flatMap((f) => f.units)];
  for (const scene of allScenes) {
    const elev = scene.rooms.find((r) => r.type === 'elevator');
    const lobby = scene.rooms.find((r) => r.type === 'lobby');
    assert.ok(elev && lobby, `нет лифта или холла в ${scene.id}`);

    // Стартуем в кабине лифта (как в arriveOnFloor('elevator')) и шагаем вперёд (+X)
    let x = elev.x + Math.round(elev.width * 0.55);
    const z = elev.y + Math.round(elev.length / 2);
    assert.equal(roomAt(scene, x, z)?.type, 'elevator');

    let firstOutsideRoom = null;
    for (let step = 0; step < 30; step++) {
      x += 10;
      assert.equal(canWalkApartment(scene, x, z, 18, true), true, `застрял при выходе из лифта в ${scene.id} на x=${x}`);
      const cur = roomAt(scene, x, z);
      if (cur && cur.type !== 'elevator') {
        firstOutsideRoom = cur.type;
        break;
      }
    }
    assert.equal(firstOutsideRoom, 'lobby', `из лифта в ${scene.id} попали в ${firstOutsideRoom} вместо lobby`);

    // Проверяем, что из холла есть прямой открытый проход в прихожую квартиры (или паркинг)
    const entDoor = lobby.doors.find((d) => d.entrance);
    assert.ok(entDoor, `нет входной двери из холла в ${scene.id}`);
    const targetType = scene.isParking ? 'parking' : 'hallway';
    const targetRoom = scene.rooms.find((r) => r.id === entDoor.to);
    assert.equal(targetRoom?.type, targetType);
  }
});

test('лестница имеет площадку, не выбрасывает в комнату и позволяет свободно войти/выйти из холла', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  const allScenes = [bld.parking, ...bld.floors.flatMap((f) => f.units)];

  for (const scene of allScenes) {
    const st = scene.rooms.find((r) => r.type === 'stairs');
    assert.ok(st, `нет лестницы в ${scene.id}`);
    assert.ok(st.width >= 350, 'достаточная ширина для ступеней и межэтажной площадки');

    // Точка прибытия на лестничную площадку (arriveOnFloor('stairs'))
    const arrivalX = st.x + 55;
    const arrivalZ = st.y + Math.round(st.length / 2);
    assert.equal(roomAt(scene, arrivalX, arrivalZ)?.type, 'stairs');
    assert.equal(canWalkApartment(scene, arrivalX, arrivalZ, 18, true), true);

    // Идём из лестницы влево (-X) в холл, а затем обратно (+X) на лестницу
    let x = arrivalX;
    let enteredLobby = false;
    for (let i = 0; i < 20; i++) {
      x -= 10;
      assert.equal(canWalkApartment(scene, x, arrivalZ, 18, true), true, `блок при выходе с лестницы в холл (${scene.id})`);
      if (roomAt(scene, x, arrivalZ)?.type === 'lobby') {
        enteredLobby = true;
        break;
      }
    }
    assert.equal(enteredLobby, true, `не попали в холл с лестницы в ${scene.id}`);

    // Возвращаемся обратно из холла на лестницу
    for (let i = 0; i < 20; i++) {
      x += 10;
      assert.equal(canWalkApartment(scene, x, arrivalZ, 18, true), true, `нельзя вернуться из холла на лестницу (${scene.id})`);
    }
    assert.equal(roomAt(scene, x, arrivalZ)?.type, 'stairs');

    // Проход по маршу до межэтажной площадки (x = st.x + 245) свободен и остаётся внутри лестницы
    const upZ = st.y + 60;
    for (let sx = st.x + 55; sx <= st.x + 250; sx += 15) {
      assert.equal(canWalkApartment(scene, sx, upZ, 18, true), true, `блок на марше лестницы в ${scene.id}`);
      assert.equal(roomAt(scene, sx, upZ)?.type, 'stairs', `выпал в другую комнату на лестнице в ${scene.id}`);
    }
  }
});

test('единая сцена этажа (floorScene): все 6 квартир, лифт и лестница связаны через общий холл без наложений', () => {
  const bld = generateBuilding(catalogData, { floors: 16 });
  for (const fl of bld.floors) {
    const fs = fl.floorScene;
    assert.ok(fs && fs.rooms.length > 25, `нет полной сцены этажа ${fl.floor}`);

    // 1. Никакие две комнаты на всём этаже не пересекаются
    for (let i = 0; i < fs.rooms.length; i++) {
      const a = fs.rooms[i];
      for (let j = i + 1; j < fs.rooms.length; j++) {
        const b = fs.rooms[j];
        const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.length && b.y < a.y + a.length;
        assert.equal(overlap, false, `пересечение комнат ${a.id} и ${b.id} на этаже ${fl.floor}`);
      }
    }

    // 2. Из центрального холла этажа достижимы ВСЕ комнаты всех 6 квартир, лифт и лестница
    const lobby = fs.rooms.find((r) => r.id === 'floor-lobby');
    assert.ok(lobby);
    const visited = new Set([lobby.id]);
    const queue = [lobby];
    while (queue.length) {
      const cur = queue.shift();
      for (const d of cur.doors || []) {
        if (d.to && !visited.has(d.to)) {
          visited.add(d.to);
          const next = fs.rooms.find((r) => r.id === d.to);
          if (next) queue.push(next);
        }
      }
    }
    assert.equal(visited.size, fs.rooms.length, `не все помещения этажа ${fl.floor} связаны с общим холлом`);

    // 3. Физический проход пешком из лифта через весь холл этажа до лестницы и во все 6 квартир
    const elev = fs.rooms.find((r) => r.id === 'floor-elevator');
    const st = fs.rooms.find((r) => r.id === 'floor-stairs');
    const walkZ = lobby.y + Math.round(lobby.length / 2);
    for (let x = elev.x + 80; x <= st.x + 120; x += 20) {
      assert.equal(canWalkApartment(fs, x, walkZ, 18, true), true, `блок на сквозном проходе лифт->холл->лестница (эт.${fl.floor}, x=${x})`);
    }
    const entDoors = lobby.doors.filter((d) => d.entrance);
    assert.equal(entDoors.length, 6, `должно быть 6 входных дверей квартир в холле этажа ${fl.floor}`);
    for (const d of entDoors) {
      const doorX = lobby.x + d.offset + d.width / 2;
      const dirZ = d.side === 'top' ? -1 : 1;
      for (let step = 0; step <= 60; step += 10) {
        const z = (d.side === 'top' ? lobby.y + 30 : lobby.y + lobby.length - 30) + dirZ * step;
        assert.equal(canWalkApartment(fs, doorX, z, 18, true), true, `блок во входной двери квартиры ${d.to} на этаже ${fl.floor}`);
      }
    }
  }
});
