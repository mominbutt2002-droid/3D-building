// 3D-вид квартиры и 16-этажного здания на чистом WebGL: обзор дома, обзор квартиры и прогулка от первого лица.
import { furnitureBoxes, roomBoxes, lampBoxes, landscapeBoxes, apartmentBoxes, buildingBoxes } from './furniture3d.js';
import { rectOf, findPlace, windowFrame, canWalkApartment, roomAt } from './geometry.js';

// ---------- матрицы 4×4 (по столбцам, как в WebGL) ----------

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

function lookAt(eye, center, up) {
  const z = norm(sub(eye, center));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return [
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ];
}

function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  return out;
}

// ---------- шейдеры ----------

// На вершину: позиция, нормаль, цвет и «свечение»
// (0 — обычная поверхность, 1 — лампа люстры, 2 — солнце, 3 — луна).
const VERT = `
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute float aEmit;
attribute float aMat;
uniform mat4 uViewProj;
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorld;
varying float vEmit;
varying float vMat;
void main() {
  vNormal = aNormal;
  vColor = aColor;
  vWorld = aPos;
  vEmit = aEmit;
  vMat = aMat;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

// Освещение без теней, но с «окном»: внутри комнаты свет идёт от окна
// (рассеянный свет неба и прямой солнечный/лунный луч, прошедший сквозь проём)
// и от люстры; снаружи — небо и солнце/луна. uDay: 0 — ночь, 1 — день.
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vNormal;
varying vec3 vColor;
varying vec3 vWorld;
varying float vEmit;
varying float vMat;
uniform vec3 uRoomMin;  // минимальные X, Y, Z сцены
uniform vec3 uRoom;     // максимальные X, высота, Z сцены
uniform float uTile;    // шаг линий на полу (плитка, паркет), см
uniform vec3 uEye;
uniform vec3 uSky;
uniform vec3 uSunDir;   // направление на солнце (ночью — на луну)
uniform float uDay;
uniform float uLamp;    // яркость люстры 0..1
uniform vec3 uLampPos;
uniform float uHasWin;
uniform vec3 uWinC;     // центр проёма на внутренней плоскости стены
uniform vec3 uWinN;     // нормаль окна внутрь комнаты
uniform vec3 uWinU;     // ось вдоль стены
uniform vec2 uWinHalf;  // полуширина, полувысота

void main() {
  if (vEmit > 3.5) {               // огни ночного города, фонарей, фар и маяков вышек
    float glow = mix(1.25, 0.72, uDay);
    float fogCity = clamp((length(vWorld - uEye) - 4500.0) / 22000.0, 0.0, 0.82);
    gl_FragColor = vec4(mix(vColor * glow, uSky, fogCity), 1.0);
    return;
  }
  if (vEmit > 2.5) {               // луна видна только ночью
    if (uDay > 0.5) discard;
    gl_FragColor = vec4(0.92, 0.94, 1.0, 1.0);
    return;
  }
  if (vEmit > 1.5) {               // солнце — только днём
    if (uDay <= 0.5) discard;
    gl_FragColor = vec4(1.0, 0.97, 0.85, 1.0);
    return;
  }
  if (vEmit > 0.5) {               // лампа люстры
    gl_FragColor = vec4(vColor * mix(0.55, 1.3, uLamp), 1.0);
    return;
  }

  vec3 n = normalize(vNormal);
  vec3 base = vColor;
  // Процедурные материалы: 1 = паркет, 2 = кафель, 3 = обои, 4 = мрамор холла
  if (vMat > 3.5) {
    // Мрамор (холл этажа)
    vec2 g = abs(fract(vWorld.xz / 65.0 + 0.5) - 0.5) * 65.0;
    float vein = sin(vWorld.x * 0.03 + sin(vWorld.z * 0.04) * 2.0) * 0.04;
    base = base + vec3(vein);
    base = mix(base, base * 0.86, 1.0 - smoothstep(0.4, 1.3, min(g.x, g.y)));
  } else if (vMat > 2.5) {
    // Обои в жилых комнатах: вертикальные текстурные полосы
    float u = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
    float stripe = sin(u * 0.22) * 0.028 + sin(vWorld.y * 0.14) * 0.012;
    base = base + vec3(stripe);
  } else if (vMat > 1.5) {
    // Кафель на кухне и в санузле (пол и стены)
    vec2 uv = abs(n.y) > 0.7 ? vWorld.xz : vec2(abs(n.x) > 0.5 ? vWorld.z : vWorld.x, vWorld.y);
    vec2 g = abs(fract(uv / 30.0 + 0.5) - 0.5) * 30.0;
    base = mix(base, base * 0.78, 1.0 - smoothstep(0.5, 1.4, min(g.x, g.y)));
  } else if (vMat > 0.5 && n.y > 0.8) {
    // Паркетная доска со смещением швов
    float row = floor(vWorld.z / 18.0);
    float px = vWorld.x + mod(row, 2.0) * 45.0;
    float gx = abs(fract(px / 90.0 + 0.5) - 0.5) * 90.0;
    float gz = abs(fract(vWorld.z / 18.0 + 0.5) - 0.5) * 18.0;
    float tone = (fract(sin(row * 12.9898) * 43758.5453) - 0.5) * 0.05;
    base = base + vec3(tone);
    base = mix(base, base * 0.82, 1.0 - smoothstep(0.3, 1.0, min(gx, gz)));
  } else if (n.y > 0.9 && abs(vWorld.y) < 0.5 && vWorld.x > 0.0 && vWorld.z > 0.0 && vWorld.x < uRoom.x && vWorld.z < uRoom.z) {
    vec2 g = abs(fract(vWorld.xz / uTile + 0.5) - 0.5) * uTile;
    base = mix(base, base * 0.85, 1.0 - smoothstep(0.4, 1.2, min(g.x, g.y)));
  }

  vec3 sunCol = mix(vec3(0.42, 0.5, 0.75) * 0.5, vec3(1.0, 0.95, 0.86), uDay);
  // внутренняя ли это поверхность: сдвигаемся по нормали и смотрим, попали ли в комнату
  vec3 p = vWorld + n;
  bool inside = p.x > uRoomMin.x && p.x < uRoom.x && p.z > uRoomMin.z && p.z < uRoom.z && p.y > 0.0 && p.y < uRoom.y;
  vec3 light;
  if (inside) {
    light = mix(vec3(0.08, 0.09, 0.14), vec3(0.60, 0.60, 0.61), uDay) * (0.85 + 0.15 * n.y);
    if (uHasWin > 0.5) {
      // рассеянный свет из окна: тем сильнее, чем ближе к окну и чем прямее смотрит поверхность
      vec3 toW = uWinC - vWorld;
      float d = max(length(toW), 1.0);
      vec3 lw = toW / d;
      float area = 4.0 * uWinHalf.x * uWinHalf.y;
      float k = max(dot(-lw, uWinN), 0.0) * max(dot(n, lw), 0.0) * area / (area * 0.6 + d * d);
      light += mix(vec3(0.3, 0.36, 0.6) * 0.3, vec3(0.95, 0.97, 1.0) * 1.5, uDay) * k;
      // отражённый от пола и стен свет: чем больше окно относительно комнаты, тем светлее везде
      float bounce = clamp(area / (uRoom.x * uRoom.z) * 1.5, 0.0, 0.22);
      light += vec3(bounce) * uDay;
      // прямой луч солнца (луны) сквозь проём — светлое пятно на полу и мебели
      float sd = dot(uSunDir, uWinN);
      if (sd < -0.01 && uSunDir.y > 0.0) {
        float tt = dot(uWinC - vWorld, uWinN) / sd;
        if (tt > 0.0) {
          vec3 q = vWorld + uSunDir * tt - uWinC;
          vec2 edge = uWinHalf - abs(vec2(dot(q, uWinU), q.y));
          float inWin = smoothstep(0.0, 4.0, min(edge.x, edge.y));
          light += sunCol * inWin * max(dot(n, uSunDir), 0.0) * mix(0.35, 0.85, uDay);
        }
      }
    }
    // люстры в комнатах: тёплый точечный свет + общий мягкий свет люстр по квартире
    vec3 toL = uLampPos - vWorld;
    float dl = max(length(toL), 1.0);
    float lampK = (max(dot(n, toL / dl), 0.0) * 0.85 + 0.15) / (1.0 + (dl / 280.0) * (dl / 280.0));
    light += vec3(1.0, 0.86, 0.66) * uLamp * (lampK * 1.3 + 0.38);
  } else {
    // улица: свет неба и солнца (ночью — луны)
    light = mix(vec3(0.09, 0.11, 0.18), vec3(0.5, 0.52, 0.56), uDay) * (0.8 + 0.2 * n.y)
          + sunCol * max(dot(n, uSunDir), 0.0) * mix(0.45, 0.62, uDay);
  }
  vec3 c = base * min(light, vec3(1.5));
  // дымка вдали (отодвинута дальше, чтобы хорошо просматривались небоскрёбы, парк и телевышка)
  float fog = clamp((length(vWorld - uEye) - 4500.0) / 22000.0, 0.0, 0.82);
  gl_FragColor = vec4(mix(c, uSky, fog), 1.0);
}`;

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}

