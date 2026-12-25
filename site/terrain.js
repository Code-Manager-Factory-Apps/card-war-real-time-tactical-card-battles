const WORLD_W = 1200;
const WORLD_H = 800;
const mapCache = new Map();

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function riverX(T) {
  return T?.river && Number.isFinite(T.river.x) ? T.river.x : 600;
}

function riverWidth(T) {
  return T?.river && Number.isFinite(T.river.width) ? T.river.width : 64;
}

function inCircle(x, y, item) {
  return item && Number.isFinite(item[0]) && Number.isFinite(item[1]) && Number.isFinite(item[2]) &&
    Math.hypot(x - item[0], y - item[1]) <= item[2];
}

function pointSegmentDistance(x, y, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d2 = dx * dx + dy * dy;
  const t = d2 ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / d2, 0, 1) : 0;
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

function onRoad(T, x, y) {
  for (const road of T?.roads || []) {
    if (!Array.isArray(road) || road.length < 2) continue;
    const width = Number.isFinite(road.width) ? road.width : 36;
    for (let i = 1; i < road.length; i++) {
      if (pointSegmentDistance(x, y, road[i - 1], road[i]) <= width / 2) return true;
    }
  }
  return false;
}

/** Return the gameplay surface at a world coordinate. */
export function ground(T, x, y) {
  const rx = riverX(T);
  const river = T?.river;
  const halfWidth = riverWidth(T) / 2;
  const ford = (T?.fords || []).find((entry) => Math.abs(y - entry[0]) <= (entry[1] || 120) / 2);

  // Fords are the only traversable part of the river and override its water.
  if (river && Math.abs(x - rx) <= halfWidth && ford) return 'ford';
  if (river && Math.abs(x - rx) <= halfWidth) return 'water';
  if (T?.town && inCircle(x, y, [T.town[0], T.town[1], T.town[2] || 72])) return 'town';
  if ((T?.woods || []).some((wood) => inCircle(x, y, wood))) return 'woods';
  if ((T?.hills || []).some((hill) => inCircle(x, y, hill))) return 'hill';
  if (onRoad(T, x, y)) return 'road';
  return 'open';
}

function fordCenter(T, y) {
  const entries = (T?.fords || []).filter((f) => Number.isFinite(f[0]));
  if (!entries.length) return null;
  return entries.reduce((best, f) => Math.abs(f[0] - y) < Math.abs(best[0] - y) ? f : best)[0];
}

function endpointSafe(T, p) {
  return Number.isFinite(p?.x) && Number.isFinite(p?.y) && ground(T, p.x, p.y) !== 'water';
}

/** Whether a clear line can be seen between two world points. */
export function visible(T, a, b) {
  const span = distance(a, b);
  const steps = Math.max(2, Math.ceil(span / 12));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    if ((T?.woods || []).some((wood) => inCircle(x, y, wood))) return false;
  }
  return true;
}

/**
 * Return traversable waypoints excluding the start. Cross-river paths are
 * forced through a ford, including when either unit begins in its shallows.
 */
export function route(T, a, b) {
  if (!endpointSafe(T, a) || !endpointSafe(T, b)) return [];
  if (!T?.river) return [{ x: b.x, y: b.y }];

  const rx = riverX(T);
  const half = riverWidth(T) / 2;
  const ax = a.x - rx;
  const bx = b.x - rx;
  const aInRiver = Math.abs(ax) <= half;
  const bInRiver = Math.abs(bx) <= half;

  // Same bank or a path entirely in a ford needs no extra crossing waypoint.
  if (!aInRiver && !bInRiver && Math.sign(ax) === Math.sign(bx)) {
    return [{ x: b.x, y: b.y }];
  }
  if (aInRiver && bInRiver) {
    const startFord = (T.fords || []).some((f) => Math.abs(a.y - f[0]) <= (f[1] || 120) / 2);
    const endFord = (T.fords || []).some((f) => Math.abs(b.y - f[0]) <= (f[1] || 120) / 2);
    return startFord && endFord && Math.abs(a.y - b.y) <= 120 ? [{ x: b.x, y: b.y }] : [];
  }

  const y = fordCenter(T, (a.y + b.y) / 2);
  if (y === null) return [];
  // The chosen ford is a continuous 120-unit safe corridor through the river.
  if (Math.abs(a.y - y) > 60 && aInRiver) return [];
  if (Math.abs(b.y - y) > 60 && bInRiver) return [];
  const crossing = { x: rx, y };
  if (aInRiver) {
    const side = Math.sign(b.x - rx) || (ax < 0 ? -1 : 1);
    const exit = { x: rx + side * (half + 1), y };
    return [exit, { x: b.x, y: b.y }];
  }
  return [crossing, { x: b.x, y: b.y }];
}

