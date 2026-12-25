import { types } from './data.js';
import { paintTerrain } from './terrain.js';

const WORLD_W = 1200;
const WORLD_H = 800;
const CARD_W = 108;
const CARD_H = 68;
const CARD_R = 7;

const PALETTE = {
  ink: '#101923',
  paper: '#fff0cd',
  brass: '#dfb768',
  blue: '#347bbc',
  blueDark: '#1c4a75',
  blueLight: '#4f96d6',
  red: '#be4941',
  redDark: '#7c2620',
  redLight: '#db645b',
  steady: '#56c271',
  shaken: '#dfb768',
  broken: '#be4941',
};

let cachedTerrain = null;
let terrainCanvas = null;

// Visual-only transient volley effects keyed to simulation time.
let lastBattle = null;
let lastSimTime = -1;
const prevCool = new Map();
const volleys = [];

function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

function getTerrainCache(terrain) {
  if (!terrain) return null;
  if (cachedTerrain === terrain && terrainCanvas) return terrainCanvas;

  const scale = 2;
  const off = document.createElement('canvas');
  off.width = WORLD_W * scale;
  off.height = WORLD_H * scale;
  const octx = off.getContext('2d');
  if (octx) {
    octx.scale(scale, scale);
    paintTerrain(octx, terrain);
  }
  cachedTerrain = terrain;
  terrainCanvas = off;
  return terrainCanvas;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function syncVolleys(s) {
  if (s !== lastBattle || s.time < lastSimTime) {
    lastBattle = s;
    prevCool.clear();
    volleys.length = 0;
  }
  lastSimTime = s.time;

  const unitMap = new Map();
  for (const u of s.units) {
    unitMap.set(u.id, u);
  }

  for (const u of s.units) {
    if (u.men <= 0) {
      prevCool.delete(u.id);
      continue;
    }
    const oldCool = prevCool.get(u.id);
    if (oldCool !== undefined && u.cool > oldCool + 0.12 && u.target) {
      const t = unitMap.get(u.target);
      if (t) {
        volleys.push({
          fromX: u.x,
          fromY: u.y,
          toX: t.x,
          toY: t.y,
          facing: u.facing,
          type: u.type,
          side: u.side,
          bornAt: s.time,
          dur: u.type === 'gun' ? 0.55 : 0.38,
        });
      }
    }
    prevCool.set(u.id, u.cool);
  }

  for (let i = volleys.length - 1; i >= 0; i--) {
    if (s.time - volleys[i].bornAt > volleys[i].dur) {
      volleys.splice(i, 1);
    }
  }
}

function drawArrowHead(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size * 0.6, 0);
  ctx.lineTo(-size * 0.7, -size * 0.55);
  ctx.lineTo(-size * 0.4, 0);
  ctx.lineTo(-size * 0.7, size * 0.55);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawSelectionRange(ctx, unit, raidArmed) {
  const spec = types[unit.type];
  const range = spec ? spec.range : 112;
  if (range <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.arc(unit.x, unit.y, range, 0, Math.PI * 2);
  ctx.fillStyle = raidArmed
    ? 'rgba(190, 73, 65, 0.08)'
    : 'rgba(223, 183, 104, 0.07)';
  ctx.fill();

  ctx.setLineDash([10, 6]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = raidArmed ? 'rgba(223, 183, 104, 0.9)' : 'rgba(223, 183, 104, 0.72)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawOrders(ctx, s, selectedId) {
  const unitMap = new Map();
  for (const u of s.units) {
    unitMap.set(u.id, u);
  }

  for (const u of s.units) {
    if (u.men <= 0 || u.routed) continue;
    const isSel = u.id === selectedId;
    if (u.side !== 'blue' && !isSel) continue;

    const hasPath = Array.isArray(u.path) && u.path.length > 0;
    const targetUnit = u.target ? unitMap.get(u.target) : null;
    const isAttack = (u.order === 'attack' || u.order === 'raid') && targetUnit && targetUnit.men > 0;

    if (!hasPath && !isAttack) continue;

    let color = 'rgba(255, 240, 205, 0.36)';
    if (u.order === 'raid') {
      color = isSel ? PALETTE.brass : 'rgba(223, 183, 104, 0.52)';
    } else if (u.order === 'attack') {
      color = isSel ? PALETTE.redLight : 'rgba(190, 73, 65, 0.5)';
    } else if (isSel) {
      color = PALETTE.brass;
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = isSel ? 2.6 : 1.6;
    ctx.setLineDash(isSel ? [9, 5] : [6, 6]);

    ctx.beginPath();
    ctx.moveTo(u.x, u.y);

    let lastX = u.x;
    let lastY = u.y;
    let prevX = u.x;
    let prevY = u.y;

    if (hasPath) {
      for (const pt of u.path) {
        prevX = lastX;
        prevY = lastY;
        lastX = pt.x;
        lastY = pt.y;
        ctx.lineTo(pt.x, pt.y);
      }
    }

    if (isAttack) {
      prevX = lastX;
      prevY = lastY;
      lastX = targetUnit.x;
      lastY = targetUnit.y;
      ctx.lineTo(lastX, lastY);
    }

    ctx.stroke();
    ctx.setLineDash([]);

    const dx = lastX - prevX;
    const dy = lastY - prevY;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
      const ang = Math.atan2(dy, dx);
      if (isAttack) {
        // Stop arrow at target card edge for readability
        const stopDist = Math.max(0, dist - 42);
        const ax = prevX + Math.cos(ang) * stopDist;
        const ay = prevY + Math.sin(ang) * stopDist;
        drawArrowHead(ctx, ax, ay, ang, isSel ? 12 : 9, color);

        if (isSel) {
          ctx.beginPath();
          ctx.arc(targetUnit.x, targetUnit.y, 44, 0, Math.PI * 2);
          ctx.strokeStyle = u.order === 'raid' ? PALETTE.brass : PALETTE.redLight;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      } else {
        drawArrowHead(ctx, lastX, lastY, ang, isSel ? 12 : 9, color);
        if (isSel) {
          ctx.beginPath();
          ctx.arc(lastX, lastY, 6, 0, Math.PI * 2);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }
}

/**
 * Draws one of the 7 original engraved silhouettes centered at (0, 0)
 * inside a ~28x34 emblem box.
 */
function drawTypeEmblem(ctx, type) {
  ctx.save();
  ctx.fillStyle = PALETTE.paper;
  ctx.strokeStyle = PALETTE.paper;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (type) {
    case 'line': {
      // Crossed bayoneted muskets + regimental diamond
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.rotate(dir * 0.62);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(0, -10);
        ctx.stroke();
        // Stock
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(dir * 2.2, 15);
        ctx.stroke();
        // Bayonet tip
        ctx.fillStyle = PALETTE.brass;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(-2, -9);
        ctx.lineTo(2, -9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Center regimental diamond
      ctx.fillStyle = PALETTE.brass;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(4, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'light': {
      // Curved skirmisher hunting horn (bugle) + plume
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 2, 9, 0.25, Math.PI - 0.25, false);
      ctx.stroke();
      // Horn bell & mouthpiece
      ctx.beginPath();
      ctx.moveTo(-9, 4);
      ctx.lineTo(-12, -2);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8, 3);
      ctx.lineTo(13, -3);
      ctx.lineTo(11, 5);
      ctx.closePath();
      ctx.fill();
      // Plume / skirmish chevron above
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, -8);
      ctx.quadraticCurveTo(0, -15, 6, -9);
      ctx.stroke();
      ctx.fillStyle = PALETTE.brass;
      ctx.beginPath();
      ctx.arc(0, -12, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'gren': {
      // Flaming grenade: round bomb body + collar + multi-tongue flame
      ctx.beginPath();
      ctx.arc(0, 6, 8.5, 0, Math.PI * 2);
      ctx.fill();
      // Engraved fuse band
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 6, 5.2, -0.5, 1.8);
      ctx.stroke();
      // Collar
      ctx.fillStyle = PALETTE.brass;
      ctx.fillRect(-3.5, -4.5, 7, 3);
      // Tall 3-tongue flame
      ctx.beginPath();
      ctx.moveTo(-5, -4.5);
      ctx.quadraticCurveTo(-8, -11, -3, -13);
      ctx.lineTo(-1.5, -9);
      ctx.lineTo(0, -17);
      ctx.lineTo(2, -9.5);
      ctx.lineTo(4, -13);
      ctx.quadraticCurveTo(8, -10, 5, -4.5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'horse': {
      // Sleek light-cavalry horse head & flowing mane profile
      ctx.beginPath();
      ctx.moveTo(-8, 14);
      ctx.quadraticCurveTo(-7, 2, -2, -5);
      ctx.lineTo(-3, -13); // ear
      ctx.lineTo(2, -8);
      ctx.lineTo(10, -2); // muzzle
      ctx.lineTo(9, 2);
      ctx.lineTo(3, 1);
      ctx.quadraticCurveTo(2, 7, 5, 14);
      ctx.closePath();
      ctx.fill();
      // Mane ridges in brass
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, -5);
      ctx.lineTo(-10, -1);
      ctx.moveTo(-7, 1);
      ctx.lineTo(-11, 5);
      ctx.moveTo(-8, 7);
      ctx.lineTo(-11, 11);
      ctx.stroke();
      // Bridle eye
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(2.5, -4, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'heavy': {
      // Armored cuirass (breastplate) + crested dragoon helm
      // Crested helm
      ctx.fillStyle = PALETTE.brass;
      ctx.beginPath();
      ctx.moveTo(-4, -9);
      ctx.quadraticCurveTo(0, -17, 5, -10);
      ctx.lineTo(3, -7);
      ctx.lineTo(-3, -7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.paper;
      ctx.beginPath();
      ctx.arc(0, -5.5, 4.8, Math.PI, 0);
      ctx.lineTo(5, -2.5);
      ctx.lineTo(-5, -2.5);
      ctx.closePath();
      ctx.fill();
      // Broad armored cuirass
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(11, 0);
      ctx.lineTo(8, 12);
      ctx.lineTo(0, 15);
      ctx.lineTo(-8, 12);
      ctx.closePath();
      ctx.fill();
      // Engraved center ridge
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, 13.5);
      ctx.stroke();
      break;
    }

    case 'gun': {
      // Side-profile field cannon: barrel, trail, spoked wheel
      // Barrel
      ctx.beginPath();
      ctx.moveTo(-5, -5);
      ctx.lineTo(13, -8);
      ctx.lineTo(13, -4);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      // Carriage trail
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(1, 0);
      ctx.lineTo(-12, 11);
      ctx.stroke();
      // Spoked wheel
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(1, 5, 7.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(1 + Math.cos(a) * 7, 5 + Math.sin(a) * 7);
        ctx.lineTo(1 - Math.cos(a) * 7, 5 - Math.sin(a) * 7);
        ctx.stroke();
      }
      break;
    }

    case 'cmd': {
      // Marshal's command star & vertical standard
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-8, 14);
      ctx.lineTo(-8, -14);
      ctx.stroke();
      // Swallowtail pennant
      ctx.fillStyle = PALETTE.paper;
      ctx.beginPath();
      ctx.moveTo(-7, -13);
      ctx.lineTo(10, -9);
      ctx.lineTo(4, -5);
      ctx.lineTo(10, -1);
      ctx.lineTo(-7, 2);
      ctx.closePath();
      ctx.fill();
      // 5-point command star
      ctx.fillStyle = PALETTE.brass;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 7.5 : 3.2;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const sx = 3 + Math.cos(a) * rad;
        const sy = 8 + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }

    default: {
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawFacingNotch(ctx, facing, isBlue, isSelected) {
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const halfW = CARD_W / 2;
  const halfH = CARD_H / 2;

  const tx = Math.abs(cos) > 1e-4 ? halfW / Math.abs(cos) : Infinity;
  const ty = Math.abs(sin) > 1e-4 ? halfH / Math.abs(sin) : Infinity;
  const t = Math.min(tx, ty);

  const ex = cos * t;
  const ey = sin * t;

  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(facing);

  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-2, -6);
  ctx.lineTo(-2, 6);
  ctx.closePath();
  ctx.fillStyle = isSelected ? PALETTE.brass : isBlue ? PALETTE.paper : PALETTE.brass;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = PALETTE.ink;
  ctx.stroke();

  ctx.restore();
}

function fitLabel(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
    out = out.slice(0, -1);
  }
  return out + '…';
}

function drawCard(ctx, u, isSelected, simTime) {
  const spec = types[u.type] || { label: u.type, men: 100, speed: 20, range: 112 };
  const isBlue = u.side === 'blue';
  const hitAge = simTime - u.hitAt;
  const justHit = hitAge >= 0 && hitAge < 0.25;

  ctx.save();
  ctx.translate(u.x, u.y);

  if (u.routed) {
    ctx.globalAlpha = 0.52;
  }

  // Soft drop shadow
  roundRectPath(ctx, -CARD_W / 2 + 1, -CARD_H / 2 + 4, CARD_W, CARD_H, CARD_R);
  ctx.fillStyle = 'rgba(16, 25, 35, 0.52)';
  ctx.fill();

  // Facing notch protruding from card edge
  drawFacingNotch(ctx, u.facing, isBlue, isSelected);

  // Selected gold halo
  if (isSelected) {
    roundRectPath(ctx, -CARD_W / 2 - 4, -CARD_H / 2 - 4, CARD_W + 8, CARD_H + 8, CARD_R + 3);
    ctx.fillStyle = 'rgba(223, 183, 104, 0.24)';
    ctx.fill();
  }

  // Enamel card body
  const grad = ctx.createLinearGradient(0, -CARD_H / 2, 0, CARD_H / 2);
  if (isBlue) {
    grad.addColorStop(0, PALETTE.blueLight);
    grad.addColorStop(0.25, PALETTE.blue);
    grad.addColorStop(1, PALETTE.blueDark);
  } else {
    grad.addColorStop(0, PALETTE.redLight);
    grad.addColorStop(0.25, PALETTE.red);
    grad.addColorStop(1, PALETTE.redDark);
  }

  roundRectPath(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);
  ctx.fillStyle = grad;
  ctx.fill();

  // Brief hit flash overlay
  if (justHit) {
    ctx.fillStyle = `rgba(255, 240, 205, ${0.35 * (1 - hitAge / 0.25)})`;
    ctx.fill();
  }

  // Inner enamel bevel
  roundRectPath(ctx, -CARD_W / 2 + 2, -CARD_H / 2 + 2, CARD_W - 4, CARD_H - 4, CARD_R - 1.5);
  ctx.strokeStyle = 'rgba(255, 240, 205, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Outer rim (gold when selected, crisp ink otherwise)
  roundRectPath(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);
  if (isSelected) {
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 3.2;
    ctx.stroke();
  } else {
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Engraved emblem plaque on left
  roundRectPath(ctx, -49, -29, 34, 43, 4);
  ctx.fillStyle = 'rgba(16, 25, 35, 0.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(223, 183, 104, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  ctx.translate(-32, -8);
  drawTypeEmblem(ctx, u.type);
  ctx.restore();

  // Compact name
  ctx.fillStyle = PALETTE.paper;
  ctx.font = 'bold 9.5px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(fitLabel(ctx, u.name || spec.label, 58), -10, -28);

  // Men strength
  const menVal = Math.max(0, Math.ceil(u.men));
  ctx.font = 'bold 14.5px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = PALETTE.paper;
  ctx.fillText(String(menVal), -10, -15);

  if (u.routed) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(20, -14, 28, 12);
    ctx.fillStyle = PALETTE.brass;
    ctx.font = 'bold 7.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ROUT', 34, -12);
    ctx.textAlign = 'left';
  }

  // Speed & range stats
  ctx.font = '600 8.5px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255, 240, 205, 0.88)';
  ctx.fillText(`S${Math.round(spec.speed)}  R${Math.round(spec.range)}`, -10, 4);

  // Morale bar at bottom
  const barX = -49;
  const barY = 20;
  const barW = 98;
  const barH = 7;
  const moraleFrac = clamp((u.morale ?? 100) / 100, 0, 1);

  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(barX, barY, barW, barH);

  const moraleColor =
    moraleFrac >= 0.6 ? PALETTE.steady : moraleFrac >= 0.3 ? PALETTE.shaken : PALETTE.broken;
  if (moraleFrac > 0) {
    ctx.fillStyle = moraleColor;
    ctx.fillRect(barX + 1, barY + 1, (barW - 2) * moraleFrac, barH - 2);
  }
  ctx.strokeStyle = 'rgba(223, 183, 104, 0.55)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(barX, barY, barW, barH);

  ctx.restore();
}

function drawVolleys(ctx, simTime) {
  for (const fx of volleys) {
    const age = simTime - fx.bornAt;
    if (age < 0 || age > fx.dur) continue;
    const p = age / fx.dur;
    const alpha = 1 - p;

    const mx = fx.fromX + Math.cos(fx.facing) * 32;
    const my = fx.fromY + Math.sin(fx.facing) * 32;

    ctx.save();

    // Muzzle flash & smoke puff
    if (p < 0.45) {
      const flashR = (fx.type === 'gun' ? 14 : 9) * (1 - p / 0.45);
      ctx.beginPath();
      ctx.arc(mx, my, flashR, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 240, 205, ${0.85 * (1 - p / 0.45)})`;
      ctx.fill();
    }

    const smokeR = (fx.type === 'gun' ? 10 : 6) + p * 14;
    ctx.beginPath();
    ctx.arc(mx + Math.cos(fx.facing) * p * 10, my + Math.sin(fx.facing) * p * 10, smokeR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 240, 205, ${0.28 * alpha})`;
    ctx.fill();

    // Tracer / shell arc
    if (fx.type === 'gun') {
      const bx = mx + (fx.toX - mx) * p;
      const by = my + (fx.toY - my) * p - Math.sin(p * Math.PI) * 34;

      ctx.strokeStyle = `rgba(223, 183, 104, ${0.65 * alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo((mx + fx.toX) / 2, (my + fx.toY) / 2 - 34, bx, by);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx, by, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.paper;
      ctx.fill();
    } else {
      const headP = Math.min(1, p * 1.6);
      const tailP = Math.max(0, headP - 0.35);
      const hx = mx + (fx.toX - mx) * headP;
      const hy = my + (fx.toY - my) * headP;
      const tx = mx + (fx.toX - mx) * tailP;
      const ty = my + (fx.toY - my) * tailP;

      ctx.strokeStyle = `rgba(255, 240, 205, ${0.75 * alpha})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawLosses(ctx, s) {
  for (const u of s.units) {
    if (!u.loss || u.loss <= 0) continue;
    const age = s.time - u.hitAt;
    if (age < 0 || age > 1.35) continue;

    const p = age / 1.35;
    const alpha = clamp(1 - p * p, 0, 1);
    const fy = u.y - 38 - age * 26;
    const label = `-${Math.max(1, Math.round(u.loss))}`;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = PALETTE.ink;
    ctx.strokeText(label, u.x, fy);
    ctx.fillStyle = u.side === 'blue' ? '#ff9188' : PALETTE.paper;
    ctx.fillText(label, u.x, fy);
    ctx.restore();
  }
}

export function draw(canvas, v) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || canvas.clientWidth;
  const h = rect.height || canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, 0, w, h);

  const s = v && v.s;
  if (!s || !s.battle) return;

  const cam = (v && v.cam) || { x: WORLD_W / 2, y: WORLD_H / 2, z: 1 };

  syncVolleys(s);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);

  // Cached terrain map
  const mapCache = getTerrainCache(s.battle.terrain);
  if (mapCache) {
    ctx.drawImage(mapCache, 0, 0, WORLD_W, WORLD_H);
  }
  ctx.strokeStyle = 'rgba(223, 183, 104, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

  // Selection range ring
  const selectedUnit = v.selected ? s.units.find((u) => u.id === v.selected && u.men > 0) : null;
  if (selectedUnit) {
    drawSelectionRange(ctx, selectedUnit, Boolean(v.raid));
  }

  // Order arrows and paths
  drawOrders(ctx, s, v.selected);

  // Unit cards (draw routed first, then active, with selected on top)
  const visibleUnits = s.units.filter((u) => u.men > 0);
  visibleUnits.sort((a, b) => {
    if (a.id === v.selected) return 1;
    if (b.id === v.selected) return -1;
    if (a.routed !== b.routed) return a.routed ? -1 : 1;
    return a.y - b.y;
  });

  for (const u of visibleUnits) {
    drawCard(ctx, u, u.id === v.selected, s.time);
  }

  // Transient volley and loss effects
  drawVolleys(ctx, s.time);
  drawLosses(ctx, s);

  ctx.restore();
}
