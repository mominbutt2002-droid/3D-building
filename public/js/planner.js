// План комнаты сверху на Canvas: отрисовка, масштаб, перетаскивание мышью.
import { rectOf } from './geometry.js';

const PAD = 48; // отступ вокруг комнаты, px

export function createPlanner(canvas, hooks) {
  // hooks: getView() → { room, items, selectedId, badIds:Set, labelOf(item), cm }
  //        onSelect(id|null), onDragStart(id), onDragMove(id, x, y), onDragEnd(id)
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let ox = 0;
  let oy = 0;
  let drag = null; // { id, dx, dy, pointerId }

  function aptBounds(view) {
    if (!view.apartment) return { minX: 0, minY: 0, width: view.room.width, length: view.room.length };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of view.apartment.rooms) {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.width);
      maxY = Math.max(maxY, r.y + r.length);
    }
    return { minX, minY, width: maxX - minX, length: maxY - minY };
  }

  function layout() {
    const view = hooks.getView();
    const b = aptBounds(view);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    scale = Math.max(0.05, Math.min((w - 2 * PAD) / b.width, (h - 2 * PAD) / b.length));
    ox = Math.round((w - b.width * scale) / 2 - b.minX * scale);
    oy = Math.round((h - b.length * scale) / 2 - b.minY * scale);
  }

  function toCm(evt) {
    const b = canvas.getBoundingClientRect();
    return { x: (evt.clientX - b.left - ox) / scale, y: (evt.clientY - b.top - oy) / scale };
  }

  // Прямоугольник окна на экране (px): поверх стены толщиной 6 px
  function windowRectIn(win, room, rx = 0, ry = 0) {
    const a = win.offset * scale;
    const len = win.width * scale;
    const T = 10;
    const x0 = ox + rx * scale;
    const y0 = oy + ry * scale;
    switch (win.side) {
      case 'top': return { x: x0 + a, y: y0 - T + 2, w: len, h: T };
      case 'bottom': return { x: x0 + a, y: y0 + room.length * scale - 2, w: len, h: T };
      case 'left': return { x: x0 - T + 2, y: y0 + a, w: T, h: len };
      default: return { x: x0 + room.width * scale - 2, y: y0 + a, w: T, h: len };
    }
  }

  function windowRect(win, room) {
    return windowRectIn(win, room, 0, 0);
  }

  function hitWindow(evt) {
    const { window: win, room, apartment } = hooks.getView();
    if (apartment || !win) return false;
    const b = canvas.getBoundingClientRect();
    const px = evt.clientX - b.left;
    const py = evt.clientY - b.top;
    const r = windowRect(win, room);
    const pad = 6; // запас, чтобы было проще попасть по тонкому окну
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  }

  function hit(p) {
    const view = hooks.getView();
    if (view.apartment) {
      for (const rm of view.apartment.rooms) {
        for (let i = (rm.items || []).length - 1; i >= 0; i--) {
          const it = rm.items[i];
          const r = rectOf(it);
          const lx = p.x - rm.x;
          const ly = p.y - rm.y;
          if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.l) {
            return { item: it, room: rm };
          }
        }
      }
      return null;
    }
    const { items } = view;
    for (let i = items.length - 1; i >= 0; i--) {
      const r = rectOf(items[i]);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.l) return { item: items[i], room: null };
    }
    return null;
  }

  function hitRoom(p) {
    const view = hooks.getView();
    if (!view.apartment) return null;
    return view.apartment.rooms.find(
      (rm) => p.x >= rm.x && p.x <= rm.x + rm.width && p.y >= rm.y && p.y <= rm.y + rm.length,
    ) || null;
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    layout();
    const view = hooks.getView();
    const { room, items, selectedId, badIds } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const W = room.width * scale;
    const L = room.length * scale;

    // Пол и сетка (тонкая — 50 см, толще — 1 м)
    ctx.fillStyle = '#fbfbf8';
    ctx.fillRect(ox, oy, W, L);
    ctx.lineWidth = 1;
    for (let cm = 50; cm < Math.max(room.width, room.length); cm += 50) {
      ctx.strokeStyle = cm % 100 === 0 ? '#e1e4e8' : '#eff1f3';
      if (cm < room.width) line(ox + cm * scale, oy, ox + cm * scale, oy + L);
      if (cm < room.length) line(ox, oy + cm * scale, ox + W, oy + cm * scale);
    }

    // Стены
    ctx.strokeStyle = '#37414b';
    ctx.lineWidth = 6;
    ctx.strokeRect(ox - 3, oy - 3, W + 6, L + 6);

    // Окно: светлый проём в стене с рамой
    if (view.window) {
      const r = windowRect(view.window, room);
      ctx.fillStyle = drag?.window ? '#9fd0f5' : '#cfe8fb';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#2f6db3';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.beginPath();
      if (r.w > r.h) {
        ctx.moveTo(r.x, r.y + r.h / 2);
        ctx.lineTo(r.x + r.w, r.y + r.h / 2);
      } else {
        ctx.moveTo(r.x + r.w / 2, r.y);
        ctx.lineTo(r.x + r.w / 2, r.y + r.h);
      }
      ctx.stroke();
    }

    // Размеры комнаты
    ctx.fillStyle = '#6b7785';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${room.width} ${view.cm}`, ox + W / 2, oy - 12);
    ctx.save();
    ctx.translate(ox - 12, oy + L / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${room.length} ${view.cm}`, 0, 0);
    ctx.restore();

    // Мебель: выбранный предмет рисуем последним, поверх остальных
    if (view.apartment) {
      drawApartment(view);
      return;
    }
    const order = [...items].sort((a, b) => (a.id === selectedId) - (b.id === selectedId));
    for (const it of order) {
      const r = rectOf(it);
      const x = ox + r.x * scale;
      const y = oy + r.y * scale;
      const w = r.w * scale;
      const l = r.l * scale;
      const bad = badIds.has(it.id);
      const sel = it.id === selectedId;
      ctx.fillStyle = bad ? 'rgba(229, 57, 53, 0.35)' : sel ? 'rgba(47, 109, 179, 0.28)' : 'rgba(47, 109, 179, 0.16)';
      ctx.fillRect(x, y, w, l);
      ctx.strokeStyle = bad ? '#c62828' : sel ? '#1d4f86' : '#2f6db3';
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.strokeRect(x, y, w, l);
      drawFront(it.rot, x, y, w, l, bad ? '#c62828' : '#1d4f86');

      // Подпись, если хватает места
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y + 2, Math.max(0, w - 4), Math.max(0, l - 4));
      ctx.clip();
      ctx.fillStyle = bad ? '#8e1b1b' : '#1f2933';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const size = Math.max(10, Math.min(14, Math.min(w, l) / 4));
      ctx.font = `600 ${size}px system-ui, sans-serif`;
      const lines = view.labelOf(it);
      if (l > size * 2.6) {
        ctx.fillText(lines[0], x + w / 2, y + l / 2 - size * 0.65);
        ctx.font = `${size - 1}px system-ui, sans-serif`;
        ctx.fillText(lines[1], x + w / 2, y + l / 2 + size * 0.65);
      } else if (l > size * 1.2) {
        ctx.fillText(lines[0], x + w / 2, y + l / 2);
      }
      ctx.restore();
    }
  }

  // Лицевая сторона предмета — толстая полоса вдоль края (0° — низ, 90° — слева, 180° — верх, 270° — справа)
  function drawFront(rot, x, y, w, l, color) {
    const t = Math.max(2, Math.min(5, Math.min(w, l) * 0.12));
    const inset = Math.min(w, l) * 0.12;
    ctx.fillStyle = color;
    if (rot === 90) ctx.fillRect(x + 2, y + inset, t, l - 2 * inset);
    else if (rot === 180) ctx.fillRect(x + inset, y + 2, w - 2 * inset, t);
    else if (rot === 270) ctx.fillRect(x + w - 2 - t, y + inset, t, l - 2 * inset);
    else ctx.fillRect(x + inset, y + l - 2 - t, w - 2 * inset, t);

    // Стрелка «куда смотрит» лицевая сторона: от полосы наружу из центра края
    const dir = { 0: [0, 1], 90: [-1, 0], 180: [0, -1], 270: [1, 0] }[rot] ?? [0, 1];
    const s = Math.max(5, Math.min(11, Math.min(w, l) * 0.22));
    const cx = x + w / 2 + dir[0] * (w / 2 - t - 4 - s);
    const cy = y + l / 2 + dir[1] * (l / 2 - t - 4 - s);
    if (Math.min(w, l) < 3 * s) return; // слишком мелко — хватает полосы
    const [dx, dy] = dir;
    ctx.beginPath();
    ctx.moveTo(cx + dx * s, cy + dy * s);                        // остриё
    ctx.lineTo(cx - dx * s * 0.2 - dy * s, cy - dy * s * 0.2 + dx * s);
    ctx.lineTo(cx - dx * s * 0.2 + dy * s, cy - dy * s * 0.2 - dx * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawApartment(view) {
    const { apartment, selectedId, badIds, activeRoomId } = view;
    // Перерисовываем фон поверх сетки одной комнаты
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);

    const W = apartment.width * scale;
    const L = apartment.length * scale;
    ctx.fillStyle = '#f3f2ed';
    ctx.fillRect(ox, oy, W, L);

    // Сетка 1 м по всей квартире
    ctx.lineWidth = 1;
    for (let cm = 50; cm < Math.max(apartment.width, apartment.length); cm += 50) {
      ctx.strokeStyle = cm % 100 === 0 ? '#e3e4e0' : '#ecece8';
      if (cm < apartment.width) line(ox + cm * scale, oy, ox + cm * scale, oy + L);
      if (cm < apartment.length) line(ox, oy + cm * scale, ox + W, oy + cm * scale);
    }

    // Комнаты: пол, стены, подпись и площадь
    for (const rm of apartment.rooms) {
      const rx = ox + rm.x * scale;
      const ry = oy + rm.y * scale;
      const rw = rm.width * scale;
      const rl = rm.length * scale;
      const isAct = rm.id === activeRoomId;

      ctx.fillStyle = isAct ? '#fffef9' : '#fbfbf8';
      ctx.fillRect(rx, ry, rw, rl);

      ctx.strokeStyle = isAct ? '#2f6db3' : '#37414b';
      ctx.lineWidth = isAct ? 5 : 4;
      ctx.strokeRect(rx, ry, rw, rl);

      // Дверные проёмы (белый разрыв стены + дуга открытой двери или полотно закрытой)
      for (const d of rm.doors || []) {
        const dw = (d.width || 90) * scale;
        const doff = (d.offset || 0) * scale;
        const isOpen = d.open !== false;
        ctx.fillStyle = '#fbfbf8';
        ctx.strokeStyle = isOpen ? '#9aa5b1' : '#7c4a2d';
        ctx.lineWidth = isOpen ? 1 : 3;
        if (d.side === 'top' || d.side === 'bottom') {
          const wy = d.side === 'top' ? ry - 4 : ry + rl - 4;
          ctx.fillRect(rx + doff, wy, dw, 8);
          ctx.beginPath();
          const hy = d.side === 'top' ? ry : ry + rl;
          if (isOpen) {
            ctx.arc(rx + doff, hy, dw * 0.75, d.side === 'top' ? 0 : -Math.PI / 2, d.side === 'top' ? Math.PI / 2 : 0);
          } else {
            ctx.moveTo(rx + doff, hy);
            ctx.lineTo(rx + doff + dw, hy);
          }
          ctx.stroke();
        } else {
          const wx = d.side === 'left' ? rx - 4 : rx + rw - 4;
          ctx.fillRect(wx, ry + doff, 8, dw);
          ctx.beginPath();
          const hx = d.side === 'left' ? rx : rx + rw;
          if (isOpen) {
            ctx.arc(hx, ry + doff, dw * 0.75, d.side === 'left' ? 0 : Math.PI / 2, d.side === 'left' ? Math.PI / 2 : Math.PI);
          } else {
            ctx.moveTo(hx, ry + doff);
            ctx.lineTo(hx, ry + doff + dw);
          }
          ctx.stroke();
        }
      }

      // Окна
      for (const win of rm.windows || []) {
        const r = windowRectIn(win, rm, rm.x, rm.y);
        ctx.fillStyle = '#cfe8fb';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = '#2f6db3';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      }

      // Мебель комнаты
      const items = [...(rm.items || [])].sort((a, b) => (a.id === selectedId) - (b.id === selectedId));
      for (const it of items) {
        const r = rectOf(it);
        const x = rx + r.x * scale;
        const y = ry + r.y * scale;
        const w = r.w * scale;
        const l = r.l * scale;
        const bad = badIds.has(it.id);
        const sel = it.id === selectedId;
        ctx.fillStyle = bad ? 'rgba(229, 57, 53, 0.35)' : sel ? 'rgba(47, 109, 179, 0.3)' : 'rgba(47, 109, 179, 0.14)';
        ctx.fillRect(x, y, w, l);
        ctx.strokeStyle = bad ? '#c62828' : sel ? '#1d4f86' : '#2f6db3';
        ctx.lineWidth = sel ? 2.5 : 1.2;
        ctx.strokeRect(x, y, w, l);
        drawFront(it.rot, x, y, w, l, bad ? '#c62828' : '#1d4f86');
      }

      // Подпись комнаты и площадь
      const area = ((rm.width * rm.length) / 10000).toFixed(1);
      const rName = view.roomNameOf ? view.roomNameOf(rm) : rm.type;
      ctx.save();
      ctx.fillStyle = isAct ? '#1d4f86' : '#334155';
      ctx.font = `600 ${Math.max(10, Math.min(13, rw / 8))}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${rName} (${area} м²)`, rx + 6, ry + 6);
      ctx.restore();
    }

    // Внешние размеры квартиры
    ctx.fillStyle = '#6b7785';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${apartment.width} ${view.cm}`, ox + W / 2, oy - 12);
    ctx.save();
    ctx.translate(ox - 12, oy + L / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${apartment.length} ${view.cm}`, 0, 0);
    ctx.restore();
  }

  function line(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
    ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
    ctx.stroke();
  }

  function hitDoor(p) {
    const view = hooks.getView();
    if (!view.apartment) return null;
    for (const rm of view.apartment.rooms) {
      for (const d of rm.doors || []) {
        const dw = d.width || 90;
        const doff = d.offset || 0;
        const dx = d.side === 'top' || d.side === 'bottom' ? rm.x + doff + dw / 2 : (d.side === 'left' ? rm.x : rm.x + rm.width);
        const dy = d.side === 'left' || d.side === 'right' ? rm.y + doff + dw / 2 : (d.side === 'top' ? rm.y : rm.y + rm.length);
        if (Math.hypot(p.x - dx, p.y - dy) <= 45) return d;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (evt) => {
    if (evt.button !== 0) return;
    const p = toCm(evt);
    if (hitWindow(evt)) {
      drag = { window: true, pointerId: evt.pointerId };
      try { canvas.setPointerCapture(evt.pointerId); } catch { /* без захвата тоже работает */ }
      canvas.style.cursor = 'grabbing';
      draw();
      return;
    }
    const door = hitDoor(p);
    if (door?.doorId && hooks.onToggleDoor) {
      hooks.onToggleDoor(door.doorId);
      return;
    }
    const found = hit(p);
    if (!found) {
      const rm = hitRoom(p);
      if (rm && hooks.onSelectRoom) hooks.onSelectRoom(rm.id);
      hooks.onSelect(null);
      return;
    }
    const { item: it, room: rm } = found;
    if (rm && hooks.onSelectRoom) hooks.onSelectRoom(rm.id);
    hooks.onSelect(it.id);
    const oxCm = rm ? rm.x : 0;
    const oyCm = rm ? rm.y : 0;
    drag = { id: it.id, roomId: rm?.id || null, dx: p.x - (oxCm + it.x), dy: p.y - (oyCm + it.y), pointerId: evt.pointerId };
    try { canvas.setPointerCapture(evt.pointerId); } catch { /* без захвата тоже работает */ }
    canvas.style.cursor = 'grabbing';
    hooks.onDragStart(it.id);
  });

  canvas.addEventListener('pointermove', (evt) => {
    const p = toCm(evt);
    if (drag?.window && evt.pointerId === drag.pointerId) {
      hooks.onWindowDrag(p);
      return;
    }
    if (drag && evt.pointerId === drag.pointerId) {
      // Привязка к 1 см
      const view = hooks.getView();
      const rm = drag.roomId && view.apartment ? view.apartment.rooms.find((r) => r.id === drag.roomId) : null;
      const oxCm = rm ? rm.x : 0;
      const oyCm = rm ? rm.y : 0;
      hooks.onDragMove(drag.id, Math.round(p.x - oxCm - drag.dx), Math.round(p.y - oyCm - drag.dy));
      return;
    }
    canvas.style.cursor = hitWindow(evt) || hit(p) ? 'grab' : 'default';
  });

  function endDrag(evt) {
    if (!drag || evt.pointerId !== drag.pointerId) return;
    const { id, window: wasWindow } = drag;
    drag = null;
    canvas.style.cursor = 'grab';
    if (wasWindow) draw();
    else hooks.onDragEnd(id);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  new ResizeObserver(draw).observe(canvas);

  return { draw, isDragging: () => drag !== null };
}
