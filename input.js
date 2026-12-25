const WORLD_W = 1200;
const WORLD_H = 800;
const DRAG_PX = 9;
const HIT_PX = 44;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 3.5;
const POST_PINCH_MS = 420;

/** Install battlefield pointer and camera controls. Returns a complete disposer. */
export function bind(field, v, send) {
  if (!field || typeof send !== 'function') return () => {};

  const cam = v.cam;
  const pointers = new Map();
  let gesture = null;
  let pinch = null;
  let suppressUntil = 0;
  let disposed = false;
  const oldTouchAction = field.style.touchAction;
  const oldUserSelect = field.style.userSelect;
  field.style.touchAction = 'none';
  field.style.userSelect = 'none';

  function size() {
    const rect = field.getBoundingClientRect();
    return { width: Math.max(1, rect.width), height: Math.max(1, rect.height), rect };
  }

  function fitZoom(width, height) {
    return Math.min(width / WORLD_W, height / WORLD_H);
  }

  function clampCamera() {
    const { width, height } = size();
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(cam.z) || fitZoom(width, height)));
    cam.z = z;
    const visibleW = width / z;
    const visibleH = height / z;
    cam.x = visibleW >= WORLD_W ? WORLD_W / 2 : clamp(Number(cam.x) || WORLD_W / 2, visibleW / 2, WORLD_W - visibleW / 2);
    cam.y = visibleH >= WORLD_H ? WORLD_H / 2 : clamp(Number(cam.y) || WORLD_H / 2, visibleH / 2, WORLD_H - visibleH / 2);
  }

  function fit() {
    const { width, height } = size();
    cam.x = WORLD_W / 2;
    cam.y = WORLD_H / 2;
    cam.z = fitZoom(width, height);
    clampCamera();
  }

  function focus(unit) {
    if (!unit || !Number.isFinite(unit.x) || !Number.isFinite(unit.y)) return;
    const { width, height } = size();
    cam.x = unit.x;
    cam.y = unit.y;
    cam.z = Math.max(fitZoom(width, height), 1);
    clampCamera();
  }

  cam.fit = fit;
  cam.focus = focus;
  fit();

  function worldAt(clientX, clientY) {
    const { rect } = size();
    return {
      x: (clientX - rect.left - rect.width / 2) / cam.z + cam.x,
      y: (clientY - rect.top - rect.height / 2) / cam.z + cam.y,
    };
  }

  function screenPoint(clientX, clientY) {
    const { rect } = size();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function livingUnits() {
    return Array.isArray(v.s?.units) ? v.s.units.filter(unit => unit && unit.men > 0) : [];
  }

  function nearest(clientX, clientY) {
    const point = worldAt(clientX, clientY);
    const minimum = HIT_PX / (2 * cam.z);
    let best = null;
    let bestDist = Infinity;
    for (const unit of livingUnits()) {
      const dx = unit.x - point.x;
      const dy = unit.y - point.y;
      if (Math.abs(dx) > Math.max(54, minimum) || Math.abs(dy) > Math.max(34, minimum)) continue;
      const d = dx * dx + dy * dy;
      if (d <= bestDist) {
        bestDist = d;
        best = unit;
      }
    }
    return best;
  }

  function isHudTarget(target) {
    if (!(target instanceof Element)) return false;
    if (target.closest('#feed, button, input, select, textarea, a, [contenteditable="true"], [data-hud]')) return true;
    return target !== field && target.closest('#top, #dock, #modal') !== null;
  }

  function pinCenter(mid, world) {
    const { width, height } = size();
    cam.x = world.x - (mid.x - width / 2) / cam.z;
    cam.y = world.y - (mid.y - height / 2) / cam.z;
    clampCamera();
  }

  function startPinch() {
    const active = [...pointers.values()];
    if (active.length < 2) return;
    const a = active[0];
    const b = active[1];
    const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const { rect } = size();
    pinch = {
      ids: [a.id, b.id],
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      world: worldAt(midpoint.x + rect.left, midpoint.y + rect.top),
    };
    gesture = null;
    suppressUntil = Infinity;
  }

  function updatePinch() {
    if (!pinch) return;
    const a = pointers.get(pinch.ids[0]);
    const b = pointers.get(pinch.ids[1]);
    if (!a || !b) return;
    const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    cam.z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.z * distance / pinch.distance));
    pinCenter(midpoint, pinch.world);
    pinch.distance = distance;
  }

  function onPointerDown(event) {
    if (disposed || isHudTarget(event.target)) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try { field.setPointerCapture(event.pointerId); } catch { /* The pointer may already have ended. */ }
    const point = screenPoint(event.clientX, event.clientY);
    pointers.set(event.pointerId, { id: event.pointerId, x: point.x, y: point.y });
    if (pointers.size >= 2) {
      startPinch();
      return;
    }
    gesture = {
      id: event.pointerId,
      startX: point.x,
      startY: point.y,
      lastX: point.x,
      lastY: point.y,
      startWorld: worldAt(event.clientX, event.clientY),
      unit: nearest(event.clientX, event.clientY),
      dragged: false,
    };
  }

  function onPointerMove(event) {
    if (!pointers.has(event.pointerId)) return;
    event.preventDefault();
    const point = screenPoint(event.clientX, event.clientY);
    pointers.set(event.pointerId, { id: event.pointerId, x: point.x, y: point.y });
    if (pinch) {
      updatePinch();
      return;
    }
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = point.x - gesture.startX;
    const dy = point.y - gesture.startY;
    if (!gesture.dragged && Math.hypot(dx, dy) >= DRAG_PX) gesture.dragged = true;
    if (gesture.dragged && gesture.unit?.side !== 'blue') {
      cam.x -= (point.x - gesture.lastX) / cam.z;
      cam.y -= (point.y - gesture.lastY) / cam.z;
      clampCamera();
    }
    gesture.lastX = point.x;
    gesture.lastY = point.y;
  }

  function finishGesture(event, cancelled = false) {
    const tracked = pointers.has(event.pointerId);
    const wasPinching = Boolean(pinch);
    if (!tracked) return;
    const point = screenPoint(event.clientX, event.clientY);
    if (wasPinching) {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) {
        pinch = null;
        gesture = null;
        suppressUntil = Date.now() + POST_PINCH_MS;
      }
      return;
    }

    const active = gesture && gesture.id === event.pointerId ? gesture : null;
    pointers.delete(event.pointerId);
    gesture = null;
    if (cancelled || !active) return;
    if (active.dragged) {
      if (active.unit?.side === 'blue') {
        const destinationUnit = nearest(event.clientX, event.clientY);
        send('select', active.unit.id);
        if (destinationUnit && destinationUnit.side === 'red') send('enemy', destinationUnit.id);
        else send('move', worldAt(event.clientX, event.clientY));
      }
      return;
    }
    if (Date.now() < suppressUntil) return;
    const hit = nearest(event.clientX, event.clientY);
    if (hit) {
      if (hit.side === 'blue') {
        send('select', hit.id);
        if (68 * cam.z < HIT_PX) focus(hit);
      } else if (v.selected && hit.side === 'red') send('enemy', hit.id);
    } else if (v.selected) send('move', worldAt(event.clientX, event.clientY));
  }

  function onPointerUp(event) { finishGesture(event, false); }
  function onPointerCancel(event) { finishGesture(event, true); }

  function onWheel(event) {
    if (isHudTarget(event.target)) return;
    event.preventDefault();
    const anchor = worldAt(event.clientX, event.clientY);
    const { rect } = size();
    const mid = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const factor = Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.002);
    cam.z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.z * factor));
    pinCenter(mid, anchor);
  }

  function onLostCapture(event) {
    if (!pointers.has(event.pointerId)) return;
    finishGesture(event, true);
  }

  field.addEventListener('pointerdown', onPointerDown, { passive: false });
  field.addEventListener('pointermove', onPointerMove, { passive: false });
  field.addEventListener('pointerup', onPointerUp, { passive: false });
  field.addEventListener('pointercancel', onPointerCancel, { passive: false });
  field.addEventListener('lostpointercapture', onLostCapture);
  field.addEventListener('wheel', onWheel, { passive: false });
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => clampCamera()) : null;
  observer?.observe(field);
  window.addEventListener('resize', clampCamera, { passive: true });

  return () => {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    window.removeEventListener('resize', clampCamera);
    field.removeEventListener('pointerdown', onPointerDown);
    field.removeEventListener('pointermove', onPointerMove);
    field.removeEventListener('pointerup', onPointerUp);
    field.removeEventListener('pointercancel', onPointerCancel);
    field.removeEventListener('lostpointercapture', onLostCapture);
    field.removeEventListener('wheel', onWheel);
    pointers.clear();
    gesture = null;
    pinch = null;
    field.style.touchAction = oldTouchAction;
    field.style.userSelect = oldUserSelect;
    delete cam.fit;
    delete cam.focus;
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
