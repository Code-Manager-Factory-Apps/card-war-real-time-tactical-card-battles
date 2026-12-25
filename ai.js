import { order } from './engine.js';
import { ground, route, visible } from './terrain.js';
import { types } from './data.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const alive = u => u && !u.routed && u.men > 0;
const isGun = u => u.type === 'gun';
const isHorse = u => u.type === 'horse';
const isCommander = u => u.type === 'cmd';
const isRanged = u => u.type === 'gun' || u.type === 'light' || u.type === 'gren';
const keyOf = u => `${u.id}`;

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function randomFactory(seed) {
  let n = seed >>> 0;
  return () => {
    n += 0x6d2b79f5;
    let t = n;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function battlefieldPlan(s) {
  if (s.aiPlan) return s.aiPlan;
  const b = s.battle || {};
  // A fresh session gets a fresh plan, while every unit keeps the same preferences
  // for the length of that battle. The battle id provides repeatable variety within
  // a session without coupling this module to the campaign or browser globals.
  const salt = `${b.id || b.title || 'field'}:${Math.random()}:${Date.now()}`;
  const rand = randomFactory(hash(salt));
  const reds = (s.units || []).filter(u => u.side === 'red');
  const blues = (s.units || []).filter(u => u.side === 'blue');
  const center = { x: 600, y: 400 };
  const redCenter = centroid(reds, center);
  const blueCenter = centroid(blues, { x: 600, y: 400 });
  const dx = blueCenter.x - redCenter.x;
  const dy = blueCenter.y - redCenter.y;
  const len = Math.hypot(dx, dy) || 1;
  const forward = { x: dx / len, y: dy / len };
  const flankSign = rand() < 0.5 ? -1 : 1;
  const aggression = 0.78 + rand() * 0.34;
  const flankBias = 0.28 + rand() * 0.55;
  const unit = {};
  for (const u of reds) {
    const r = randomFactory(hash(`${salt}:${u.id}`));
    unit[keyOf(u)] = {
      lane: (r() - 0.5) * 270,
      nerve: 0.86 + r() * 0.28,
      flank: r() < flankBias ? flankSign : -flankSign,
      role: isCommander(u) ? 'command' : isGun(u) ? 'battery' : 'line',
      reserve: false,
      assigned: false,
      rethinkAt: 0,
      objective: null
    };
  }
  const plan = { salt, aggression, flankBias, flankSign, forward, center: redCenter, unit, nextSweep: 0 };
  assignReserves(plan, reds, blues, s.battle?.terrain, rand);
  s.aiPlan = plan;
  return plan;
}

function centroid(units, fallback) {
  const live = units.filter(alive);
  if (!live.length) return fallback;
  return live.reduce((p, u) => ({ x: p.x + u.x / live.length, y: p.y + u.y / live.length }), { x: 0, y: 0 });
}

function assignReserves(plan, reds, blues, terrain, rand) {
  const sorted = reds.filter(u => !isCommander(u) && !isGun(u)).slice().sort((a, b) => dist(b, centroid(blues, b)) - dist(a, centroid(blues, a)));
  // Keep roughly one unit in five available for a second wave. Small armies still
  // commit their reserves early instead of leaving a card idle for the whole fight.
  const count = reds.length >= 5 ? Math.max(1, Math.floor(sorted.length * 0.2)) : 0;
  const high = terrain?.hills || [];
  const town = terrain?.town;
  for (let i = 0; i < sorted.length; i++) {
    const u = sorted[i];
    const info = plan.unit[keyOf(u)];
    if (i >= sorted.length - count) {
      info.reserve = true;
      if (town && rand() < 0.58) info.objective = { x: town[0], y: town[1] };
      else if (high.length) {
        const hill = high[Math.floor(rand() * high.length)];
        info.objective = { x: hill[0], y: hill[1] };
      }
    }
  }
}

function unitPlan(plan, u) {
  return plan.unit[keyOf(u)] || (plan.unit[keyOf(u)] = {
    lane: 0, nerve: 1, flank: plan.flankSign, role: isGun(u) ? 'battery' : isCommander(u) ? 'command' : 'line',
    reserve: false, assigned: false, rethinkAt: 0, objective: null
  });
}

function targetScore(u, e, plan, terrain) {
  const d = dist(u, e);
  const maxRange = Math.max(112, Number(u.range) || 0);
  const startingStrength = Number(e.maxMen) || Number(types?.[e.type]?.men) || Number(e.men) || 1;
  const weak = 1 - clamp((Number(e.men) || 0) / Math.max(1, startingStrength), 0, 1);
  const shaken = (100 - (Number(e.morale) || 0)) / 100;
  const gunBonus = isGun(e) ? (isHorse(u) ? 0.42 : 0.2) : 0;
  const commanderBonus = isCommander(e) ? 0.18 : 0;
  const flankDistance = d + (e.facing === undefined ? 0 : flankCost(u, e, plan));
  let pathPenalty = 0;
  if (terrain && route(terrain, u, e).length === 0 && ground(terrain, e.x, e.y) === 'water') pathPenalty = 1000;
  return d * (isHorse(u) ? 0.65 : 1) + flankDistance * plan.flankBias * 0.14 - weak * 72 - shaken * 38 - gunBonus * 120 - commanderBonus * 48 + pathPenalty;
}

function flankCost(u, e, plan) {
  const toU = Math.atan2(u.y - e.y, u.x - e.x);
  const delta = Math.atan2(Math.sin(toU - e.facing), Math.cos(toU - e.facing));
  const preferred = Math.abs(delta) > 1.65 ? 0 : Math.abs(Math.abs(delta) - Math.PI / 2);
  return preferred * 45 * plan.flankBias;
}

function chooseTarget(u, enemies, plan, terrain, currentId) {
  const possible = enemies.filter(alive).filter(e => !terrain || route(terrain, u, e).length || ground(terrain, e.x, e.y) !== 'water');
  if (!possible.length) return null;
  possible.sort((a, b) => targetScore(u, a, plan, terrain) - targetScore(u, b, plan, terrain));
  const current = possible.find(e => e.id === currentId);
  const best = possible[0];
  // Avoid target churn: only switch when the new target has a clear tactical edge.
  return current && targetScore(u, current, plan, terrain) <= targetScore(u, best, plan, terrain) + 115 ? current : best;
}

function hasActiveRaid(u, enemies) {
  if (u.order !== 'raid' || !u.target) return false;
  return enemies.some(e => e.id === u.target && alive(e));
}

function near(a, b, radius) { return dist(a, b) <= radius; }

function issue(s, u, verb, arg) {
  // Engine order() is intentionally the only route by which the AI mutates orders.
  order(s, u.id, verb, arg);
}

function travelPoint(terrain, from, destination) {
  if (!terrain) return destination;
  const waypoints = route(terrain, from, destination);
  // River routes return ford waypoints. Move to the first one, then let the next
  // AI pass issue the next leg once the unit has reached it.
  return waypoints?.length ? waypoints[0] : destination;
}

function pointAhead(u, plan, scale = 1) {
  const f = plan.forward;
  const side = { x: -f.y * plan.flankSign, y: f.x * plan.flankSign };
  const front = 170 + Math.abs(plan.unit[keyOf(u)]?.lane || 0) * 0.35;
  const lane = plan.unit[keyOf(u)]?.lane || 0;
  return { x: clamp(u.x + f.x * front * scale + side.x * lane, 36, 1164), y: clamp(u.y + f.y * front * scale + side.y * lane, 36, 764) };
}

function objectivePoint(info, u, blues, terrain) {
  if (info.objective && !info.assigned) return { ...info.objective };
  const target = centroid(blues, { x: 600, y: 400 });
  if (terrain?.town && !info.assigned) return { x: terrain.town[0], y: terrain.town[1] };
  if (terrain?.hills?.length && !info.assigned) {
    const hill = terrain.hills.slice().sort((a, b) => dist({ x: a[0], y: a[1] }, target) - dist({ x: b[0], y: b[1] }, target))[0];
    return { x: hill[0], y: hill[1] };
  }
  return target;
}

function actUnit(s, u, plan, friends, enemies, terrain) {
  const info = unitPlan(plan, u);
  if (!alive(u)) return;
  const now = Number(s.time) || 0;
  const target = chooseTarget(u, enemies, plan, terrain, u.target);
  const morale = Number(u.morale) || 0;
  const currentTarget = enemies.find(e => e.id === u.target && alive(e));

  // Retreating and raid commitments survive routine re-planning. Rally order is
  // also left alone until morale has actually recovered.
  if (u.order === 'withdraw') return;
  if (u.order === 'rally' && morale < 72) return;
  if (hasActiveRaid(u, enemies)) return;

  if (morale < 22 && !u.routed) {
    issue(s, u, 'withdraw');
    info.rethinkAt = now + 5;
    return;
  }
  if (morale < 55 && !isCommander(u)) {
    const commander = friends.filter(a => alive(a) && isCommander(a) && near(a, u, 260)).sort((a, b) => dist(a, u) - dist(b, u))[0];
    if (commander && now >= info.rethinkAt) {
      issue(s, u, 'rally');
      info.rethinkAt = now + 4;
      return;
    }
  }

  // A reserve first occupies a useful landmark. Once threatened or the battle
  // has lasted twelve seconds, it commits toward a flank or weak target.
  if (info.reserve && !info.assigned) {
    const objective = objectivePoint(info, u, enemies, terrain);
    const threatened = target && dist(u, target) < 280;
    if (!threatened && now < 12 && dist(u, objective) > 42) {
      issue(s, u, 'move', travelPoint(terrain, u, objective));
      info.assigned = true;
      info.rethinkAt = now + 4;
      return;
    }
    info.assigned = true;
  }

  if (!target) {
    if (u.order !== 'hold' && u.order !== 'move') issue(s, u, 'hold');
    return;
  }
  const d = dist(u, target);
  const reach = Math.max(112, Number(u.range) || 0);
  const gun = isGun(u);
  const commander = isCommander(u);
  const canSee = !visible || visible(terrain, u, target);

  if (gun) {
    const desired = Math.max(reach * 0.78, 175);
    if (canSee && d <= reach && d >= reach * 0.28) {
      if (u.order !== 'attack' || u.target !== target.id) issue(s, u, 'attack', target.id);
      return;
    }
    if (d < reach * 0.3 || !canSee) {
      const dx = u.x - target.x; const dy = u.y - target.y; const mag = Math.hypot(dx, dy) || 1;
      const pos = { x: clamp(target.x + dx / mag * desired, 36, 1164), y: clamp(target.y + dy / mag * desired, 36, 764) };
      if (now >= info.rethinkAt) { issue(s, u, 'move', travelPoint(terrain, u, pos)); info.rethinkAt = now + 3; }
      return;
    }
  }

  if (commander) {
    const shaken = friends.filter(a => alive(a) && !isCommander(a) && a.morale < 68 && near(a, u, 280));
    if (shaken.length && u.order !== 'rally') { issue(s, u, 'rally'); return; }
    const escort = friends.filter(a => alive(a) && !isCommander(a) && near(a, u, 260)).length;
    if (escort < 1 && now >= info.rethinkAt) {
      const guard = friends.filter(a => alive(a) && !isCommander(a)).sort((a, b) => dist(a, u) - dist(b, u))[0];
      if (guard) { issue(s, guard, 'move', { x: u.x + 82, y: u.y + 42 }); info.rethinkAt = now + 6; }
    }
    if (d < 200) { issue(s, u, 'move', pointAhead(u, plan, -0.5)); return; }
    if (u.order !== 'hold') issue(s, u, 'hold');
    return;
  }

  const closeEnough = d <= Math.max(reach * (isRanged ? 0.84 : 1.05), 112);
  if (closeEnough && canSee) {
    if (isHorse(u) && d < 160 && target.type === 'gun') {
      if (u.order !== 'raid' || u.target !== target.id) issue(s, u, 'raid', target.id);
    } else if (isHorse(u) && d < 250 && (target.morale < 62 || target.men < 65)) {
      if (u.order !== 'raid' || u.target !== target.id) issue(s, u, 'raid', target.id);
    } else if (u.order !== 'attack' || u.target !== target.id) issue(s, u, 'attack', target.id);
    return;
  }

  // Light troops keep a little standoff distance; mounted troops use the chosen
  // flank lane, while the line advances in a broad, randomized front.
  const standoff = u.type === 'light' ? Math.max(170, reach * 0.72) : 112;
  let destination;
  if (isHorse(u) && plan.flankBias > 0.35) {
    const side = { x: -plan.forward.y * info.flank, y: plan.forward.x * info.flank };
    destination = { x: target.x + side.x * 170 - plan.forward.x * 70, y: target.y + side.y * 170 - plan.forward.y * 70 };
  } else {
    const dx = u.x - target.x; const dy = u.y - target.y; const mag = Math.hypot(dx, dy) || 1;
    destination = { x: target.x + dx / mag * standoff, y: target.y + dy / mag * standoff };
    if (isRanged) { destination.x += plan.forward.x * info.lane * 0.28; destination.y += plan.forward.y * info.lane * 0.28; }
  }
  destination.x = clamp(destination.x, 36, 1164);
  destination.y = clamp(destination.y, 36, 764);
  const shouldMove = u.order !== 'move' || !u.path?.length || now >= info.rethinkAt || (currentTarget && target.id !== currentTarget.id);
  if (shouldMove && now >= info.rethinkAt) {
    issue(s, u, 'move', travelPoint(terrain, u, destination));
    info.rethinkAt = now + (isHorse(u) ? 2.8 : 3.8) * info.nerve;
  }
}

export function think(s) {
  if (!s || s.winner || !Array.isArray(s.units)) return;
  const reds = s.units.filter(u => u.side === 'red');
  const blues = s.units.filter(u => u.side === 'blue');
  if (!reds.length || !blues.length) return;
  const plan = battlefieldPlan(s);
  const terrain = s.battle?.terrain;
  const now = Number(s.time) || 0;

  // Scan the line periodically and release any uncommitted reserve once the
  // front is engaged. This keeps small forces from stalling behind landmarks.
  if (now >= plan.nextSweep) {
    const engaged = reds.some(u => alive(u) && u.order === 'attack' && u.target);
    if (engaged || now > 12) {
      for (const u of reds) if (unitPlan(plan, u).reserve) unitPlan(plan, u).assigned = true;
    }
    plan.nextSweep = now + 2.4;
  }
  for (const u of reds) actUnit(s, u, plan, reds, blues, terrain);
}