const FLOATS = 11; // на вершину: позиция 3, нормаль 3, цвет 3, свечение 1, материал 1

// 6 граней × 2 треугольника
function pushBox(out, b) {
  const { x0, y0, z0, x1, y1, z1 } = b;
  const [r, g, bl] = b.color;
  const e = b.emit || 0;
  const m = b.mat || 0;
  const quad = (p0, p1, p2, p3, n) => {
    for (const p of [p0, p1, p2, p0, p2, p3]) out.push(p[0], p[1], p[2], n[0], n[1], n[2], r, g, bl, e, m);
  };
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
  quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
  quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
  quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
}

// Направления на солнце и луну. Солнце светит со стороны нижней (на плане) стены,
// где по умолчанию стоит окно, — днём на полу видно солнечное пятно.
export const SUN_DIR = norm([0.35, 0.55, 0.75]);
export const MOON_DIR = norm([-0.45, 0.5, 0.65]);
const SKY_DAY = [0.62, 0.78, 0.95];
const SKY_NIGHT = [0.03, 0.05, 0.12];
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// ---------- сцена ----------

const PLAYER_R = 18;      // радиус «человека», см
const WALK_SPEED = 160;   // см/с
const RUN_SPEED = 320;
const TURN_SPEED = 1.8;   // рад/с для поворота клавишами Q/E
const MOUSE_SENS = 0.0032;
const WALK_FOV = (70 * Math.PI) / 180;
const ORBIT_FOV = (50 * Math.PI) / 180;

// Уровень глаз по росту: глаза примерно на 6–7 % ниже макушки.
export function eyeLevel(height, roomHeight) {
  return Math.max(20, Math.min(Math.round(height * 0.935), roomHeight - 8));
}

// Начальный наклон взгляда: смотрим на точку на высоте ~90 см (уровень стола)
// у дальней стены. Чем выше человек и ближе стена, тем сильнее взгляд вниз.
export function gazePitch(eye, distance) {
  return Math.max(-0.45, Math.min(0, -Math.atan2(eye - 90, Math.max(distance, 50))));
}

