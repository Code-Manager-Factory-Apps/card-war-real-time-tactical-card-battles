/**
 * Regiments, unit archetypes, hand-authored battles, and seeded skirmish generator.
 */

export const types = {
  line: {
    label: 'Line Infantry',
    cost: 120,
    men: 120,
    speed: 34,
    range: 210,
    reload: 2.6,
    power: 14,
  },
  light: {
    label: 'Light Infantry',
    cost: 110,
    men: 80,
    speed: 44,
    range: 260,
    reload: 2.1,
    power: 11,
  },
  gren: {
    label: 'Grenadiers',
    cost: 145,
    men: 95,
    speed: 32,
    range: 140,
    reload: 2.4,
    power: 18,
  },
  horse: {
    label: 'Light Cavalry',
    cost: 135,
    men: 65,
    speed: 68,
    range: 116,
    reload: 1.8,
    power: 13,
  },
  heavy: {
    label: 'Heavy Cavalry',
    cost: 165,
    men: 55,
    speed: 56,
    range: 114,
    reload: 2.2,
    power: 20,
  },
  gun: {
    label: 'Field Artillery',
    cost: 175,
    men: 45,
    speed: 22,
    range: 460,
    reload: 4.4,
    power: 24,
  },
  cmd: {
    label: 'Commander',
    cost: 150,
    men: 40,
    speed: 48,
    range: 125,
    reload: 2.4,
    power: 9,
  },
};

