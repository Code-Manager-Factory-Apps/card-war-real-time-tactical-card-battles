import { types } from './data.js';
import { ground, visible, route } from './terrain.js';

const WORLD_W = 1200;
const WORLD_H = 800;
const CONTACT_DIST = 112;
const FRIENDLY_SEP = 76;
const RALLY_RADIUS = 240;
const RALLY_COOLDOWN = 15;
const SKIRMISH_RETREAT_DIST = 155;
const TIME_LIMIT = 900;
const TOWN_RADIUS = 72;
const MAX_LOG = 80;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function turnToward(cur, target, maxStep) {
  const diff = normAngle(target - cur);
  if (Math.abs(diff) <= maxStep) return normAngle(target);
  return normAngle(cur + Math.sign(diff) * maxStep);
}

function fmtTime(t) {
  const sec = Math.max(0, Math.floor(t));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function addLog(s, msg) {
  s.log.unshift(`[${fmtTime(s.time)}] ${msg}`);
  if (s.log.length > MAX_LOG) s.log.length = MAX_LOG;
}

function logThrottled(s, u, key, msg, interval = 10) {
  if (!u._logCool) u._logCool = {};
  const last = u._logCool[key] ?? -99;
  if (s.time - last >= interval) {
    u._logCool[key] = s.time;
    addLog(s, msg);
  }
}

function isCavalry(type) {
  return type === 'horse' || type === 'heavy';
}

function isInfantry(type) {
  return type === 'line' || type === 'gren';
}

function avgCenter(army, side) {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const row of army) {
    if (row[0] === side) {
      sx += row[3];
      sy += row[4];
      n++;
    }
  }
  return n ? { x: sx / n, y: sy / n } : null;
}

/**
 * Create initial simulation state from a battle definition.
 */
export function create(B) {
  const army = B?.army || [];
  const blueCenter = avgCenter(army, 'blue') || { x: 200, y: 400 };
  const redCenter = avgCenter(army, 'red') || { x: 1000, y: 400 };

  const units = army.map((row, idx) => {
    const [side, type, name, x, y] = row;
    const spec = types[type] || types.line;
    const enemyCenter = side === 'blue' ? redCenter : blueCenter;
    const facing = Math.atan2(enemyCenter.y - y, enemyCenter.x - x);
    return {
      id: `${side}-${idx}`,
      side,
      type,
      name,
      x,
      y,
      men: spec.men,
      morale: 100,
      facing,
      order: 'hold',
      target: null,
      path: [],
      cool: 0,
      routed: false,
      loss: 0,
      hitAt: -99,
      _rallyCool: 0,
      _raidPhase: null,
      _raidOrigin: null,
      _steady: 0,
      _logCool: {},
    };
  });

  const s = {
    battle: B,
    time: 0,
    units,
    log: [],
    winner: null,
    reason: '',
  };
  addLog(s, `${B?.title || 'Battle'} begins.`);
  return s;
}

function computeWithdrawPoint(s, u) {
  const T = s.battle.terrain;
  const homeX = u.side === 'blue' ? 72 : WORLD_W - 72;
  let nearest = null;
  let bestD = Infinity;
  for (const e of s.units) {
    if (e.side !== u.side && e.men > 0) {
      const d = dist(u, e);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }
  }

  let dx = homeX - u.x;
  let dy = 0;
  if (nearest && bestD > 1) {
    dx = (u.x - nearest.x) * 0.7 + (homeX - u.x) * 0.3;
    dy = (u.y - nearest.y) * 0.7;
  }
  const len = Math.hypot(dx, dy) || 1;
  const dest = {
    x: clamp(u.x + (dx / len) * 220, 36, WORLD_W - 36),
    y: clamp(u.y + (dy / len) * 220, 36, WORLD_H - 36),
  };

  let path = route(T, { x: u.x, y: u.y }, dest);
  if (path && path.length > 0) return path;

  const fallback = { x: homeX, y: clamp(u.y, 48, WORLD_H - 48) };
  path = route(T, { x: u.x, y: u.y }, fallback);
  return path && path.length > 0 ? path : [fallback];
}

/**
 * Issue a tactical order to unit `id`.
 */