// Пересечение луча с коробкой (метод плит). Возвращает расстояние или null.
function rayBox(o, d, b) {
  let tmin = 0;
  let tmax = Infinity;
  for (const [oi, di, lo, hi] of [[o[0], d[0], b.x0, b.x1], [o[1], d[1], b.y0, b.y1], [o[2], d[2], b.z0, b.z1]]) {
    if (Math.abs(di) < 1e-9) {
      if (oi < lo || oi > hi) return null;
    } else {
      let t1 = (lo - oi) / di;
      let t2 = (hi - oi) / di;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

export function createScene3D({
  root, canvas, prompt, help, crosshair, roomHud, floorNav, buttons, heightInput, t,
  getData, onSelect, onRotate, onToggleDoor, onFloorChange, onElevatorEnter, onEnterUnit, notify, isKeyTarget, onActivate,
}) {
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) return null;

  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const loc = {
    pos: gl.getAttribLocation(prog, 'aPos'),
    normal: gl.getAttribLocation(prog, 'aNormal'),
    color: gl.getAttribLocation(prog, 'aColor'),
    emit: gl.getAttribLocation(prog, 'aEmit'),
    mat: gl.getAttribLocation(prog, 'aMat'),
  };
  for (const u of ['uViewProj', 'uRoomMin', 'uRoom', 'uEye', 'uSky', 'uSunDir', 'uDay', 'uLamp', 'uLampPos',
    'uHasWin', 'uWinC', 'uWinN', 'uWinU', 'uWinHalf', 'uTile']) {
    loc[u] = gl.getUniformLocation(prog, u);
  }
  const buffer = gl.createBuffer();       // комната и мебель — пересобираются при каждом изменении
  const worldBuffer = gl.createBuffer();  // ландшафт, солнце и луна — только при смене размеров комнаты
  let worldKey = '';
  let worldCount = 0;

  let data = null;      // { room, items, badIds, selectedId, viewerHeight }
  let room = null;
  let obstacles = [];   // прямоугольники мебели на полу (для столкновений)
  let ranges = {};      // name → { first, count }
  let mode = 'overview';
  let running = false;
  let lastTime = 0;
  let cam = null;       // базис камеры последнего кадра — для выбора предмета лучом
  const keys = new Set();
  const orbit = { yaw: 0.65, pitch: 0.8, dist: 800 };
  const walker = { x: 0, z: 0, eye: 160, yaw: 0, pitch: 0, ghost: false };
  let dragLook = null;  // перетаскивание мышью (обзор или запасной вариант без захвата курсора)
  // день/ночь и люстра плавно идут к целевым значениям
  const light = { day: 1, dayTarget: 1, lamp: 0, lampTarget: 0 };

  const currentScene = () => (mode === 'walk' && data?.floorScene ? data.floorScene : data?.apartment);

  function load() {
    data = getData();
    const scene = currentScene();
    room = scene ? { width: scene.width, length: scene.length, height: scene.height } : { ...data.room };
    obstacles = data.items.map(rectOf);
    const out = [];
    const add = (name, boxes) => {
      const first = out.length / FLOATS;
      boxes.forEach((b) => pushBox(out, b));
      ranges[name] = { first, count: out.length / FLOATS - first };
    };
    ranges = {};
    if (mode === 'building' && data.building) {
      add('building', buildingBoxes(data.building, data.selectedFloor, data.selectedSlotIndex));
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
      buildWorld({ width: 2800, length: 1800 });
      return;
    }
    if (scene) {
      const ab = apartmentBoxes(scene, { selectedId: data.selectedId, badIds: data.badIds });
      add('static', ab.static);
      for (const side of Object.keys(ab.walls)) add(`wall-${side}`, ab.walls[side]);
      add('ceiling', ab.ceiling);
    } else {
      const rb = roomBoxes(room, data.window, data.style);
      const furniture = data.items.flatMap((it) => furnitureBoxes(it, {
        bad: data.badIds.has(it.id),
        selected: it.id === data.selectedId,
      }));
      add('static', [...rb.floor, ...furniture, ...lampBoxes(room)]);
      for (const side of Object.keys(rb.walls)) add(`wall-${side}`, rb.walls[side]);
      add('ceiling', rb.ceiling);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
    walker.eye = eyeLevel(data.viewerHeight, room.height);
    buildWorld(room);
  }

  // Ландшафт вокруг дома и небесные светила (учитывает высоту этажа)
  function buildWorld(worldRoom = room) {
    const floor = mode === 'building' ? 1 : (data?.selectedFloor ?? 1);
    const key = `${worldRoom.width}x${worldRoom.length}@${floor}`;
    if (key === worldKey) return;
    worldKey = key;
    const out = [];
    const center = [worldRoom.width / 2, 0, worldRoom.length / 2];
    const disc = (dir, hw, emit) => {
      const c = [center[0] + dir[0] * 18500, center[1] + dir[1] * 18500, center[2] + dir[2] * 18500];
      return { x0: c[0] - hw, x1: c[0] + hw, y0: c[1] - hw, y1: c[1] + hw, z0: c[2] - hw, z1: c[2] + hw, color: [1, 1, 1], emit };
    };
    [...landscapeBoxes(worldRoom, floor), disc(SUN_DIR, 680, 2), disc(MOON_DIR, 480, 3)].forEach((b) => pushBox(out, b));
    worldCount = out.length / FLOATS;
    gl.bindBuffer(gl.ARRAY_BUFFER, worldBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
  }

  function bindAttributes(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(loc.pos);
    gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.normal);
    gl.vertexAttribPointer(loc.normal, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.color);
    gl.vertexAttribPointer(loc.color, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(loc.emit);
    gl.vertexAttribPointer(loc.emit, 1, gl.FLOAT, false, stride, 36);
    if (loc.mat >= 0) {
      gl.enableVertexAttribArray(loc.mat);
      gl.vertexAttribPointer(loc.mat, 1, gl.FLOAT, false, stride, 40);
    }
  }

  // ---------- столкновения при ходьбе ----------

  function hitsFurniture(x, z) {
    const scene = currentScene();
    if (scene) {
      for (const r of scene.rooms) {
        for (const it of r.items || []) {
          const rc = rectOf(it);
          const rx = r.x + rc.x;
          const rz = r.y + rc.y;
          const cx = Math.max(rx, Math.min(x, rx + rc.w));
          const cz = Math.max(rz, Math.min(z, rz + rc.l));
          if (Math.hypot(x - cx, z - cz) < PLAYER_R) return true;
        }
      }
      return false;
    }
    return obstacles.some((r) => {
      const cx = Math.max(r.x, Math.min(x, r.x + r.w));
      const cz = Math.max(r.y, Math.min(z, r.y + r.l));
      return Math.hypot(x - cx, z - cz) < PLAYER_R;
    });
  }

  function canStand(x, z) {
    const scene = currentScene();
    if (scene) {
      // Стены и закрытые двери не пропускают, а мебель не мешает свободно гулять по комнатам и этажам
      return canWalkApartment(scene, x, z, PLAYER_R, true);
    }
    if (x < PLAYER_R || z < PLAYER_R || x > room.width - PLAYER_R || z > room.length - PLAYER_R) return false;
    return walker.ghost || !hitsFurniture(x, z);
  }

  function nearestDoor(x, z, maxDist = 140) {
    const scene = currentScene();
    if (!scene) return null;
    let best = null;
    let bestD = maxDist;
    for (const r of scene.rooms) {
      for (const d of r.doors || []) {
        const dw = d.width || 90;
        const doff = d.offset || 0;
        const dx = d.side === 'top' || d.side === 'bottom' ? r.x + doff + dw / 2 : (d.side === 'left' ? r.x : r.x + r.width);
        const dz = d.side === 'left' || d.side === 'right' ? r.y + doff + dw / 2 : (d.side === 'top' ? r.y : r.y + r.length);
        const dist = Math.hypot(x - dx, z - dz);
        if (dist < bestD) {
          bestD = dist;
          best = d;
        }
      }
    }
    return best;
  }

  let stairCooldown = 0;
  let lastCommonRoom = null;

  function step(dt) {
    if (stairCooldown > 0) stairCooldown = Math.max(0, stairCooldown - dt);
    let turn = 0;
    if (keys.has('KeyQ')) turn += 1;
    if (keys.has('KeyE')) turn -= 1;
    if (turn) walker.yaw += turn * TURN_SPEED * dt;

    let fwd = 0;
    let side = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) side += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) side -= 1;
    if (!fwd && !side) return;
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? RUN_SPEED : WALK_SPEED) * dt;
    const len = Math.hypot(fwd, side);
    const sy = Math.sin(walker.yaw);
    const cy = Math.cos(walker.yaw);
    // вперёд = (sin yaw, cos yaw), вправо = (−cos yaw, sin yaw)
    const dx = ((fwd * sy - side * cy) / len) * speed;
    const dz = ((fwd * cy + side * sy) / len) * speed;
    const slideStep = 90 * dt;
    // по осям отдельно + мягкое авто-скольжение в открытые дверные проёмы (чтобы не цепляться за косяк)
    if (canStand(walker.x + dx, walker.z)) {
      walker.x += dx;
    } else if (Math.abs(dx) > 0.2) {
      for (const sz of [-14, 14, -26, 26]) {
        if (canStand(walker.x + dx, walker.z + sz)) {
          walker.z += Math.sign(sz) * Math.min(Math.abs(sz), slideStep);
          if (canStand(walker.x + dx, walker.z)) walker.x += dx;
          break;
        }
      }
    }
    if (canStand(walker.x, walker.z + dz)) {
      walker.z += dz;
    } else if (Math.abs(dz) > 0.2) {
      for (const sx of [-14, 14, -26, 26]) {
        if (canStand(walker.x + sx, walker.z + dz)) {
          walker.x += Math.sign(sx) * Math.min(Math.abs(sx), slideStep);
          if (canStand(walker.x, walker.z + dz)) walker.z += dz;
          break;
        }
      }
    }
    if (walker.ghost && !hitsFurniture(walker.x, walker.z)) walker.ghost = false;

    const scene = currentScene();
    if (scene) {
      const r = roomAt(scene, walker.x, walker.z);
      if (r && r.unitSlotIndex !== undefined && r.unitSlotIndex !== data.selectedSlotIndex) {
        onEnterUnit?.(r.unitSlotIndex);
      }
      const baseEye = eyeLevel(data.viewerHeight, r?.height || room.height);
      if (r?.type === 'elevator' && lastCommonRoom !== 'elevator') {
        lastCommonRoom = 'elevator';
        onElevatorEnter?.(true);
      } else if (r?.type !== 'elevator') {
        if (lastCommonRoom === 'elevator') onElevatorEnter?.(false);
        lastCommonRoom = r?.type || null;
      }
      if (r?.type === 'stairs') {
        const curFloor = data.selectedFloor ?? 1;
        const up = walker.z < r.y + r.length / 2;
        const progress = Math.max(0, Math.min(1, (walker.x - (r.x + 110)) / 135));
        if (up && curFloor < 16) walker.eye = baseEye + progress * 65;
        else if (!up && curFloor > 0) walker.eye = Math.max(60, baseEye - progress * 45);
        else walker.eye = baseEye;

        if (stairCooldown <= 0 && walker.x > r.x + 235) {
          const nextFloor = up ? Math.min(16, curFloor + 1) : Math.max(0, curFloor - 1);
          if (nextFloor !== curFloor) {
            stairCooldown = 0.85;
            onFloorChange?.(nextFloor, 'stairs', up ? 'up' : 'down');
          }
        }
      } else {
        walker.eye = baseEye;
      }
    }
  }

  // ---------- кадр ----------

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    return canvas.width / Math.max(1, canvas.height);
  }

  function draw() {
    const aspect = resize();
    const isBld = mode === 'building';
    const W = isBld ? 2800 : room.width;
    const L = isBld ? 1800 : room.length;
    const H = isBld ? 5600 : room.height;
    let eye;
    let target;
    let fov;
    if (mode === 'walk') {
      eye = [walker.x, walker.eye, walker.z];
      const cp = Math.cos(walker.pitch);
      target = [eye[0] + cp * Math.sin(walker.yaw), eye[1] + Math.sin(walker.pitch), eye[2] + cp * Math.cos(walker.yaw)];
      fov = WALK_FOV;
      updateRoomHud();
    } else {
      target = isBld ? [W / 2, H * 0.48, L / 2] : [W / 2, H * 0.25, L / 2];
      const cp = Math.cos(orbit.pitch);
      eye = [
        target[0] + orbit.dist * cp * Math.sin(orbit.yaw),
        target[1] + orbit.dist * Math.sin(orbit.pitch),
        target[2] + orbit.dist * cp * Math.cos(orbit.yaw),
      ];
      fov = ORBIT_FOV;
    }
    const view = lookAt(eye, target, [0, 1, 0]);
    const proj = perspective(fov, aspect, mode === 'walk' ? 5 : 20, mode === 'walk' ? 34000 : orbit.dist * 4 + 36000);
    const f = norm(sub(target, eye));
    const r = norm(cross(f, [0, 1, 0]));
    cam = { eye, f, r, u: cross(r, f), tan: Math.tan(fov / 2), aspect };

    const sky = mix3(SKY_NIGHT, SKY_DAY, light.day);
    gl.clearColor(sky[0], sky[1], sky[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(prog);
    let minX = 0;
    let minZ = 0;
    let maxX = W;
    let maxZ = L;
    const scene = currentScene();
    if (!isBld && scene) {
      for (const rm of scene.rooms) {
        minX = Math.min(minX, rm.x - 16);
        minZ = Math.min(minZ, rm.y - 16);
        maxX = Math.max(maxX, rm.x + rm.width + 16);
        maxZ = Math.max(maxZ, rm.y + rm.length + 16);
      }
    }
    gl.uniformMatrix4fv(loc.uViewProj, false, new Float32Array(multiply(proj, view)));
    if (loc.uRoomMin) gl.uniform3f(loc.uRoomMin, isBld ? 0 : minX, 0, isBld ? 0 : minZ);
    gl.uniform3f(loc.uRoom, isBld ? 0 : maxX, isBld ? 0 : H, isBld ? 0 : maxZ);
    gl.uniform1f(loc.uTile, data.style?.tile || 50);
    gl.uniform3fv(loc.uEye, eye);
    gl.uniform3fv(loc.uSky, sky);
    gl.uniform3fv(loc.uSunDir, norm(mix3(MOON_DIR, SUN_DIR, light.day)));
    gl.uniform1f(loc.uDay, light.day);
    gl.uniform1f(loc.uLamp, light.lamp);
    gl.uniform3f(loc.uLampPos, W / 2, H - 60, L / 2);
    const win = !isBld && data.window ? windowFrame(data.window, room) : null;
    gl.uniform1f(loc.uHasWin, win ? 1 : 0);
    if (win) {
      gl.uniform3fv(loc.uWinC, win.center);
      gl.uniform3fv(loc.uWinN, win.normal);
      gl.uniform3fv(loc.uWinU, win.u);
      gl.uniform2fv(loc.uWinHalf, win.half);
    }
    bindAttributes(worldBuffer);
    gl.drawArrays(gl.TRIANGLES, 0, worldCount);
    bindAttributes(buffer);

    const drawRange = (name) => {
      const rg = ranges[name];
      if (rg && rg.count) gl.drawArrays(gl.TRIANGLES, rg.first, rg.count);
    };
    if (isBld) {
      drawRange('building');
      return;
    }
    drawRange('static');
    // в обзоре прячем стены, которые стоят между камерой и квартирой, и потолок
    const outside = {
      left: eye[0] < 0, right: eye[0] > W, top: eye[2] < 0, bottom: eye[2] > L,
    };
    for (const side of ['left', 'right', 'top', 'bottom']) {
      if (mode === 'walk' || !outside[side]) drawRange(`wall-${side}`);
    }
    if (mode === 'walk') drawRange('ceiling');
  }

  function frame(time) {
    if (!running) return;
    const dt = Math.min(0.05, (time - (lastTime || time)) / 1000);
    lastTime = time;
    if (mode === 'walk') step(dt);
    const approach = (v, target, speed) => (v < target ? Math.min(target, v + speed * dt) : Math.max(target, v - speed * dt));
    light.day = approach(light.day, light.dayTarget, 0.8);
    light.lamp = approach(light.lamp, light.lampTarget, 3);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- выбор предмета лучом ----------

  // ndcX, ndcY — координаты на экране от −1 до 1 (0, 0 — центр, прицел)
  function pick(ndcX, ndcY) {
    if (!cam || mode === 'building') return null;
    const { eye, f, r, u } = cam;
    const sx = ndcX * cam.tan * cam.aspect;
    const sy = ndcY * cam.tan;
    const d = norm([f[0] + r[0] * sx + u[0] * sy, f[1] + r[1] * sx + u[1] * sy, f[2] + r[2] * sx + u[2] * sy]);
    let best = null;
    let bestT = Infinity;
    const scene = currentScene();
    const list = scene
      ? scene.rooms.flatMap((rm) => (rm.items || []).map((it) => ({ it, ox: rm.x, oz: rm.y })))
      : data.items.map((it) => ({ it, ox: 0, oz: 0 }));
    for (const { it, ox, oz } of list) {
      const rc = rectOf(it);
      const hit = rayBox(eye, d, {
        x0: ox + rc.x, x1: ox + rc.x + rc.w, y0: 0, y1: it.h, z0: oz + rc.y, z1: oz + rc.y + rc.l,
      });
      if (hit !== null && hit < bestT) {
        bestT = hit;
        best = it.id;
      }
    }
    return best;
  }

  function pickAtPointer(evt) {
    const b = canvas.getBoundingClientRect();
    return pick(((evt.clientX - b.left) / b.width) * 2 - 1, 1 - ((evt.clientY - b.top) / b.height) * 2);
  }

  function rotateTarget(by = 90) {
    // в прогулке с захваченной мышью крутим то, на что смотрит прицел
    const aimed = mode === 'walk' && (locked() || lockFailed) ? pick(0, 0) : null;
    const id = aimed ?? data.selectedId;
    if (id === null || id === undefined) {
      notify('info', t('pickFirst'));
      return;
    }
    onRotate(id, by);
  }

  function setDay(isDay) {
    light.dayTarget = isDay ? 1 : 0;
    light.lampTarget = isDay ? 0 : 1; // вечером включаем люстру, утром выключаем
    updateUi();
  }

  function toggleLamp() {
    light.lampTarget = light.lampTarget > 0.5 ? 0 : 1;
    updateUi();
  }

  // ---------- режимы и интерфейс ----------

  const locked = () => document.pointerLockElement === canvas;
  // Захват курсора; если браузер его не даёт — смотрим перетаскиванием мыши.
  let lockFailed = !canvas.requestPointerLock;
  function lockPointer() {
    if (lockFailed || locked()) return;
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { lockFailed = true; updateUi(); });
    } catch {
      lockFailed = true;
    }
  }
  document.addEventListener('pointerlockerror', () => {
    lockFailed = true;
    updateUi();
  });

  function updateRoomHud() {
    if (!roomHud) return;
    const scene = currentScene();
    if (mode !== 'walk' || !scene) {
      roomHud.hidden = true;
      return;
    }
    const r = roomAt(scene, walker.x, walker.z);
    if (!r) {
      roomHud.hidden = true;
      return;
    }
    const area = Math.round((r.width * r.length) / 100) / 100;
    const label = data.roomNameOf ? data.roomNameOf(r) : (r.name?.ru || r.type);
    const unitTag = r.unitNumber ? `Кв. №${r.unitNumber} • ` : '';
    const nearD = nearestDoor(walker.x, walker.z, 130);
    const doorTip = nearD ? ` • [Space] ${nearD.open === false ? 'открыть' : 'закрыть'} дверь` : '';
    const stairTip = r.type === 'stairs' ? ' • Идите по ступеням (слева — вверх, справа — вниз)' : '';
    roomHud.textContent = `${unitTag}${label} (${area.toFixed(1)} м²)${doorTip}${stairTip}`;
    roomHud.hidden = false;
  }

  function updateUi() {
    buttons.overview.classList.toggle('active', mode === 'overview');
    buttons.walk.classList.toggle('active', mode === 'walk');
    if (buttons.building) buttons.building.classList.toggle('active', mode === 'building');
    help.textContent = mode === 'walk' ? t('help3dWalk') : t('help3dOverview');
    prompt.hidden = true;
    crosshair.hidden = mode !== 'walk';
    if (floorNav) floorNav.hidden = mode !== 'walk';
    updateRoomHud();
    buttons.day.textContent = light.dayTarget > 0.5 ? t('makeNight') : t('makeDay');
    buttons.lamp.textContent = light.lampTarget > 0.5 ? t('lampTurnOff') : t('lampTurnOn');
    buttons.lamp.classList.toggle('active', light.lampTarget > 0.5);
    // в прогулке поворачиваем то, что под прицелом, поэтому кнопки доступны всегда
    const none = !data || data.selectedId === null || data.selectedId === undefined;
    for (const b of buttons.rotate) b.disabled = none && mode !== 'walk';
    const full = document.fullscreenElement === root || root.classList.contains('fs-fallback');
    buttons.full.textContent = full ? t('exitFullscreen') : t('fullscreen');
  }

  // Во весь экран: Fullscreen API, а если браузер не даёт — панель на всё окно
  function toggleFullscreen() {
    if (document.fullscreenElement === root) {
      document.exitFullscreen().catch(() => {});
    } else if (root.classList.contains('fs-fallback')) {
      root.classList.remove('fs-fallback');
    } else if (root.requestFullscreen) {
      root.requestFullscreen().catch(() => {
        root.classList.add('fs-fallback');
        updateUi();
      });
    } else {
      root.classList.add('fs-fallback');
    }
    updateUi();
  }

  function resetOrbit() {
    if (mode === 'building') {
      orbit.dist = 9500;
      orbit.yaw = 0.72;
      orbit.pitch = 0.36;
      return;
    }
    // на узком экране отходим дальше, чтобы квартира поместилась по ширине
    const size = Math.max(room.width, room.length, room.height);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    orbit.dist = (size * 1.45) / Math.min(1, Math.max(0.4, aspect));
    orbit.yaw = 0.65;
    orbit.pitch = 0.88;
  }

  function tallWarning() {
    if (data.viewerHeight > room.height) {
      notify('error', t('tooTall', { h: data.viewerHeight, room: room.height }));
    }
  }

  function placeWalkerInRoom(targetRoom, lookAtRoom = null) {
    const items = (targetRoom.items || []).map((it, i) => {
      const rc = rectOf(it);
      return { id: i, w: rc.w, l: rc.l, h: 0, x: rc.x, y: rc.y, rot: 0 };
    });
    const spot = {
      id: '__player', w: 50, l: 50, h: 0, rot: 0,
      x: Math.round(targetRoom.width / 2 - 25), y: Math.round(targetRoom.length / 2 - 25),
    };
    const place = findPlace(spot, targetRoom, items);
    walker.x = targetRoom.x + (place ? place.x + 25 : targetRoom.width / 2);
    walker.z = targetRoom.y + (place ? place.y + 25 : targetRoom.length / 2);
    walker.ghost = hitsFurniture(walker.x, walker.z);
    walker.eye = eyeLevel(data.viewerHeight, targetRoom.height || room.height);

    let tx = targetRoom.x + targetRoom.width / 2;
    let tz = targetRoom.y + (walker.z < targetRoom.y + targetRoom.length / 2 ? targetRoom.length : 0);
    if (lookAtRoom) {
      tx = lookAtRoom.x + lookAtRoom.width / 2;
      tz = lookAtRoom.y + lookAtRoom.length / 2;
    } else if (targetRoom.windows && targetRoom.windows.length) {
      const wf = windowFrame(targetRoom.windows[0], targetRoom);
      tx = targetRoom.x + wf.center[0];
      tz = targetRoom.y + wf.center[2];
    }
    walker.yaw = Math.atan2(tx - walker.x || 0.001, tz - walker.z);
    walker.gazeDist = Math.hypot(tx - walker.x, tz - walker.z) + 200;
    walker.pitch = gazePitch(walker.eye, walker.gazeDist);
  }

  function setMode(next, targetRoomId = null) {
    const prevMode = mode;
    mode = next;
    if (prevMode !== mode) {
      load();
      if (mode === 'building' || mode === 'overview') resetOrbit();
    }
    if (mode === 'walk') {
      const scene = currentScene();
      if (scene) {
        const rooms = scene.rooms;
        const slotPrefix = `u${data.selectedSlotIndex ?? 0}-`;
        const start = (targetRoomId && (
          rooms.find((r) => r.id === targetRoomId)
          || rooms.find((r) => r.id === `${slotPrefix}${targetRoomId}`)
        ))
          || rooms.find((r) => r.id === `${slotPrefix}hallway`)
          || rooms.find((r) => r.type === 'hallway')
          || rooms.find((r) => r.type === 'lobby')
          || rooms[0];
        const look = rooms.find((r) => r.id === `${slotPrefix}living`)
          || rooms.find((r) => (r.type === 'living' || r.type === 'lobby') && r.id !== start.id)
          || null;
        placeWalkerInRoom(start, look);
        lastCommonRoom = start.type;
        onElevatorEnter?.(start.type === 'elevator');
      } else {
        // встаём в свободное место, ближайшее к центру комнаты
        const spot = { id: '__player', w: 60, l: 60, h: 0, rot: 0, x: Math.round(room.width / 2 - 30), y: Math.round(room.length / 2 - 30) };
        const place = findPlace(spot, room, obstacles.map((rc, i) => ({ id: i, w: rc.w, l: rc.l, h: 0, x: rc.x, y: rc.y, rot: 0 })));
        walker.x = place ? place.x + 30 : room.width / 2;
        walker.z = place ? place.y + 30 : room.length / 2;
        walker.x = Math.min(Math.max(walker.x, PLAYER_R), room.width - PLAYER_R);
        walker.z = Math.min(Math.max(walker.z, PLAYER_R), room.length - PLAYER_R);
        walker.ghost = hitsFurniture(walker.x, walker.z); // места нет — проходим сквозь мебель, пока не выйдем
        walker.eye = eyeLevel(data.viewerHeight, room.height);
        // смотрим в окно (а без окна — в дальнюю часть комнаты)
        let tx = room.width / 2;
        let tz = walker.z < room.length / 2 ? room.length : 0;
        if (data.window) {
          const wf = windowFrame(data.window, room);
          [tx, , tz] = wf.center;
        }
        walker.yaw = Math.atan2(tx - walker.x || 0.001, tz - walker.z);
        // в окно смотрим чуть дальше — на улицу за ним
        walker.gazeDist = Math.hypot(tx - walker.x, tz - walker.z) + (data.window ? 300 : 0);
        walker.pitch = gazePitch(walker.eye, walker.gazeDist);
      }
      tallWarning();
      onActivate();
      canvas.focus({ preventScroll: true });
    } else if (locked()) {
      document.exitPointerLock();
    }
    keys.clear();
    updateUi();
  }

  // клик по 3D-панели делает её получателем клавиш
  root.addEventListener('pointerdown', () => onActivate(), true);

  canvas.addEventListener('pointerdown', (evt) => {
    onActivate();
    dragLook = { x: evt.clientX, y: evt.clientY, id: evt.pointerId, moved: 0 };
    try { canvas.setPointerCapture(evt.pointerId); } catch { /* перетаскивание работает и без захвата */ }
    updateUi();
  });

  canvas.addEventListener('pointermove', (evt) => {
    if (!dragLook || evt.pointerId !== dragLook.id) return;
    const dx = Math.max(-80, Math.min(80, evt.clientX - dragLook.x));
    const dy = Math.max(-80, Math.min(80, evt.clientY - dragLook.y));
    dragLook.x = evt.clientX;
    dragLook.y = evt.clientY;
    dragLook.moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'walk') {
      walker.yaw -= dx * MOUSE_SENS;
      walker.pitch = Math.max(-1.3, Math.min(1.3, walker.pitch - dy * MOUSE_SENS));
    } else {
      orbit.yaw -= dx * 0.008;
      orbit.pitch = Math.max(0.12, Math.min(1.45, orbit.pitch + dy * 0.006));
    }
  });

  const endDrag = (evt) => {
    // короткий клик без перетаскивания — выбор предмета
    if (dragLook && evt.type === 'pointerup' && dragLook.moved < 5) onSelect(pickAtPointer(evt));
    dragLook = null;
    updateUi();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (evt) => {
    evt.preventDefault();
    if (mode === 'walk') return;
    const size = mode === 'building' ? 5600 : Math.max(room.width, room.length, room.height);
    orbit.dist = Math.max(size * 0.4, Math.min(size * 5, orbit.dist * Math.exp(evt.deltaY * 0.001)));
  }, { passive: false });

  document.addEventListener('pointerlockchange', updateUi);

  function onKeyDown(evt) {
    if (!running) return;
    if (evt.target === heightInput) {
      if (evt.code === 'Escape' || evt.code === 'Enter') heightInput.blur();
      return;
    }
    if (evt.target.closest?.('input, select, textarea') || !isKeyTarget()) return;
    if (evt.code === 'Escape') {
      if (!locked() && root.classList.contains('fs-fallback')) toggleFullscreen();
      return;
    }
    if (evt.repeat) {
      // удержание клавиши повторяет только ходьбу
    } else if (evt.code === 'KeyR') {
      rotateTarget(evt.shiftKey ? 270 : 90);
      return;
    } else if (evt.code === 'KeyF') {
      rotateTarget(180);
      return;
    } else if (evt.code === 'KeyN') {
      setDay(light.dayTarget < 0.5);
      return;
    } else if (evt.code === 'KeyL') {
      toggleLamp();
      return;
    } else if (evt.code === 'Space' && mode === 'walk') {
      evt.preventDefault();
      const d = nearestDoor(walker.x, walker.z, 150);
      if (d?.doorId) onToggleDoor?.(d.doorId);
      return;
    }
    if (mode === 'walk' && /^(Key[WASDQE]|Arrow|Shift)/.test(evt.code)) {
      keys.add(evt.code);
      evt.preventDefault();
    }
  }
  const onKeyUp = (evt) => keys.delete(evt.code);
  const onBlur = () => keys.clear();

  buttons.overview.addEventListener('click', () => setMode('overview'));
  buttons.walk.addEventListener('click', () => setMode('walk'));
  if (buttons.building) buttons.building.addEventListener('click', () => setMode('building'));
  for (const b of buttons.rotate) b.addEventListener('click', () => rotateTarget(Number(b.dataset.rot)));
  buttons.day.addEventListener('click', () => setDay(light.dayTarget < 0.5));
  buttons.lamp.addEventListener('click', toggleLamp);
  buttons.full.addEventListener('click', () => toggleFullscreen());
  document.addEventListener('fullscreenchange', updateUi);

  let shownOnce = false;

  // Показать 3D (панель уже видна на странице): запускаем отрисовку
  function show() {
    if (running) return;
    load();
    if (!shownOnce) {
      shownOnce = true;
      mode = 'overview';
      resetOrbit();
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    running = true;
    lastTime = 0;
    updateUi();
    requestAnimationFrame(frame);
  }

  // Позиционирует посетителя при смене этажа через лифт, лестницу или быструю кнопку холла:
  // из лифта выход ведёт строго в холл этажа; на лестнице сохраняется направление подъёма/спуска!
  function arriveOnFloor(via, stairDir = null) {
    load();
    const scene = currentScene();
    if (!scene) return;
    const rooms = scene.rooms;
    if (via === 'elevator') {
      const elev = rooms.find((r) => r.type === 'elevator');
      if (elev) {
        walker.x = elev.x + Math.round(elev.width * 0.55);
        walker.z = elev.y + Math.round(elev.length / 2);
        walker.yaw = Math.PI / 2; // лицом из кабины лифта прямо в центральный холл этажа
        walker.eye = eyeLevel(data.viewerHeight, elev.height || room.height);
        walker.pitch = gazePitch(walker.eye, 350);
        lastCommonRoom = 'elevator';
      }
    } else if (via === 'lobby') {
      const lobby = rooms.find((r) => r.type === 'lobby');
      if (lobby) {
        walker.x = lobby.x + Math.min(180, Math.round(lobby.width * 0.15));
        walker.z = lobby.y + Math.round(lobby.length / 2);
        walker.yaw = Math.PI / 2; // взгляд вдоль просторного холла этажа ко всем квартирам
        walker.eye = eyeLevel(data.viewerHeight, lobby.height || room.height);
        walker.pitch = gazePitch(walker.eye, 500);
        lastCommonRoom = 'lobby';
        onElevatorEnter?.(false);
      }
    } else if (via === 'stairs') {
      const st = rooms.find((r) => r.type === 'stairs');
      if (st) {
        const fl = data.selectedFloor ?? 1;
        walker.x = st.x + 60;
        if (stairDir === 'up' && fl < 16) {
          walker.z = st.y + 68;
          walker.yaw = Math.PI / 2; // продолжаем подъём без разворота камеры
        } else if (stairDir === 'down' && fl > 0) {
          walker.z = st.y + st.length - 68;
          walker.yaw = Math.PI / 2; // продолжаем спуск без разворота камеры
        } else {
          walker.z = st.y + Math.round(st.length / 2);
          walker.yaw = -Math.PI / 2; // на крайнем этаже — лицом в холл
        }
        walker.eye = eyeLevel(data.viewerHeight, st.height || room.height);
        walker.pitch = gazePitch(walker.eye, 320);
        lastCommonRoom = 'stairs';
      }
    }
    updateUi();
  }

  // Данные изменились (поворот, выбор, рост, смена квартиры) — пересобираем сцену.
  function refresh() {
    if (!running) return;
    const oldHeight = data.viewerHeight;
    const oldRoom = room;
    load();
    if (oldRoom.width !== room.width || oldRoom.length !== room.length || oldRoom.height !== room.height) {
      if (mode !== 'walk') resetOrbit();
      const scene = currentScene();
      if (!scene) {
        // одиночная комната стала меньше — человек остаётся внутри
        walker.x = Math.min(Math.max(walker.x, PLAYER_R), room.width - PLAYER_R);
        walker.z = Math.min(Math.max(walker.z, PLAYER_R), room.length - PLAYER_R);
      } else if (mode === 'walk' && !canStand(walker.x, walker.z)) {
        const slotPrefix = `u${data.selectedSlotIndex ?? 0}-`;
        const start = scene.rooms.find((r) => r.id === `${slotPrefix}hallway`)
          || scene.rooms.find((r) => r.type === 'lobby')
          || scene.rooms[0];
        if (start) placeWalkerInRoom(start);
      }
    }
    if (data.viewerHeight !== oldHeight && mode === 'walk') {
      // взгляд на ту же точку, что и при входе, но с новой высоты глаз
      walker.pitch = gazePitch(walker.eye, walker.gazeDist ?? 300);
      tallWarning();
    }
    // если после поворота мебель оказалась на месте человека — даём выйти
    if (mode === 'walk' && hitsFurniture(walker.x, walker.z)) walker.ghost = true;
    updateUi();
  }

  // Скрыть 3D: останавливаем отрисовку и отпускаем мышь
  function hide() {
    if (!running) return;
    running = false;
    keys.clear();
    if (locked()) document.exitPointerLock();
    if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {});
    root.classList.remove('fs-fallback');
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  }

  return { show, hide, refresh, setMode, arriveOnFloor, getMode: () => mode, isOpen: () => running, refreshTexts: updateUi };
}