export const battles = [
  {
    id: 'ford-crossing',
    title: 'The Ford Crossing',
    brief: 'Two shallow stone fords split the valley. Seize the crossings before enemy batteries lock down the banks.',
    terrain: {
      hills: [
        [350, 390, 88],
        [850, 410, 92],
      ],
      woods: [
        [240, 125, 72],
        [950, 675, 74],
        [430, 680, 64],
      ],
      roads: [
        [[70, 235], [340, 225], [600, 220], [880, 230], [1130, 250]],
        [[90, 565], [360, 575], [600, 580], [860, 575], [1120, 550]],
      ],
      river: 600,
      fords: [220, 580],
      town: null,
    },
    army: [
      ['blue', 'cmd', 'Gen. Haldane', 175, 400],
      ['blue', 'line', '1st Ashford Foot', 350, 225],
      ['blue', 'line', '4th Kentish Fusiliers', 360, 570],
      ['blue', 'light', ' Fenwick Rangers', 445, 315],
      ['blue', 'gren', 'Kingsbridge Grenadiers', 350, 395],
      ['blue', 'horse', '3rd Lancers', 210, 145],
      ['blue', 'gun', 'West Battery', 175, 535],
      ['red', 'cmd', 'Marshal Vance', 1025, 400],
      ['red', 'line', '2nd Valen Foot', 845, 235],
      ['red', 'line', '6th Ironwatch', 840, 570],
      ['red', 'light', 'Marsh Jaegers', 755, 490],
      ['red', 'gren', 'Sovereign Guard', 850, 405],
      ['red', 'heavy', 'Cuirassiers of Bray', 980, 640],
      ['red', 'gun', 'East Battery', 1025, 265],
    ],
  },
  {
    id: 'hill-of-banners',
    title: 'Hill of Banners',
    brief: 'A twin-crested ridge commands the open plain. Anchor the high ground and turn the enemy flank.',
    terrain: {
      hills: [
        [585, 305, 108],
        [615, 505, 104],
        [300, 165, 72],
        [900, 635, 74],
      ],
      woods: [
        [410, 665, 78],
        [790, 135, 78],
      ],
      roads: [
        [[70, 415], [340, 408], [600, 405], [860, 398], [1130, 385]],
      ],
      river: null,
      fords: [],
      town: null,
    },
    army: [
      ['blue', 'cmd', 'Gen. Corwin', 165, 410],
      ['blue', 'line', '2nd Berwick Foot', 330, 315],
      ['blue', 'line', '5th Highlanders', 335, 495],
      ['blue', 'light', 'Greenwood Rifles', 440, 195],
      ['blue', 'gren', 'Vanguard Grenadiers', 455, 405],
      ['blue', 'heavy', 'Royal Dragoons', 260, 615],
      ['blue', 'gun', 'Ridge Battery', 180, 275],
      ['red', 'cmd', 'Gen. Kestrel', 1035, 395],
      ['red', 'line', '1st Redmark Foot', 865, 305],
      ['red', 'line', '3rd Pike & Shot', 865, 490],
      ['red', 'light', 'Thornwood Skirmishers', 760, 600],
      ['red', 'gren', 'Crimson Grenadiers', 745, 400],
      ['red', 'horse', 'Steppe Hussars', 935, 185],
      ['red', 'gun', 'Crown Battery', 1020, 525],
    ],
  },
  {
    id: 'woods-ambush',
    title: 'The Woods Ambush',
    brief: 'Dense timber hems in the high road. Screen your column with light infantry before cavalry strikes.',
    terrain: {
      hills: [
        [235, 400, 82],
        [975, 200, 78],
      ],
      woods: [
        [430, 210, 92],
        [675, 195, 92],
        [475, 585, 94],
        [745, 595, 88],
        [910, 395, 76],
      ],
      roads: [
        [[60, 400], [340, 395], [640, 405], [910, 400], [1140, 405]],
      ],
      river: null,
      fords: [],
      town: null,
    },
    army: [
      ['blue', 'cmd', 'Col. Merrick', 140, 400],
      ['blue', 'line', '7th Shire Foot', 295, 338],
      ['blue', 'line', '9th Albion Foot', 295, 462],
      ['blue', 'light', 'Outrider Rifles', 435, 315],
      ['blue', 'light', 'Bogland Scouts', 435, 485],
      ['blue', 'horse', '4th Light Horse', 195, 225],
      ['blue', 'gun', 'Column Artillery', 165, 555],
      ['red', 'cmd', 'Baroness Orlov', 1045, 400],
      ['red', 'line', '8th Blackwood Foot', 835, 325],
      ['red', 'line', '11th Grenzer', 835, 475],
      ['red', 'light', 'Forest Jagers', 675, 225],
      ['red', 'gren', 'Storm Grenadiers', 715, 400],
      ['red', 'horse', '2nd Hussars', 660, 585],
      ['red', 'heavy', 'Iron Cuirassiers', 980, 210],
    ],
  },
  {
    id: 'siege-of-town',
    title: 'Siege of the Town',
    brief: 'Cross the western river and storm the walled market town of Oakhaven before reinforcements arrive.',
    terrain: {
      hills: [
        [220, 400, 82],
        [950, 215, 84],
      ],
      woods: [
        [605, 160, 76],
        [615, 640, 76],
      ],
      roads: [
        [[70, 240], [420, 240], [760, 400], [1130, 385]],
        [[90, 560], [420, 560], [760, 400]],
      ],
      river: 420,
      fords: [240, 560],
      town: [760, 400],
    },
    army: [
      ['blue', 'cmd', 'Gen. Telford', 80, 400],
      ['blue', 'line', '1st Midland Foot', 305, 220],
      ['blue', 'line', '3rd River Guard', 305, 580],
      ['blue', 'gren', 'Sapper Grenadiers', 315, 340],
      ['blue', 'light', 'Marsh Skirmishers', 315, 460],
      ['blue', 'horse', '5th Dragoons', 175, 165],
      ['blue', 'heavy', 'King’s Heavy Horse', 175, 635],
      ['blue', 'gun', 'Siege Battery', 195, 400],
      ['red', 'cmd', 'Cmdt. Drevik', 955, 400],
      ['red', 'line', 'Oakhaven Garrison', 760, 400],
      ['red', 'line', '4th Bastion Foot', 775, 275],
      ['red', 'line', '6th Bastion Foot', 775, 525],
      ['red', 'light', 'Watchtower Rifles', 625, 185],
      ['red', 'gren', 'Town Grenadiers', 635, 400],
      ['red', 'gun', 'Citadel Battery', 950, 225],
    ],
  },
  {
    id: 'last-line',
    title: 'The Last Line',
    brief: 'Hold the western redoubt against a full-scale assault. Break their spearhead before the bastion falls.',
    terrain: {
      hills: [
        [330, 220, 86],
        [330, 580, 86],
        [650, 400, 82],
      ],
      woods: [
        [565, 165, 76],
        [580, 635, 76],
        [845, 245, 72],
      ],
      roads: [
        [[70, 400], [320, 400], [650, 400], [920, 395], [1135, 400]],
      ],
      river: null,
      fords: [],
      town: [320, 400],
    },
    army: [
      ['blue', 'cmd', 'Marshal Rowan', 165, 400],
      ['blue', 'line', '1st Bastion Guard', 325, 400],
      ['blue', 'line', '2nd Northridge Foot', 335, 225],
      ['blue', 'line', '4th Southridge Foot', 335, 575],
      ['blue', 'light', 'Redoubt Rifles', 465, 315],
      ['blue', 'gren', 'Ironclad Grenadiers', 465, 485],
      ['blue', 'gun', 'Rampart Battery', 180, 250],
      ['red', 'cmd', 'Gen. Voronin', 1045, 400],
      ['red', 'line', '1st Vanguard Foot', 845, 335],
      ['red', 'line', '2nd Vanguard Foot', 845, 465],
      ['red', 'gren', 'Shock Grenadiers', 725, 400],
      ['red', 'light', 'Border Jaegers', 690, 220],
      ['red', 'horse', 'Black Lancers', 940, 175],
      ['red', 'heavy', 'Imperial Cuirassiers', 940, 625],
      ['red', 'gun', 'Grand Battery', 1030, 535],
    ],
  },
];

