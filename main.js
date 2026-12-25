import { battles, skirmish } from './data.js';
import { create, order, tick } from './engine.js';
import { think } from './ai.js';
import { bind } from './input.js';
import { draw } from './render.js';
import { mount } from './hud.js';

const STORAGE_KEY = 'card-war-session-v1';
const STEP = 0.1;
const MAX_STEPS = 5;
const AI_PERIOD = 3;

const v = {
  s: null,
  cam: { x: 600, y: 400, z: 1 },
  selected: null,
  paused: true,
  speed: 1,
  mode: 'battle',
  raid: false,
  feed: false,
  wins: [],
  battleId: null,
  seed: 1,
};

let lastFrame = 0;
let accumulator = 0;
let lastHud = 0;
let lastSave = 0;
let refresh = () => {};
let disposeInput = () => {};
let replayBattle = null;

function safeRead() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const value = JSON.parse(raw);
    return value && typeof value === 'object' ? value : {};
  } catch { return {}; }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      battleId: v.battleId,
      wins: v.wins,
      seed: v.seed,
    }));
  } catch { /* Storage can be disabled or full; play remains available. */ }
}

const saved = safeRead();
v.wins = Array.isArray(saved.wins) ? saved.wins.filter(id => typeof id === 'string') : [];

function findBattle(id) {
  return battles.find(battle => battle.id === id) || battles[0] || null;
}

function newSeed() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const value = new Uint32Array(1);
    cryptoApi.getRandomValues(value);
    return value[0] || 1;
  }
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1;
}

function fitCamera() {
  const field = document.querySelector('#field');
  if (!field) return;
  const width = field.clientWidth;
  const height = field.clientHeight;
  v.cam.x = 600;
  v.cam.y = 400;
  v.cam.z = Math.min(width / 1200, height / 800) || 1;
}

function launch(battle, id, seed) {
  if (!battle) return;
  replayBattle = battle;
  v.battleId = id || battle.id;
  v.seed = seed;
  v.s = create(battle);
  v.selected = null;
  v.raid = false;
  v.paused = true;
  v.mode = 'battle';
  accumulator = 0;
  fitCamera();
  save();
  refresh();
}

function freshSkirmish() {
  const seed = newSeed();
  launch(skirmish(seed), 'skirmish', seed);
}

function send(action, arg) {
  if (action === 'select') {
    v.selected = arg ?? null;
  } else if (action === 'move') {
    if (v.s && v.selected && arg && Number.isFinite(arg.x) && Number.isFinite(arg.y)) {
      order(v.s, v.selected, 'move', { x: arg.x, y: arg.y });
    }
  } else if (action === 'enemy') {
    if (v.s && v.selected && typeof arg === 'string') {
      order(v.s, v.selected, v.raid ? 'raid' : 'attack', arg);
      v.raid = false;
    }
  } else if (action === 'raid') {
    v.raid = arg === undefined ? !v.raid : Boolean(arg);
  } else if (action === 'hold' || action === 'withdraw' || action === 'rally') {
    if (v.s && v.selected) order(v.s, v.selected, action);
  } else if (action === 'pause') {
    v.paused = arg === undefined ? !v.paused : Boolean(arg);
  } else if (action === 'speed') {
    v.speed = v.speed === 1 ? 2 : 1;
  } else if (action === 'feed') {
    v.feed = arg === undefined ? !v.feed : Boolean(arg);
  } else if (action === 'menu') {
    v.paused = true;
    v.mode = 'menu';
    v.selected = null;
    v.raid = false;
  } else if (action === 'back') {
    v.mode = v.s?.winner ? 'result' : 'battle';
  } else if (action === 'start') {
    if (arg === 'random') freshSkirmish();
    else {
      const battle = findBattle(arg);
      if (battle) launch(battle, battle.id, newSeed());
    }
  } else if (action === 'replay') {
    if (replayBattle) {
      const exactSkirmish = v.battleId === 'skirmish';
      launch(exactSkirmish ? skirmish(v.seed) : replayBattle, v.battleId, v.seed);
    }
  } else if (action === 'next') {
    const currentIndex = battles.findIndex(battle => battle.id === v.battleId);
    const next = battles[(currentIndex + 1) % battles.length];
    if (next && battles.length > 0) launch(next, next.id, newSeed());
    else freshSkirmish();
  }
  save();
  refresh();
}

function step() {
  if (!v.s || v.paused || v.mode !== 'battle' || v.s.winner) return;
  const previous = v.s.time;
  tick(v.s, STEP);
  const current = v.s.time;
  if (Math.floor(previous / AI_PERIOD) !== Math.floor(current / AI_PERIOD)) think(v.s);
  if (v.s.winner) {
    v.paused = true;
    v.mode = 'result';
    if (v.s.winner === 'blue' && v.battleId && !v.wins.includes(v.battleId)) v.wins.push(v.battleId);
    save();
    refresh();
  }
}

function frame(now) {
  if (!lastFrame) lastFrame = now;
  const elapsed = Math.min(Math.max((now - lastFrame) / 1000, 0), 0.5);
  lastFrame = now;
  if (!v.paused && v.mode === 'battle' && !v.s?.winner) {
    accumulator = Math.min(accumulator + elapsed * v.speed, STEP * MAX_STEPS);
    let count = 0;
    while (accumulator >= STEP && count < MAX_STEPS) {
      step();
      accumulator -= STEP;
      count += 1;
    }
  } else accumulator = 0;
  const canvas = document.querySelector('#map');
  if (canvas) draw(canvas, v);
  if (now - lastHud >= 200) {
    refresh();
    lastHud = now;
  }
  if (now - lastSave >= 5000) {
    save();
    lastSave = now;
  }
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !v.paused) {
    v.paused = true;
    accumulator = 0;
    refresh();
  }
});

const field = document.querySelector('#field');
if (field) disposeInput = bind(field, v, send);
refresh = mount(v, send);
const restoredSeed = typeof saved.seed === 'number' && Number.isFinite(saved.seed) ? saved.seed : newSeed();
if (saved.battleId === 'skirmish') launch(skirmish(restoredSeed), 'skirmish', restoredSeed);
else {
  const initial = findBattle(typeof saved.battleId === 'string' ? saved.battleId : null);
  if (initial) launch(initial, initial.id, restoredSeed);
  else freshSkirmish();
}
window.addEventListener('resize', fitCamera, { passive: true });
requestAnimationFrame(frame);

window.addEventListener('pagehide', () => {
  disposeInput();
  save();
}, { once: true });