function hashString(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function random(seed) {
  let n = seed >>> 0;
  return () => {
    n += 0x6D2B79F5;
    let t = n;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function paintBase(ctx, rng) {
  ctx.fillStyle = '#9cae78';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Seeded, translucent wash marks make the sage ground feel painted while
  // retaining the flat surface colors used by the gameplay terrain sampler.
  for (let i = 0; i < 1450; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const r = 5 + rng() * 25;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(217,215,157,.10)' : 'rgba(51,81,59,.075)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1.2 + rng()), r * 0.32, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(45,68,49,.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 260; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2 + rng() * 5, y - 1 - rng() * 4);
    ctx.stroke();
  }
}

function paintHills(ctx, T) {
  for (const [x, y, r] of T?.hills || []) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(50,66,51,.18)';
    ctx.beginPath(); ctx.ellipse(4, 7, r * 1.06, r * .79, -.2, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createRadialGradient(-r * .26, -r * .35, r * .05, 0, 0, r);
    grad.addColorStop(0, '#d4cc91'); grad.addColorStop(.52, '#b8bc7f'); grad.addColorStop(1, '#849b68');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * .74, -.12, 0, Math.PI * 2); ctx.fill();
    // Fine broken contour hatching follows each relief ring.
    for (let ring = .28; ring < .94; ring += .17) {
      ctx.strokeStyle = ring < .6 ? 'rgba(82,96,60,.40)' : 'rgba(248,232,174,.48)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-r * .08, -r * .11, r * ring, r * ring * .69, -.12, .18, Math.PI * 1.82);
      ctx.stroke();
      for (let k = 0; k < 15; k++) {
        const a = (k / 15) * Math.PI * 1.65 + .2;
        const px = Math.cos(a) * r * ring * .94;
        const py = Math.sin(a) * r * ring * .64;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * 4, py + Math.sin(a) * 3); ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function paintWoods(ctx, T, rng) {
  for (const [x, y, r] of T?.woods || []) {
    ctx.fillStyle = 'rgba(31,53,40,.26)';
    ctx.beginPath(); ctx.ellipse(x + 4, y + 7, r * 1.05, r * .76, .1, 0, Math.PI * 2); ctx.fill();
    const count = Math.max(18, Math.floor(r * 1.18));
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * r * .91;
      const tx = x + Math.cos(angle) * rad;
      const ty = y + Math.sin(angle) * rad * .72;
      const crown = 5 + rng() * Math.max(4, r * .12);
      ctx.fillStyle = `rgba(27,48,37,${.16 + rng() * .18})`;
      ctx.beginPath(); ctx.ellipse(tx + crown * .35, ty + crown * .55, crown * 1.12, crown * .72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ['#49694c', '#55724e', '#607950', '#3f6048'][Math.floor(rng() * 4)];
      ctx.beginPath(); ctx.arc(tx, ty, crown, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(192,190,126,.23)';
      ctx.beginPath(); ctx.arc(tx - crown * .28, ty - crown * .3, crown * .36, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function strokePolyline(ctx, points, width, color) {
  if (!points || points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
}

function paintRiver(ctx, T, rng) {
  if (!T?.river) return;
  const x = riverX(T);
  const width = riverWidth(T);
  ctx.fillStyle = 'rgba(48,78,67,.18)';
  ctx.fillRect(x - width / 2 - 6, 0, width + 12, WORLD_H);
  const water = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
  water.addColorStop(0, '#477e8b'); water.addColorStop(.5, '#6399a0'); water.addColorStop(1, '#477984');
  ctx.fillStyle = water; ctx.fillRect(x - width / 2, 0, width, WORLD_H);
  for (let i = 0; i < 245; i++) {
    const yy = rng() * WORLD_H;
    const xx = x - width * .42 + rng() * width * .84;
    const len = 4 + rng() * 17;
    ctx.strokeStyle = rng() > .47 ? 'rgba(208,224,202,.38)' : 'rgba(39,81,88,.28)';
    ctx.lineWidth = .8 + rng() * 1.5;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + len * .5, yy - 1, xx + len, yy + rng() * 2); ctx.stroke();
  }
  for (const f of T.fords || []) {
    const fy = f[0];
    const height = f[1] || 120;
    ctx.fillStyle = 'rgba(225,213,155,.92)';
    ctx.fillRect(x - width / 2 - 1, fy - height / 2, width + 2, height);
    ctx.fillStyle = 'rgba(245,231,184,.48)';
    for (let i = 0; i < 10; i++) {
      const yy = fy - height * .42 + i * height * .09;
      ctx.beginPath(); ctx.ellipse(x + Math.sin(i * 1.6) * 8, yy, 24 + (i % 3) * 5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(92,118,103,.42)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - width / 2, fy - height / 2); ctx.lineTo(x - width / 2, fy + height / 2); ctx.moveTo(x + width / 2, fy - height / 2); ctx.lineTo(x + width / 2, fy + height / 2); ctx.stroke();
  }
}

function paintRoads(ctx, T) {
  for (const road of T?.roads || []) {
    const width = Number.isFinite(road.width) ? road.width : 36;
    strokePolyline(ctx, road, width + 5, 'rgba(73,72,52,.20)');
    strokePolyline(ctx, road, width, '#d2c49a');
    strokePolyline(ctx, road, width * .53, 'rgba(238,220,171,.68)');
    ctx.save(); ctx.setLineDash([3, 10]);
    strokePolyline(ctx, road, 1, 'rgba(126,107,73,.34)');
    ctx.restore();
  }
}

function paintTown(ctx, T, rng) {
  if (!T?.town) return;
  const [x, y, radius = 72] = T.town;
  ctx.fillStyle = 'rgba(47,54,43,.23)';
  ctx.beginPath(); ctx.arc(x + 3, y + 5, radius + 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(219,202,157,.92)';
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8f7955'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, radius - 1, 0, Math.PI * 2); ctx.stroke();
  // Two lanes and compact, individually tiled roofs.
  strokePolyline(ctx, [[x - radius * .82, y + 7], [x + radius * .82, y + 7]], 7, '#c4b38a');
  strokePolyline(ctx, [[x + 5, y - radius * .78], [x + 5, y + radius * .8]], 7, '#c4b38a');
  const roofs = ['#985b45', '#a96d4d', '#81574a', '#b57a53', '#8e654d'];
  for (let i = 0; i < 17; i++) {
    const angle = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * radius * .67;
    const hx = x + Math.cos(angle) * rad;
    const hy = y + Math.sin(angle) * rad * .76;
    const w = 12 + rng() * 10;
    const h = 9 + rng() * 8;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate((Math.floor(rng() * 4) * Math.PI) / 2);
    ctx.fillStyle = 'rgba(52,47,38,.22)'; ctx.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
    ctx.fillStyle = '#d5c69c'; ctx.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
    ctx.fillStyle = roofs[i % roofs.length]; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(233,187,129,.45)'; ctx.lineWidth = .7;
    for (let ty = -h / 2 + 3; ty < h / 2; ty += 3) { ctx.beginPath(); ctx.moveTo(-w / 2 + 1, ty); ctx.lineTo(w / 2 - 1, ty); ctx.stroke(); }
    ctx.restore();
  }
}

function drawMap(ctx, T, seed) {
  const rng = random(seed);
  paintBase(ctx, rng);
  paintHills(ctx, T);
  paintWoods(ctx, T, rng);
  paintRiver(ctx, T, rng);
  paintRoads(ctx, T);
  paintTown(ctx, T, rng);
  // Quiet edge vignette keeps the map legible beneath the unit cards.
  const edge = ctx.createRadialGradient(600, 400, 280, 600, 400, 760);
  edge.addColorStop(0, 'rgba(28,38,33,0)'); edge.addColorStop(1, 'rgba(28,38,33,.13)');
  ctx.fillStyle = edge; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
}

/** Paint deterministic, cached relief artwork in 1200×800 world coordinates. */
export function paintTerrain(ctx, T) {
  const key = JSON.stringify(T || {});
  let image = mapCache.get(key);
  if (!image) {
    const canvas = document.createElement('canvas');
    canvas.width = WORLD_W;
    canvas.height = WORLD_H;
    const cachedContext = canvas.getContext('2d');
    if (!cachedContext) return;
    drawMap(cachedContext, T || {}, hashString(key));
    image = canvas;
    mapCache.set(key, image);
    if (mapCache.size > 10) mapCache.delete(mapCache.keys().next().value);
  }
  ctx.drawImage(image, 0, 0);
}