// Trim accidental leading spaces in names on export
for (const b of battles) {
  for (const unit of b.army) {
    unit[2] = unit[2].trim();
  }
}

const REGIMENT_NAMES = {
  line: [
    '1st Ashford Foot', '2nd Berwick Foot', '3rd River Guard', '4th Kentish Fusiliers',
    '5th Highlanders', '6th Ironwatch', '7th Shire Foot', '8th Blackwood Foot',
    '9th Albion Foot', '10th Redmark Foot', '11th Grenzer', '12th Valen Foot',
    '1st Midland Foot', '2nd Northridge Foot', '4th Bastion Foot', '6th Bastion Foot',
  ],
  light: [
    'Fenwick Rangers', 'Greenwood Rifles', 'Outrider Rifles', 'Marsh Jaegers',
    'Thornwood Skirmishers', 'Bogland Scouts', 'Forest Jagers', 'Watchtower Rifles',
    'Border Jaegers', 'Redoubt Rifles', 'Moorland Rangers', 'Ridge Skirmishers',
  ],
  gren: [
    'Kingsbridge Grenadiers', 'Vanguard Grenadiers', 'Crimson Grenadiers', 'Sovereign Guard',
    'Storm Grenadiers', 'Sapper Grenadiers', 'Town Grenadiers', 'Ironclad Grenadiers',
    'Shock Grenadiers', 'Royal Grenadiers',
  ],
  horse: [
    '3rd Lancers', '4th Light Horse', 'Steppe Hussars', '2nd Hussars',
    '5th Dragoons', 'Black Lancers', 'Border Hussars', 'Swift Chasseurs',
  ],
  heavy: [
    'Royal Dragoons', 'Cuirassiers of Bray', 'Iron Cuirassiers', 'King’s Heavy Horse',
    'Imperial Cuirassiers', 'Gendarme Heavy Horse', 'Crown Cuirassiers', 'Vanguard Dragoons',
  ],
  gun: [
    'West Battery', 'East Battery', 'Ridge Battery', 'Crown Battery',
    'Column Artillery', 'Siege Battery', 'Citadel Battery', 'Rampart Battery',
    'Grand Battery', 'Field Battery',
  ],
  cmd: [
    'Gen. Haldane', 'Marshal Vance', 'Gen. Corwin', 'Gen. Kestrel',
    'Col. Merrick', 'Baroness Orlov', 'Gen. Telford', 'Cmdt. Drevik',
    'Marshal Rowan', 'Gen. Voronin', 'Gen. Sterling', 'Marshal Vey',
  ],
};

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rng, min, max) {
  return min + rng() * (max - min);
}

