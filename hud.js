import { types, battles } from './data.js';
import { ground } from './terrain.js';

const TERRAIN_LABELS = {
  open: 'Open Ground',
  road: 'Road (+speed)',
  hill: 'Hill (+defence)',
  woods: 'Woods (cover, blocks LOS)',
  ford: 'Ford (chokepoint)',
  water: 'Deep Water',
  town: 'Town Objective',
};

function fmtTime(t) {
  const sec = Math.max(0, Math.floor(t || 0));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function computeForces(s) {
  const out = {
    blue: { initial: 0, men: 0, active: 0, total: 0, routed: 0 },
    red: { initial: 0, men: 0, active: 0, total: 0, routed: 0 },
  };
  if (!s) return out;

  for (const row of s.battle?.army || []) {
    const side = row[0];
    const type = row[1];
    if (out[side]) {
      out[side].initial += types[type]?.men || 0;
    }
  }

  for (const u of s.units || []) {
    const bucket = out[u.side];
    if (!bucket) continue;
    bucket.total += 1;
    bucket.men += Math.max(0, Math.round(u.men || 0));
    if (u.routed || u.men <= 0) {
      bucket.routed += 1;
    } else {
      bucket.active += 1;
    }
  }

  return out;
}

function battleTags(b) {
  const T = b?.terrain || {};
  const tags = [];
  if (T.river !== null && T.river !== undefined) tags.push('River');
  if (T.town) tags.push('Town');
  if ((T.hills || []).length) tags.push('Hills');
  if ((T.woods || []).length) tags.push('Woods');
  return tags;
}

function classifyLogLine(line) {
  const lower = line.toLowerCase();
  if (lower.includes('rout') || lower.includes('broken') || lower.includes('victory') || lower.includes('defeat')) {
    return 'is-alert';
  }
  if (lower.includes('raid') || lower.includes('charge') || lower.includes('rally')) {
    return 'is-tactic';
  }
  return '';
}

export function mount(v, send) {
  const topEl = document.getElementById('top');
  const dockEl = document.getElementById('dock');
  const feedEl = document.getElementById('feed');
  const modalEl = document.getElementById('modal');

  let lastTopKey = '';
  let lastDockKey = '';
  let lastFeedKey = '';
  let lastModalKey = '';

  function getSelectedUnit() {
    if (!v.s || !v.selected) return null;
    return v.s.units.find((u) => u.id === v.selected) || null;
  }

  // Event delegation on each container so 5Hz updates never lose listeners
  if (topEl) {
    topEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'fit') {
        v.cam?.fit?.();
      } else {
        send(act);
      }
    });
  }

  if (dockEl) {
    dockEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      if (act === 'focus') {
        const u = getSelectedUnit();
        if (u) v.cam?.focus?.(u);
      } else if (act === 'deselect') {
        send('select', null);
      } else {
        send(act);
      }
    });
  }

  if (feedEl) {
    feedEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      send(btn.dataset.act);
    });
  }

  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl && v.mode === 'menu' && v.s) {
        send('back');
        return;
      }
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      const arg = btn.dataset.arg;
      send(act, arg);
    });
  }

  function renderTop() {
    if (!topEl) return;
    const s = v.s;
    const forces = computeForces(s);
    const title = s?.battle?.title || 'Card War';
    const logCount = s?.log?.length || 0;
    const bluePct = forces.blue.initial ? Math.max(0, Math.min(100, (forces.blue.men / forces.blue.initial) * 100)) : 0;
    const redPct = forces.red.initial ? Math.max(0, Math.min(100, (forces.red.men / forces.red.initial) * 100)) : 0;

    const topKey = `${title}|${v.paused}|${v.speed}|${v.feed}|${v.raid}`;
    if (topKey !== lastTopKey) {
      lastTopKey = topKey;
      topEl.innerHTML = `
        <div class="hud-top-bar">
          <div class="hud-top-group hud-brand-group">
            <button type="button" class="hud-btn hud-btn-ghost" data-act="menu" aria-label="Campaign Menu">
              <span class="hud-icon" aria-hidden="true">☰</span>
              <span class="hud-btn-label">Menu</span>
            </button>
            <div class="hud-title-wrap">
              <h1 class="hud-battle-title" data-bind="title">${escapeHtml(title)}</h1>
              <span class="hud-clock-row">
                <span class="hud-clock" data-bind="clock">${fmtTime(s?.time)}</span>
                ${v.paused ? '<span class="hud-status-pill is-paused">PAUSED</span>' : '<span class="hud-status-pill is-live">LIVE</span>'}
                ${v.raid ? '<span class="hud-status-pill is-raid">RAID ARMED</span>' : ''}
              </span>
            </div>
          </div>

          <div class="hud-top-group hud-forces-group" aria-label="Force Totals">
            <div class="hud-force hud-force-blue">
              <div class="hud-force-head">
                <span class="hud-force-side">Blue</span>
                <span class="hud-force-num" data-bind="blueMen">${forces.blue.men}</span>
              </div>
              <div class="hud-meter"><span class="hud-meter-fill is-blue" data-bind="blueBar" style="width:${bluePct.toFixed(1)}%"></span></div>
            </div>
            <span class="hud-vs" aria-hidden="true">vs</span>
            <div class="hud-force hud-force-red">
              <div class="hud-force-head">
                <span class="hud-force-side">Red</span>
                <span class="hud-force-num" data-bind="redMen">${forces.red.men}</span>
              </div>
              <div class="hud-meter"><span class="hud-meter-fill is-red" data-bind="redBar" style="width:${redPct.toFixed(1)}%"></span></div>
            </div>
          </div>

          <div class="hud-top-group hud-controls-group">
            <button type="button" class="hud-btn ${v.paused ? 'is-paused-btn' : 'is-active'}" data-act="pause" aria-pressed="${v.paused}">
              <span class="hud-icon" aria-hidden="true">${v.paused ? '▶' : '⏸'}</span>
              <span class="hud-btn-label">${v.paused ? 'Resume' : 'Pause'}</span>
            </button>
            <button type="button" class="hud-btn ${v.speed > 1 ? 'is-active' : ''}" data-act="speed" aria-label="Simulation Speed">
              <span class="hud-btn-label">${v.speed}×</span>
            </button>
            <button type="button" class="hud-btn" data-act="fit" aria-label="Fit Battlefield">
              <span class="hud-icon" aria-hidden="true">⊡</span>
              <span class="hud-btn-label">Fit</span>
            </button>
            <button type="button" class="hud-btn ${v.feed ? 'is-active' : ''}" data-act="feed" aria-pressed="${v.feed}">
              <span class="hud-btn-label">Log</span>
              <span class="hud-badge" data-bind="logCount">${logCount}</span>
            </button>
          </div>
        </div>
      `;
    } else {
      const clockEl = topEl.querySelector('[data-bind="clock"]');
      if (clockEl) clockEl.textContent = fmtTime(s?.time);
      const blueMenEl = topEl.querySelector('[data-bind="blueMen"]');
      if (blueMenEl) blueMenEl.textContent = String(forces.blue.men);
      const redMenEl = topEl.querySelector('[data-bind="redMen"]');
      if (redMenEl) redMenEl.textContent = String(forces.red.men);
      const blueBarEl = topEl.querySelector('[data-bind="blueBar"]');
      if (blueBarEl) blueBarEl.style.width = `${bluePct.toFixed(1)}%`;
      const redBarEl = topEl.querySelector('[data-bind="redBar"]');
      if (redBarEl) redBarEl.style.width = `${redPct.toFixed(1)}%`;
      const logCountEl = topEl.querySelector('[data-bind="logCount"]');
      if (logCountEl) logCountEl.textContent = String(logCount);
    }
  }

  function renderDock() {
    if (!dockEl) return;
    const s = v.s;
    const u = getSelectedUnit();

    if (!u || !s) {
      const brief = s?.battle?.brief || 'Select a blue regiment to issue tactical orders.';
      const dockKey = `empty|${s?.battle?.id || ''}|${v.paused}|${v.raid}`;
      if (dockKey !== lastDockKey) {
        lastDockKey = dockKey;
        dockEl.innerHTML = `
          <div class="hud-dock-bar is-empty">
            <div class="hud-dock-brief">
              <span class="hud-dock-kicker">${v.paused ? 'Paused — Your First Orders' : 'Field Command'}</span>
              <p class="hud-dock-brief-text">${escapeHtml(brief)} Select a blue regiment, then tap open ground to move or an enemy to attack. Press Resume when your plan is set.</p>
            </div>
            <div class="hud-dock-hint">
              <span><strong>Move:</strong> select blue, tap ground · <strong>Attack:</strong> select blue, tap red · <strong>View:</strong> drag to pan, wheel/pinch to zoom</span>
            </div>
          </div>
        `;
      }
      return;
    }

    const spec = types[u.type] || types.line;
    const terrainKey = ground(s.battle.terrain, u.x, u.y);
    const terrainText = TERRAIN_LABELS[terrainKey] || terrainKey;
    const isBlue = u.side === 'blue';
    const isAlive = u.men > 0;
    const canOrder = isBlue && isAlive && !u.routed;
    const isCav = u.type === 'horse' || u.type === 'heavy';
    const isCmd = u.type === 'cmd';
    const rallyCool = Math.max(0, Math.ceil(u._rallyCool || 0));
    const statusLabel = !isAlive ? 'DESTROYED' : u.routed ? 'ROUTED' : u.order.toUpperCase();
    const moraleVal = Math.max(0, Math.round(u.morale || 0));
    const menVal = Math.max(0, Math.round(u.men || 0));

    const dockKey = `unit|${u.id}|${u.side}|${u.type}|${u.order}|${u.routed}|${isAlive}|${v.raid}|${rallyCool > 0}`;
    if (dockKey !== lastDockKey) {
      lastDockKey = dockKey;
      dockEl.innerHTML = `
        <div class="hud-dock-bar">
          <div class="hud-unit-card is-${u.side}">
            <div class="hud-unit-head">
              <span class="hud-side-dot is-${u.side}" aria-hidden="true"></span>
              <strong class="hud-unit-name">${escapeHtml(u.name)}</strong>
              <span class="hud-unit-type">${escapeHtml(spec.label)}</span>
              <span class="hud-unit-status ${u.routed || !isAlive ? 'is-routed' : ''}" data-bind="status">${statusLabel}</span>
            </div>
            <div class="hud-unit-stats">
              <span class="hud-stat"><b>Men</b> <span data-bind="men">${menVal}/${spec.men}</span></span>
              <span class="hud-stat"><b>Morale</b> <span data-bind="morale">${moraleVal}%</span></span>
              <span class="hud-stat"><b>Terrain</b> <span data-bind="terrain">${escapeHtml(terrainText)}</span></span>
              <span class="hud-stat"><b>Rng</b> ${spec.range}</span>
              <span class="hud-stat"><b>Spd</b> ${spec.speed}</span>
              <span class="hud-stat"><b>Pwr</b> ${spec.power}</span>
            </div>
          </div>

          <div class="hud-orders-row">
            <button type="button" class="hud-btn" data-act="focus" aria-label="Focus on unit">
              <span class="hud-icon" aria-hidden="true">◎</span>
              <span class="hud-btn-label">Focus</span>
            </button>
            ${canOrder ? `
              <button type="button" class="hud-btn ${u.order === 'hold' ? 'is-active' : ''}" data-act="hold">
                <span class="hud-btn-label">Hold</span>
              </button>
              <button type="button" class="hud-btn ${u.order === 'withdraw' ? 'is-active' : ''}" data-act="withdraw">
                <span class="hud-btn-label">Withdraw</span>
              </button>
              ${isCav ? `
                <button type="button" class="hud-btn ${v.raid ? 'is-raid-armed' : ''}" data-act="raid" aria-pressed="${v.raid}">
                  <span class="hud-btn-label">${v.raid ? 'Raid Armed (Tap Enemy)' : 'Raid'}</span>
                </button>
              ` : ''}
              ${isCmd ? `
                <button type="button" class="hud-btn ${rallyCool > 0 ? 'is-disabled' : 'is-brass'}" data-act="rally" ${rallyCool > 0 ? 'disabled' : ''}>
                  <span class="hud-btn-label" data-bind="rallyLabel">${rallyCool > 0 ? `Rally (${rallyCool}s)` : 'Rally'}</span>
                </button>
              ` : ''}
            ` : `
              <span class="hud-order-note">${!isBlue ? 'Enemy Regiment' : u.routed ? 'Regiment Routed' : 'Regiment Lost'}</span>
            `}
            <button type="button" class="hud-btn hud-btn-ghost" data-act="deselect" aria-label="Clear selection">
              <span class="hud-btn-label">✕</span>
            </button>
          </div>
        </div>
      `;
    } else {
      const statusEl = dockEl.querySelector('[data-bind="status"]');
      if (statusEl) statusEl.textContent = statusLabel;
      const menEl = dockEl.querySelector('[data-bind="men"]');
      if (menEl) menEl.textContent = `${menVal}/${spec.men}`;
      const moraleEl = dockEl.querySelector('[data-bind="morale"]');
      if (moraleEl) moraleEl.textContent = `${moraleVal}%`;
      const terrainEl = dockEl.querySelector('[data-bind="terrain"]');
      if (terrainEl) terrainEl.textContent = terrainText;
      const rallyEl = dockEl.querySelector('[data-bind="rallyLabel"]');
      if (rallyEl) rallyEl.textContent = rallyCool > 0 ? `Rally (${rallyCool}s)` : 'Rally';
    }
  }

  function renderFeed() {
    if (!feedEl) return;
    const s = v.s;
    const logs = s?.log || [];
    const feedKey = `${v.feed}|${logs.length}|${logs[0] || ''}`;
    if (feedKey === lastFeedKey) return;
    lastFeedKey = feedKey;

    if (!v.feed) {
      feedEl.classList.remove('is-open');
      feedEl.innerHTML = '';
      return;
    }

    feedEl.classList.add('is-open');
    const itemsHtml = logs.length
      ? logs.map((line) => `<li class="hud-feed-item ${classifyLogLine(line)}">${escapeHtml(line)}</li>`).join('')
      : '<li class="hud-feed-item">No dispatches yet.</li>';

    feedEl.innerHTML = `
      <div class="hud-feed-panel" role="region" aria-label="Casualty and Battle Log">
        <div class="hud-feed-head">
          <strong class="hud-feed-title">Battle Dispatches</strong>
          <button type="button" class="hud-btn hud-btn-ghost hud-feed-close" data-act="feed" aria-label="Close Log">✕</button>
        </div>
        <ul class="hud-feed-list">${itemsHtml}</ul>
      </div>
    `;
  }

  function renderModal() {
    if (!modalEl) return;
    const s = v.s;

    if (v.mode === 'battle') {
      if (lastModalKey !== 'battle') {
        lastModalKey = 'battle';
        modalEl.innerHTML = '';
      }
      return;
    }

    if (v.mode === 'menu') {
      const winsKey = (v.wins || []).join(',');
      const currentId = s?.battle?.id || '';
      const modalKey = `menu|${winsKey}|${currentId}|${Boolean(s)}`;
      if (modalKey === lastModalKey) return;
      lastModalKey = modalKey;

      const cardsHtml = battles.map((b) => {
        const won = (v.wins || []).includes(b.id);
        const isCurrent = b.id === currentId;
        const blueCount = b.army.filter((r) => r[0] === 'blue').length;
        const redCount = b.army.filter((r) => r[0] === 'red').length;
        const tags = battleTags(b).map((t) => `<span class="hud-tag">${t}</span>`).join('');
        return `
          <article class="hud-scenario-card ${isCurrent ? 'is-current' : ''}">
            <div class="hud-scenario-head">
              <h3 class="hud-scenario-title">${escapeHtml(b.title)}</h3>
              ${won ? '<span class="hud-victory-mark" title="Victory achieved">★ Victory</span>' : ''}
            </div>
            <p class="hud-scenario-brief">${escapeHtml(b.brief)}</p>
            <div class="hud-scenario-meta">
              <span>${blueCount} Blue vs ${redCount} Red regiments</span>
              <div class="hud-tags">${tags}</div>
            </div>
            <div class="hud-scenario-actions">
              <button type="button" class="hud-btn is-brass" data-act="start" data-arg="${escapeHtml(b.id)}">
                ${isCurrent ? 'Restart Battle' : 'Deploy'}
              </button>
            </div>
          </article>
        `;
      }).join('');

      modalEl.innerHTML = `
        <div class="hud-modal-card hud-menu-modal" role="dialog" aria-modal="true" aria-label="Campaign Scenarios">
          <div class="hud-modal-head">
            <div>
              <span class="hud-modal-kicker">18th-Century Tactical Command</span>
              <h2 class="hud-modal-title">Campaign &amp; Skirmish</h2>
            </div>
            ${s ? '<button type="button" class="hud-btn hud-btn-ghost" data-act="back">Resume Current</button>' : ''}
          </div>
          <div class="hud-scenario-grid">
            ${cardsHtml}
            <article class="hud-scenario-card is-skirmish">
              <div class="hud-scenario-head">
                <h3 class="hud-scenario-title">Procedural Skirmish</h3>
                <span class="hud-tag">Endless</span>
              </div>
              <p class="hud-scenario-brief">Generate a fresh battlefield with equal-budget armies, varied terrain, and randomized deployments.</p>
              <div class="hud-scenario-actions">
                <button type="button" class="hud-btn is-active" data-act="start" data-arg="random">New Skirmish</button>
              </div>
            </article>
          </div>
          <section class="hud-field-manual" aria-labelledby="hud-manual-title">
            <div class="hud-manual-intro">
              <span class="hud-modal-kicker">Field Manual</span>
              <h2 class="hud-manual-title" id="hud-manual-title">Read the ground. Shape the fight.</h2>
              <p>Card War is a real-time command game. Your unit cards are regiments on the map: issue an order, watch the battle unfold, and adjust before morale breaks.</p>
            </div>
            <div class="hud-manual-grid">
              <article class="hud-manual-panel">
                <h3>How to play</h3>
                <ol>
                  <li><b>Choose a blue regiment.</b> Tap its card or banner to inspect strength, morale, range, speed, and ground.</li>
                  <li><b>Give an order.</b> Tap open ground to move, or tap a red regiment to attack. Orders execute while the clock runs.</li>
                  <li><b>Control the tempo.</b> Resume or pause at any time; use 2× speed for a settled maneuver. Fit recenters the whole field.</li>
                  <li><b>Keep your force together.</b> Hold a line, withdraw a threatened unit, and use your commander’s Rally when nearby morale needs a lift.</li>
                </ol>
              </article>
              <article class="hud-manual-panel">
                <h3>Know your cards</h3>
                <div class="hud-card-legend">
                  <div><span class="hud-mini-card is-line" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 5 25 10v12l-9 5-9-5V10z"/><path d="M16 9v14M11 12l10 8M21 12l-10 8"/></svg></span><p><b>Line infantry</b><small>Reliable center; hold ground and trade volleys.</small></p></div>
                  <div><span class="hud-mini-card is-light" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="m7 24 6-16 12 16zM12 19h8M16 8v16"/></svg></span><p><b>Light infantry</b><small>Fast, long-ranged skirmishers; use cover and flanks.</small></p></div>
                  <div><span class="hud-mini-card is-gren" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 5 26 15 16 27 6 15zM12 15h8M16 11v9"/></svg></span><p><b>Grenadiers</b><small>Powerful at close range; protect them on the approach.</small></p></div>
                  <div><span class="hud-mini-card is-horse" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M6 22h15l5-7-4-7-6 4-5-1-4 5zM10 22l-2 5m10-5 2 5m-8-12 5 3"/></svg></span><p><b>Cavalry</b><small>Speed wins flanks. Arm Raid, then tap an enemy supply line.</small></p></div>
                  <div><span class="hud-mini-card is-gun" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="m6 13 17-5 2 5-17 5zM10 18l-3 8m12-9 4 8M8 26h17"/></svg></span><p><b>Field artillery</b><small>Longest range, slow reload, and vulnerable if caught nearby.</small></p></div>
                  <div><span class="hud-mini-card is-cmd" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 5 25 10v12l-9 5-9-5V10zM16 11v10m-5-5h10"/></svg></span><p><b>Commander</b><small>Keep close to the line; select it and use Rally when ready.</small></p></div>
                </div>
              </article>
              <article class="hud-manual-panel">
                <h3>Terrain &amp; battle rules</h3>
                <ul>
                  <li><b>High ground</b> improves defence. <b>Woods</b> provide cover and block line of sight.</li>
                  <li><b>Roads</b> speed movement. <b>Rivers</b> are barriers; cross at marked fords and expect a chokepoint.</li>
                  <li><b>Towns</b> are objectives and strong defensive positions. Routes around them can open a flank.</li>
                  <li>Units fire automatically at enemies in range when able. Artillery reaches farthest; cavalry moves fastest.</li>
                  <li>Losses and pressure damage morale. Routed regiments leave the fight; a broken army can concede the battle.</li>
                  <li>Win by destroying or routing the opposing force. Campaign victories persist in this browser.</li>
                </ul>
              </article>
            </div>
          </section>
        </div>
      `;
      return;
    }

    if (v.mode === 'result' && s) {
      const modalKey = `result|${s.battle?.id}|${s.winner}|${s.reason}|${Math.floor(s.time || 0)}`;
      if (modalKey === lastModalKey) return;
      lastModalKey = modalKey;

      const forces = computeForces(s);
      const blueLoss = Math.max(0, forces.blue.initial - forces.blue.men);
      const redLoss = Math.max(0, forces.red.initial - forces.red.men);
      const blueLossPct = forces.blue.initial ? Math.round((blueLoss / forces.blue.initial) * 100) : 0;
      const redLossPct = forces.red.initial ? Math.round((redLoss / forces.red.initial) * 100) : 0;

      const isVictory = s.winner === 'blue';
      const isDefeat = s.winner === 'red';
      const outcomeText = isVictory ? 'Victory' : isDefeat ? 'Defeat' : 'Battle Concluded';
      const outcomeClass = isVictory ? 'is-victory' : isDefeat ? 'is-defeat' : '';

      modalEl.innerHTML = `
        <div class="hud-modal-card hud-result-modal ${outcomeClass}" role="dialog" aria-modal="true" aria-label="Battle Results">
          <div class="hud-result-banner ${outcomeClass}">
            <span class="hud-modal-kicker">${escapeHtml(s.battle?.title || 'Battle')} · ${fmtTime(s.time)}</span>
            <h2 class="hud-result-title">${outcomeText}</h2>
            <p class="hud-result-reason">${escapeHtml(s.reason || 'Engagement ended.')}</p>
          </div>

          <div class="hud-casualty-grid">
            <div class="hud-casualty-box is-blue">
              <span class="hud-casualty-side">Blue Casualties</span>
              <strong class="hud-casualty-num">${blueLoss} <small>(${blueLossPct}%)</small></strong>
              <span class="hud-casualty-sub">${forces.blue.men} of ${forces.blue.initial} men standing · ${forces.blue.routed}/${forces.blue.total} routed</span>
            </div>
            <div class="hud-casualty-box is-red">
              <span class="hud-casualty-side">Red Casualties</span>
              <strong class="hud-casualty-num">${redLoss} <small>(${redLossPct}%)</small></strong>
              <span class="hud-casualty-sub">${forces.red.men} of ${forces.red.initial} men standing · ${forces.red.routed}/${forces.red.total} routed</span>
            </div>
          </div>

          <div class="hud-result-actions">
            <button type="button" class="hud-btn" data-act="replay">Replay</button>
            <button type="button" class="hud-btn is-brass" data-act="next">Next Battle</button>
            <button type="button" class="hud-btn hud-btn-ghost" data-act="menu">Menu</button>
          </div>
        </div>
      `;
    }
  }

  function refresh() {
    renderTop();
    renderDock();
    renderFeed();
    renderModal();
  }

  refresh();
  return refresh;
}