export function order(s, id, verb, arg) {
  if (!s || s.winner) return false;
  const u = s.units.find((x) => x.id === id);
  if (!u || u.men <= 0 || u.routed) return false;

  const T = s.battle.terrain;

  switch (verb) {
    case 'move': {
      if (!arg || !Number.isFinite(arg.x) || !Number.isFinite(arg.y)) return false;
      const dest = {
        x: clamp(arg.x, 32, WORLD_W - 32),
        y: clamp(arg.y, 32, WORLD_H - 32),
      };
      if (ground(T, dest.x, dest.y) === 'water') return false;
      const path = route(T, { x: u.x, y: u.y }, dest);
      if (!path || path.length === 0) {
        if (dist(u, dest) < 6) {
          u.order = 'hold';
          u.target = null;
          u.path = [];
          u._raidPhase = null;
          u._raidOrigin = null;
          return true;
        }
        return false;
      }
      u.order = 'move';
      u.target = null;
      u.path = path;
      u._raidPhase = null;
      u._raidOrigin = null;
      return true;
    }

    case 'attack': {
      const tgt = s.units.find((x) => x.id === arg && x.men > 0 && x.side !== u.side);
      if (!tgt) return false;
      u.order = 'attack';
      u.target = tgt.id;
      u.path = route(T, { x: u.x, y: u.y }, { x: tgt.x, y: tgt.y }) || [];
      u._raidPhase = null;
      u._raidOrigin = null;
      return true;
    }

    case 'raid': {
      const tgt = s.units.find((x) => x.id === arg && x.men > 0 && x.side !== u.side);
      if (!tgt) return false;
      if (!isCavalry(u.type)) {
        u.order = 'attack';
        u.target = tgt.id;
        u.path = route(T, { x: u.x, y: u.y }, { x: tgt.x, y: tgt.y }) || [];
        u._raidPhase = null;
        u._raidOrigin = null;
        return true;
      }
      u.order = 'raid';
      u.target = tgt.id;
      u._raidPhase = 'charge';
      u._raidOrigin = { x: u.x, y: u.y };
      u.path = route(T, { x: u.x, y: u.y }, { x: tgt.x, y: tgt.y }) || [];
      return true;
    }

    case 'hold': {
      u.order = 'hold';
      u.target = null;
      u.path = [];
      u._raidPhase = null;
      u._raidOrigin = null;
      return true;
    }

    case 'withdraw': {
      u.order = 'withdraw';
      u.target = null;
      u.path = computeWithdrawPoint(s, u);
      u._raidPhase = null;
      u._raidOrigin = null;
      return true;
    }

    case 'rally': {
      if (u.type !== 'cmd') return false;
      if ((u._rallyCool || 0) > 0) return false;
      let rallied = 0;
      for (const f of s.units) {
        if (f.side === u.side && f.men > 0 && dist(u, f) <= RALLY_RADIUS) {
          f.morale = Math.min(100, f.morale + 25);
          if (f.routed && f.morale >= 35) {
            f.routed = false;
            f.order = 'hold';
            f.path = [];
          }
          rallied++;
        }
      }
      u._rallyCool = RALLY_COOLDOWN;
      addLog(s, `${u.name} rallies ${rallied > 1 ? 'nearby regiments' : 'the line'}!`);
      return true;
    }

    default:
      return false;
  }
}

function terrainSpeedMult(T, u, nextPt) {
  const gHere = ground(T, u.x, u.y);
  const gNext = nextPt ? ground(T, nextPt.x, nextPt.y) : gHere;

  let mult = 1.0;
  if (gHere === 'road' || gNext === 'road') {
    mult = 1.38;
  }
  if (gNext === 'hill' && gHere !== 'hill') {
    mult = Math.min(mult, 0.65);
  } else if (gHere === 'hill') {
    mult = Math.min(mult, 0.8);
  }
  if (gHere === 'woods' || gNext === 'woods') {
    mult = Math.min(mult, isCavalry(u.type) ? 0.52 : 0.78);
  }
  if (gHere === 'ford' || gNext === 'ford') {
    mult = Math.min(mult, 0.6);
  }
  if (gNext === 'water') {
    mult = Math.min(mult, 0.35);
  }
  if (u.routed) mult *= 1.2;
  return mult;
}