function randInt(rng, min, max) {
  return Math.floor(randRange(rng, min, max + 1));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function inWater(T, x, y) {
  if (T.river === null) return false;
  if (Math.abs(x - T.river) > 36) return false;
  return !T.fords.some((fy) => Math.abs(y - fy) <= 56);
}

function featureClear(x, y, r, T) {
  if (T.river !== null && Math.abs(x - T.river) < r + 48) return false;
  if (T.town && dist(x, y, T.town[0], T.town[1]) < r + 88) return false;
  for (const [hx, hy, hr] of T.hills) {
    if (dist(x, y, hx, hy) < r + hr + 28) return false;
  }
  for (const [wx, wy, wr] of T.woods) {
    if (dist(x, y, wx, wy) < r + wr + 28) return false;
  }
  return true;
}

function buildSkirmishTerrain(rng) {
  const hasRiver = rng() < 0.52;
  const river = hasRiver ? randInt(rng, 540, 660) : null;
  const fords = hasRiver
    ? [randInt(rng, 175, 270), randInt(rng, 530, 625)]
    : [];

  let town = null;
  if (rng() < 0.45) {
    if (hasRiver) {
      const eastSide = rng() < 0.5;
      town = [
        eastSide ? randInt(rng, river + 135, 860) : randInt(rng, 340, river - 135),
        randInt(rng, 280, 520),
      ];
    } else {
      town = [randInt(rng, 500, 700), randInt(rng, 260, 540)];
    }
  }

  const T = { hills: [], woods: [], roads: [], river, fords, town };

  const hillCount = randInt(rng, 2, 4);
  for (let i = 0; i < hillCount; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const r = randInt(rng, 70, 96);
      const x = randInt(rng, 190, 1010);
      const y = randInt(rng, 130, 670);
      if (featureClear(x, y, r, T)) {
        T.hills.push([x, y, r]);
        break;
      }
    }
  }

  const woodCount = randInt(rng, 2, 4);
  for (let i = 0; i < woodCount; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const r = randInt(rng, 68, 90);
      const x = randInt(rng, 190, 1010);
      const y = randInt(rng, 120, 680);
      if (featureClear(x, y, r, T)) {
        T.woods.push([x, y, r]);
        break;
      }
    }
  }

  if (hasRiver) {
    for (const fy of fords) {
      T.roads.push([
        [70, randInt(rng, Math.max(90, fy - 40), Math.min(710, fy + 40))],
        [river - 160, fy + randInt(rng, -15, 15)],
        [river, fy],
        [river + 160, fy + randInt(rng, -15, 15)],
        [1130, randInt(rng, Math.max(90, fy - 40), Math.min(710, fy + 40))],
      ]);
    }
  } else {
    const midY = town ? town[1] : randInt(rng, 320, 480);
    const midX = town ? town[0] : 600;
    T.roads.push([
      [70, randInt(rng, 260, 540)],
      [340, Math.round((midY + 400) / 2)],
      [midX, midY],
      [860, Math.round((midY + 400) / 2)],
      [1130, randInt(rng, 260, 540)],
    ]);
  }

  return T;
}

function buildForceTypes(rng, budget) {
  const pool = ['line', 'light', 'gren', 'horse', 'heavy', 'gun'];
  const list = ['cmd'];
  let spent = types.cmd.cost;

  // Ensure a readable core of at least two line/light units first
  for (let i = 0; i < 2; i++) {
    const t = rng() < 0.7 ? 'line' : 'light';
    list.push(t);
    spent += types[t].cost;
  }

  let gunCount = 0;
  let guard = 0;
  while (list.length < 8 && guard < 40) {
    guard++;
    const pick = pool[randInt(rng, 0, pool.length - 1)];
    if (pick === 'gun' && gunCount >= 2) continue;
    const cost = types[pick].cost;
    if (spent + cost <= budget) {
      list.push(pick);
      spent += cost;
      if (pick === 'gun') gunCount++;
    } else if (list.length >= 6) {
      break;
    } else {
      // Fall back to cheapest unit that fits or stop if near budget
      const cheap = spent + types.light.cost <= budget + 40 ? 'light' : null;
      if (cheap) {
        list.push(cheap);
        spent += types[cheap].cost;
      } else {
        break;
      }
    }
  }

  return list;
}