function stepAlongPath(T, u, dt, turnRate = 3.2) {
  while (u.path.length > 0 && dist(u, u.path[0]) <= 10) {
    u.path.shift();
  }
  if (u.path.length === 0) return false;

  const wp = u.path[0];
  const spec = types[u.type] || types.line;
  const speed = spec.speed * terrainSpeedMult(T, u, wp);
  const dx = wp.x - u.x;
  const dy = wp.y - u.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.001) {
    const step = Math.min(d, speed * dt);
    const nx = clamp(u.x + (dx / d) * step, 24, WORLD_W - 24);
    const ny = clamp(u.y + (dy / d) * step, 24, WORLD_H - 24);
    if (ground(T, nx, ny) !== 'water' || ground(T, u.x, u.y) === 'water') {
      u.x = nx;
      u.y = ny;
    }
    u.facing = turnToward(u.facing, Math.atan2(dy, dx), turnRate * dt);
  }
  return true;
}

function nearestEnemyInfo(s, u) {
  let nearest = null;
  let bestD = Infinity;
  for (const e of s.units) {
    if (e.side !== u.side && e.men > 0) {
      const d = dist(u, e);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }
  }
  return { enemy: nearest, dist: bestD };
}

function applyFriendlySeparation(T, units) {
  const n = units.length;
  for (let i = 0; i < n; i++) {
    const a = units[i];
    if (a.men <= 0) continue;
    for (let j = i + 1; j < n; j++) {
      const b = units[j];
      if (b.men <= 0 || a.side !== b.side) continue;
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let d = Math.hypot(dx, dy);
      if (d < FRIENDLY_SEP) {
        if (d < 0.01) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const push = (FRIENDLY_SEP - d) * 0.35;
        const px = (dx / d) * push;
        const py = (dy / d) * push;

        const ax = clamp(a.x + px, 24, WORLD_W - 24);
        const ay = clamp(a.y + py, 24, WORLD_H - 24);
        if (ground(T, ax, ay) !== 'water') {
          a.x = ax;
          a.y = ay;
        }
        const bx = clamp(b.x - px, 24, WORLD_W - 24);
        const by = clamp(b.y - py, 24, WORLD_H - 24);
        if (ground(T, bx, by) !== 'water') {
          b.x = bx;
          b.y = by;
        }
      }
    }
  }
}

function addPending(pending, id, dmg, moraleDmg) {
  if (!pending[id]) pending[id] = { dmg: 0, moraleDmg: 0 };
  pending[id].dmg += dmg;
  pending[id].moraleDmg += moraleDmg;
}

/**
 * Advance simulation by `dt` seconds.
 */
export function tick(s, dt) {
  if (!s || s.winner || dt <= 0) return;
  const stepDt = Math.min(dt, 0.25);
  s.time += stepDt;
  const T = s.battle.terrain;

  // 1. Timers, steady state, and passive morale recovery
  for (const u of s.units) {
    if (u.men <= 0) continue;
    u.cool = Math.max(0, u.cool - stepDt);
    u._rallyCool = Math.max(0, (u._rallyCool || 0) - stepDt);
    u._steady = u.order === 'hold' && !u.routed ? Math.min(5, (u._steady || 0) + stepDt) : 0;

    const { dist: enemyDist } = nearestEnemyInfo(s, u);
    if (!u.routed && enemyDist > CONTACT_DIST && s.time - u.hitAt > 4) {
      let cmdNear = false;
      for (const f of s.units) {
        if (f.side === u.side && f.men > 0 && !f.routed && f.type === 'cmd' && dist(u, f) <= RALLY_RADIUS) {
          cmdNear = true;
          break;
        }
      }
      u.morale = Math.min(100, u.morale + (cmdNear ? 5 : 2.5) * stepDt);
    } else if (u.routed && enemyDist > 210) {
      u.morale = Math.min(100, u.morale + 1.8 * stepDt);
      if (u.morale >= 45) {
        u.routed = false;
        u.order = 'hold';
        u.path = [];
        addLog(s, `${u.name} reforms!`);
      }
    }
  }

  // 2. Movement, pursuit, skirmisher retreat, charge & return
  for (const u of s.units) {
    if (u.men <= 0) continue;
    const spec = types[u.type] || types.line;

    if (u.routed) {
      if (!u.path || u.path.length === 0) {
        u.path = computeWithdrawPoint(s, u);
      }
      stepAlongPath(T, u, stepDt, 4.0);
      continue;
    }

    // Skirmisher auto-retreat when enemies get too close
    if (u.type === 'light' && (u.order === 'hold' || u.order === 'attack')) {
      const { enemy, dist: eDist } = nearestEnemyInfo(s, u);
      if (enemy && eDist < SKIRMISH_RETREAT_DIST && eDist > 1) {
        const dx = u.x - enemy.x;
        const dy = u.y - enemy.y;
        const speed = spec.speed * terrainSpeedMult(T, u, null);
        const nx = clamp(u.x + (dx / eDist) * speed * stepDt, 28, WORLD_W - 28);
        const ny = clamp(u.y + (dy / eDist) * speed * stepDt, 28, WORLD_H - 28);
        if (ground(T, nx, ny) !== 'water') {
          u.x = nx;
          u.y = ny;
        }
        u.facing = turnToward(u.facing, Math.atan2(enemy.y - u.y, enemy.x - u.x), 4.0 * stepDt);
        continue;
      }
    }

    if (u.order === 'raid') {
      const tgt = s.units.find((x) => x.id === u.target && x.men > 0);
      if (u._raidPhase === 'charge') {
        if (!tgt) {
          u._raidPhase = 'return';
          u.path = u._raidOrigin ? route(T, u, u._raidOrigin) || [u._raidOrigin] : [];
        } else {
          const d = dist(u, tgt);
          if (d > CONTACT_DIST - 6) {
            const lastWp = u.path[u.path.length - 1];
            if (!lastWp || dist(lastWp, tgt) > 28) {
              u.path = route(T, { x: u.x, y: u.y }, { x: tgt.x, y: tgt.y }) || [{ x: tgt.x, y: tgt.y }];
            }
            stepAlongPath(T, u, stepDt, 4.0);
          } else {
            u.facing = turnToward(u.facing, Math.atan2(tgt.y - u.y, tgt.x - u.x), 5.0 * stepDt);
          }
        }
      } else if (u._raidPhase === 'return') {
        if (!stepAlongPath(T, u, stepDt, 4.0) || (u._raidOrigin && dist(u, u._raidOrigin) <= 24)) {
          u.order = 'hold';
          u.target = null;
          u.path = [];
          u._raidPhase = null;
          u._raidOrigin = null;
        }
      }
    } else if (u.order === 'attack') {
      const tgt = s.units.find((x) => x.id === u.target && x.men > 0);
      if (!tgt) {
        u.order = 'hold';
        u.target = null;
        u.path = [];
      } else {
        const d = dist(u, tgt);
        const isRanged = spec.range > CONTACT_DIST;
        const canFireNow = isRanged && d <= spec.range * 0.92 && visible(T, u, tgt);
        if (canFireNow || d <= CONTACT_DIST - 8) {
          u.facing = turnToward(u.facing, Math.atan2(tgt.y - u.y, tgt.x - u.x), 4.0 * stepDt);
        } else {
          const lastWp = u.path[u.path.length - 1];
          if (!lastWp || dist(lastWp, tgt) > 28) {
            u.path = route(T, { x: u.x, y: u.y }, { x: tgt.x, y: tgt.y }) || [{ x: tgt.x, y: tgt.y }];
          }
          stepAlongPath(T, u, stepDt, 3.5);
        }
      }
    } else if (u.order === 'move' || u.order === 'withdraw') {
      if (!stepAlongPath(T, u, stepDt, 3.5)) {
        u.order = 'hold';
      }
    } else if (u.order === 'hold') {
      const { enemy, dist: eDist } = nearestEnemyInfo(s, u);
      if (enemy && (eDist <= CONTACT_DIST || (eDist <= spec.range && visible(T, u, enemy)))) {
        u.facing = turnToward(u.facing, Math.atan2(enemy.y - u.y, enemy.x - u.x), 3.0 * stepDt);
      }
    }
  }

  applyFriendlySeparation(T, s.units);

  // 3. Simultaneous combat resolution (melee + ranged)
  const pending = {};
  const inMelee = new Set();

  // Melee contact pairs
  for (let i = 0; i < s.units.length; i++) {
    const a = s.units[i];
    if (a.men <= 0) continue;
    for (let j = i + 1; j < s.units.length; j++) {
      const b = s.units[j];
      if (b.men <= 0 || a.side === b.side) continue;
      if (dist(a, b) <= CONTACT_DIST) {
        inMelee.add(a.id);
        inMelee.add(b.id);

        const resolveMeleeStrike = (att, def) => {
          if (att.routed || att.cool > 0) return;
          const spec = types[att.type] || types.line;
          const strRatio = att.men / spec.men;
          const moraleFactor = 0.5 + 0.5 * (att.morale / 100);
          let dmg = spec.power * strRatio * moraleFactor * 0.9;
          let moraleShock = 4;

          // Facing: flank / rear bonus
          const angToAtt = Math.atan2(att.y - def.y, att.x - def.x);
          const diff = Math.abs(normAngle(angToAtt - def.facing));
          if (diff > (2 * Math.PI) / 3) {
            dmg *= 1.65;
            moraleShock += 10;
            logThrottled(s, att, `rear-${def.id}`, `${att.name} strikes ${def.name} in the rear!`, 10);
          } else if (diff > Math.PI / 3) {
            dmg *= 1.35;
            moraleShock += 6;
            logThrottled(s, att, `flank-${def.id}`, `${att.name} flanks ${def.name}!`, 10);
          }

          // Terrain modifiers
          const attG = ground(T, att.x, att.y);
          const defG = ground(T, def.x, def.y);
          if (defG === 'hill' && attG !== 'hill') {
            dmg *= 0.85;
            logThrottled(s, def, 'hill-def', `${def.name} Hill advantage: +15% defence`, 12);
          }
          if (defG === 'town' || defG === 'woods') {
            dmg *= 0.85;
          }
          if (isCavalry(att.type) && (attG === 'woods' || defG === 'woods')) {
            dmg *= 0.62;
          }

          // Unit counters & steady lines
          if (isCavalry(att.type) && def.type === 'gun') {
            dmg *= 1.75;
            moraleShock += 14;
            logThrottled(s, att, `cav-gun-${def.id}`, `${att.name} overruns ${def.name}!`, 10);
          }

          const defSteady = isInfantry(def.type) && def.order === 'hold' && !def.routed && diff <= Math.PI / 3;
          if (isCavalry(att.type)) {
            if (defSteady) {
              dmg *= 0.68;
              logThrottled(s, def, `steady-${att.id}`, `${def.name} holds steady against cavalry`, 10);
            } else if (attG !== 'woods' && defG !== 'woods' && (att.order === 'raid' || att.order === 'attack')) {
              dmg *= 1.4;
              moraleShock += 8;
            }
          }

          if (isInfantry(att.type) && att.order === 'hold' && isCavalry(def.type)) {
            dmg *= 1.45;
          }
          if (att.type === 'gren') dmg *= 1.2;
          if (att.type === 'gun') dmg *= 0.45;
          if (def.routed) {
            dmg *= 1.3;
            moraleShock += 6;
          }

          att.cool = spec.reload;
          att.lastStrike = { x: def.x, y: def.y };
          addPending(pending, def.id, dmg, moraleShock);

          // Trigger cavalry raid auto-return after delivering shock blow
          if (att.order === 'raid' && att._raidPhase === 'charge') {
            att._raidPhase = 'return';
            att.path = att._raidOrigin
              ? route(T, { x: att.x, y: att.y }, att._raidOrigin) || [att._raidOrigin]
              : [];
          }
        };

        resolveMeleeStrike(a, b);
        resolveMeleeStrike(b, a);
      }
    }
  }

  // Ranged volleys (respect line of sight)
  for (const att of s.units) {
    if (att.men <= 0 || att.routed || att.cool > 0 || inMelee.has(att.id)) continue;
    const spec = types[att.type] || types.line;
    if (spec.range <= CONTACT_DIST) continue;

    let def = null;
    if (att.target) {
      const cand = s.units.find((x) => x.id === att.target && x.men > 0 && x.side !== att.side);
      if (cand && dist(att, cand) <= spec.range && visible(T, att, cand)) {
        def = cand;
      }
    }
    if (!def) {
      let bestD = Infinity;
      for (const e of s.units) {
        if (e.side !== att.side && e.men > 0) {
          const d = dist(att, e);
          if (d <= spec.range && d < bestD && visible(T, att, e)) {
            bestD = d;
            def = e;
          }
        }
      }
    }
    if (!def) continue;

    const d = dist(att, def);
    att.facing = Math.atan2(def.y - att.y, def.x - att.x);

    const strRatio = att.men / spec.men;
    const moraleFactor = 0.55 + 0.45 * (att.morale / 100);
    const rangeFactor = 1.1 - 0.3 * clamp(d / spec.range, 0, 1);
    let dmg = spec.power * strRatio * moraleFactor * rangeFactor;
    let moraleShock = att.type === 'gun' ? 8 : 4.5;

    const attG = ground(T, att.x, att.y);
    const defG = ground(T, def.x, def.y);
    if (defG === 'woods') {
      dmg *= 0.65;
      logThrottled(s, def, 'woods-cover', `${def.name} takes cover in the woods`, 12);
    } else if (defG === 'hill' && attG !== 'hill') {
      dmg *= 0.85;
      logThrottled(s, def, 'hill-def', `${def.name} Hill advantage: +15% defence`, 12);
    } else if (defG === 'town') {
      dmg *= 0.75;
    }

    if (isInfantry(att.type) && att.order === 'hold' && isCavalry(def.type)) {
      dmg *= 1.35;
    }

    att.cool = spec.reload;
    att.lastStrike = { x: def.x, y: def.y };
    addPending(pending, def.id, dmg, moraleShock);
  }

  // Apply simultaneous losses & routs
  for (const u of s.units) {
    const p = pending[u.id];
    if (!p || u.men <= 0) continue;
    const dmg = Math.min(u.men, Math.max(1, Math.round(p.dmg)));
    u.men = Math.max(0, u.men - dmg);
    u.loss = dmg;
    u.hitAt = s.time;
    u.morale = Math.max(0, u.morale - p.moraleDmg);

    if (u.men <= 0) {
      u.routed = true;
      u.order = 'hold';
      u.target = null;
      u.path = [];
      u._raidPhase = null;
      addLog(s, `${u.name} destroyed! (-${dmg})`);
    } else if (!u.routed && u.morale <= 20) {
      u.routed = true;
      u.order = 'withdraw';
      u.target = null;
      u.path = computeWithdrawPoint(s, u);
      u._raidPhase = null;
      addLog(s, `${u.name} breaks and routs! (-${dmg})`);
    } else {
      addLog(s, `${u.name} loses ${dmg} ${dmg === 1 ? "soldier" : "soldiers"}`);
    }
  }

  // 4. Victory / Defeat check (60% broken or 900s town & strength tiebreak)
  const blueUnits = s.units.filter((u) => u.side === 'blue');
  const redUnits = s.units.filter((u) => u.side === 'red');
  const blueBroken = blueUnits.filter((u) => u.men <= 0 || u.routed).length;
  const redBroken = redUnits.filter((u) => u.men <= 0 || u.routed).length;

  const blueBrokenRatio = blueUnits.length ? blueBroken / blueUnits.length : 1;
  const redBrokenRatio = redUnits.length ? redBroken / redUnits.length : 1;

  const totalMen = (arr) => arr.reduce((sum, u) => sum + u.men, 0);

  if (blueBrokenRatio >= 0.6 || redBrokenRatio >= 0.6) {
    if (redBrokenRatio >= 0.6 && blueBrokenRatio < 0.6) {
      s.winner = 'blue';
      s.reason = 'Enemy army broken (60%+ routed or destroyed)';
    } else if (blueBrokenRatio >= 0.6 && redBrokenRatio < 0.6) {
      s.winner = 'red';
      s.reason = 'Your army broken (60%+ routed or destroyed)';
    } else {
      s.winner = totalMen(blueUnits) >= totalMen(redUnits) ? 'blue' : 'red';
      s.reason = 'Mutual rout — decided by remaining strength';
    }
    addLog(s, s.reason);
    return;
  }

  if (s.time >= TIME_LIMIT) {
    const town = T?.town;
    if (town) {
      const townPt = { x: town[0], y: town[1] };
      const blueTown = totalMen(blueUnits.filter((u) => u.men > 0 && !u.routed && dist(u, townPt) <= TOWN_RADIUS));
      const redTown = totalMen(redUnits.filter((u) => u.men > 0 && !u.routed && dist(u, townPt) <= TOWN_RADIUS));
      if (blueTown !== redTown) {
        s.winner = blueTown > redTown ? 'blue' : 'red';
        s.reason = `900s time limit — ${s.winner === 'blue' ? 'Blue' : 'Red'} holds the town`;
        addLog(s, s.reason);
        return;
      }
    }
    s.winner = totalMen(blueUnits) >= totalMen(redUnits) ? 'blue' : 'red';
    s.reason = '900s time limit — decided by remaining strength';
    addLog(s, s.reason);
  }
}