function placeSide(rng, side, unitTypes, T, usedNames, placed) {
  const isBlue = side === 'blue';
  const minX = isBlue ? 120 : (T.river !== null ? T.river + 100 : 760);
  const maxX = isBlue ? (T.river !== null ? T.river - 100 : 440) : 1080;

  const result = [];
  for (const type of unitTypes) {
    // Pick a unique name
    const candidates = REGIMENT_NAMES[type];
    let name = candidates[randInt(rng, 0, candidates.length - 1)];
    for (let i = 0; i < candidates.length && usedNames.has(name); i++) {
      name = candidates[(i + randInt(rng, 0, candidates.length - 1)) % candidates.length];
    }
    if (usedNames.has(name)) {
      name = `${name} (${side === 'blue' ? 'W' : 'E'})`;
    }
    usedNames.add(name);

    // Artillery prefers rear; cmd prefers center-rear; light/cavalry can flank
    let xLow = minX;
    let xHigh = maxX;
    if (type === 'gun' || type === 'cmd') {
      if (isBlue) {
        xHigh = Math.min(maxX, minX + Math.round((maxX - minX) * 0.45));
      } else {
        xLow = Math.max(minX, maxX - Math.round((maxX - minX) * 0.45));
      }
    } else if (type === 'line' || type === 'gren') {
      if (isBlue) {
        xLow = Math.max(minX, minX + Math.round((maxX - minX) * 0.35));
      } else {
        xHigh = Math.min(maxX, maxX - Math.round((maxX - minX) * 0.35));
      }
    }

    let bestX = Math.round((xLow + xHigh) / 2);
    let bestY = 400;
    let found = false;

    for (let tries = 0; tries < 80; tries++) {
      const cx = randInt(rng, xLow, xHigh);
      const cy = randInt(rng, 100, 700);
      if (inWater(T, cx, cy)) continue;
      if (placed.every((p) => dist(cx, cy, p[0], p[1]) >= 120)) {
        bestX = cx;
        bestY = cy;
        found = true;
        break;
      }
    }

    if (!found) {
      // Deterministic grid fallback with >=120 spacing
      outer: for (let gx = xLow; gx <= xHigh; gx += 125) {
        for (let gy = 105; gy <= 695; gy += 95) {
          if (!inWater(T, gx, gy) && placed.every((p) => dist(gx, gy, p[0], p[1]) >= 116)) {
            bestX = gx;
            bestY = gy;
            found = true;
            break outer;
          }
        }
      }
    }

    placed.push([bestX, bestY]);
    result.push([side, type, name, bestX, bestY]);
  }
  return result;
}

/**
 * Generates a reproducible equal-budget skirmish battle from a numeric seed.
 * @param {number} seed
 */
export function skirmish(seed = 1) {
  const numericSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 1;
  const rng = mulberry32(numericSeed);
  const terrain = buildSkirmishTerrain(rng);
  const budget = randInt(rng, 920, 1080);

  const blueTypes = buildForceTypes(rng, budget);
  const redTypes = buildForceTypes(rng, budget);

  const usedNames = new Set();
  const placed = [];
  const army = [
    ...placeSide(rng, 'blue', blueTypes, terrain, usedNames, placed),
    ...placeSide(rng, 'red', redTypes, terrain, usedNames, placed),
  ];

  const titles = [
    'Skirmish at Dawn',
    'Border Engagement',
    'Contested Valley',
    'Crossroads Clash',
    'Field of Honour',
  ];
  const title = `${titles[Math.abs(numericSeed) % titles.length]} #${Math.abs(numericSeed)}`;
  const brief = terrain.river !== null
    ? 'Procedural river crossing engagement with equal-budget forces. Seize the fords and break the enemy line.'
    : 'Procedural field battle with equal-budget forces. Use terrain cover and flank maneuvers to rout the enemy.';

  return {
    id: `skirmish-${numericSeed}`,
    title,
    brief,
    terrain,
    army,
  };
}
