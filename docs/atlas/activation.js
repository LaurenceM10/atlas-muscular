/* Atlas Muscular — activation: how the length of each muscle changes over the rep, and what the picture does with it.

   Loaded after app.js, which draws the muscles. This file fills, before each picture, the part of ATLAS.look[key] that depends on
   movement and on what the person is looking at:
     length, swell   the belly shortens and thickens, or lengthens and thins
     phase, cue      light bands along the fibres: toward the belly while it shortens, toward the tendons while it lengthens under load
     focus, alpha    the muscle the person picked, alone: the others and the skin recede, its attachments and line of pull are marked

   Where the length comes from
   - Trunk and arm muscles: the length of the path the muscle is drawn along, which is rebuilt from the bones in every pose.
     Trapezius and rhomboids: from the spine to the shoulder joint, because the scapula's own landmarks slide under the skin.
   - Leg muscles are patches of skin and hardly change length, so theirs comes from the joints they cross (ARMS, below).
   It is only used as "shorter or longer, a little or a lot", and shown in words. It is geometry of the animation, not a measurement.

   For other modules: ATLAS.activation = { state(key) → { length, dir, change }, focus, unfocus() }
     length  0 the shortest of the rep … 1 the longest · dir  +1 shortening, −1 lengthening, 0 still, smoothed · change  share of its length it covers */
(function () {
  'use strict';
  const A = window.ATLAS; if (!A) return;
  const { K, D, V, THREE, state, live, look, stage, el } = A;
  const CALM = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ---------- length over the rep ---------- */
  /* Leg muscles: [length in metres, what a radian of hip flexion, knee flexion and ankle dorsiflexion adds]. The numbers are lever arms in
     round centimetres; what matters is their sign and which joint weighs more. A hamstring gains more at the hip than it loses at the knee. */
  const ARMS = {
    rectFem: [0.42, -0.035, 0.042, 0], vastLat: [0.34, 0, 0.042, 0], vastMed: [0.32, 0, 0.042, 0],
    gluteMax: [0.24, 0.05, 0, 0], adductor: [0.32, 0.045, 0, 0],
    hamstr: [0.42, 0.062, -0.032, 0], bicFem: [0.42, 0.06, -0.03, 0], semiten: [0.44, 0.064, -0.038, 0], semimem: [0.40, 0.062, -0.032, 0],
    gastroc: [0.36, 0, -0.02, 0.045], gasMed: [0.36, 0, -0.02, 0.045], gasLat: [0.35, 0, -0.02, 0.045], soleus: [0.30, 0, 0, 0.045],
    tibAnt: [0.30, 0, 0, -0.036], extDig: [0.32, 0, 0, -0.036]
  };
  const angle = (a, b) => Math.acos(clamp(V.dot(V.norm(a), V.norm(b)), -1, 1));
  function legLength(key, p) {
    const a = ARMS[key], L = p.legs && p.legs[1]; if (!L) return a[0];
    const thigh = V.sub(L.K, L.H), shin = V.sub(L.A, L.K);
    return a[0] + a[1] * angle(V.mul(p.fr.U, -1), thigh) + a[2] * angle(thigh, shin) + a[3] * (Math.PI / 2 - angle(L.foot, V.mul(shin, -1)));
  }
  /* The long head of the triceps is drawn along the arm; what stretches it is the elbow bending and the arm going up. */
  const tricepsLength = (p) => 0.34 + 0.022 * (p.angles.elbow + p.angles.shoulder) * Math.PI / 180;
  /* Its three heads on their own: only the long one crosses the shoulder. */
  const HEADS = { triLong: tricepsLength, triLat: (p) => 0.24 + 0.022 * p.angles.elbow * Math.PI / 180, triMed: (p) => 0.20 + 0.022 * p.angles.elbow * Math.PI / 180 };
  const SPINE = { trapU: 0.60, trapM: 0.50, rhomb: 0.48, trapL: 0.33 };   // height on the spine, in the frame of the trunk
  function pathLength(o, c) {
    if (!o.build) return 1;   // erectors and abs move with the trunk, which is rigid here: they hold
    if (SPINE[o.key]) return V.len(V.sub(c.G, K.backSurf(0.01 * c.side, SPINE[o.key], 0)));
    const r = o.build(c), P = r.ctrl || r.fibres[Math.round((r.anchorK != null ? r.anchorK : 0.5) * (r.fibres.length - 1))]; let d = 0;
    for (let i = 1; i < P.length; i++) d += V.len(V.sub(P[i], P[i - 1]));
    return d;
  }
  /* tables[exercise][muscle] = { at: length at STEPS + 1 poses, 0 shortest … 1 longest; change; mid: half the change, as a share }.
     The poses are even in time, not in s, like the samples of the engine. Measured the first time an exercise is shown. */
  const STILL = 0.05;   // ending a phase within this share of the length it began with counts as holding
  const STEPS = 16, tables = {}, toU = (s) => Math.acos(1 - 2 * clamp(s, 0, 1)) / Math.PI;
  function measure(ex, prep) {
    const keys = A.rig.keys, out = {}, raw = {}; keys.forEach((k) => { raw[k] = new Float32Array(STEPS + 1); });
    for (let i = 0; i <= STEPS; i++) {
      const p = K.pose(0.5 - 0.5 * Math.cos(Math.PI * i / STEPS), prep), c = A.sideCtx(p, 1);
      keys.forEach((k) => { const m = A.tendonOf[k] || k, o = A.muscles[k][1][0]; raw[k][i] = ARMS[m] ? legLength(m, p) : HEADS[m] ? HEADS[m](p) : m === 'triceps' ? tricepsLength(p) : pathLength(o, c); });
    }
    keys.forEach((k) => {
      const r = raw[k], lo = Math.min.apply(null, r), hi = Math.max.apply(null, r), change = (hi - lo) / hi;
      out[k] = { at: r.map((x) => (hi - lo > 1e-5 ? (x - lo) / (hi - lo) : 0.5)), change, half: (hi - lo) / (hi + lo), still: Math.abs(r[STEPS] - r[0]) / hi < STILL };
    });
    return out;
  }
  let table = null, tableKey = '';
  function ready() { if (tableKey !== A.key) { tableKey = A.key; table = tables[tableKey] = tables[tableKey] || measure(A.EX, A.prep); } return table; }
  const lengthAt = (T, s) => { const x = toU(s) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return T.at[i] + (T.at[i + 1] - T.at[i]) * (x - i); };

  /* ---------- which way each muscle is going ---------- */
  const dirs = {}; Object.keys(D.muscles).forEach((k) => { dirs[k] = 0; });
  let run = 0, lastS = -1, tick = 0;   // run: 1 while playing, eased; tick: changes while something fades
  const wayOf = (T, s, ds) => { const e = 0.02, a = lengthAt(T, s - e), b = lengthAt(T, s + e); const net = T.at[STEPS] - T.at[0]; return Math.abs(b - a) * T.change < 0.0015 || (!T.still && (b - a) * net < 0) ? 0 : -Math.sign(b - a) * Math.sign(ds); };   // a brief turn against the whole stroke is noise of the drawn path

  /* ---------- focus ---------- */
  let focus = null, shown = null, f = 0, deep = 0, home = null;   // shown: the muscle being isolated or let go; f: 0 all … 1 only that one; home: where the camera was
  const TRAPS = ['trapL', 'trapM', 'trapU'];
  function setFocus(key) {
    if (key && A.EX.muscles[key]) {
      if (state.deep && TRAPS.indexOf(key) >= 0) { const b = A.$('#btn-deep'); if (b) b.click(); }   // it is hidden in that layer
      focus = shown = key; theme(); turnTo(key);
    } else {
      focus = null;
      if (home) { if (Math.abs(state.yawTo - home[1]) < 1e-6) { state.yawTo = home[0]; state.pitchTo = home[2]; } home = null; }   // back to where it was, unless the person has moved the camera
    }
    mark(); tick++; A.kick();
  }
  /* Turns the figure only when the muscle is on the far side. */
  const seenFrom = (o, yaw) => o.normal[0] * Math.sin(yaw) + o.normal[2] * Math.cos(yaw);
  function sideShown(key) { const m = A.muscles[key], pref = A.EX.muscles[key].labelSide || D.muscles[key].labelSide, a = m[pref][0], b = m[-pref][0]; return seenFrom(a, state.yawTo) >= 0.3 || seenFrom(a, state.yawTo) >= seenFrom(b, state.yawTo) ? a : b; }
  function turnTo(key) {
    const was = home ? home[0] : state.yaw, wasP = home ? home[2] : state.pitch, see = A.EX.muscles[key].see;   // see: [yaw, pitch] the muscle is best seen from, where its own direction is not enough
    if (see) { const d = see[0] - state.yaw; state.yawTo = state.yaw + Math.atan2(Math.sin(d), Math.cos(d)); state.pitchTo = see[1]; home = [was, state.yawTo, wasP]; return; }
    const o = sideShown(key); if (seenFrom(o, state.yawTo) > 0.35) return;
    const all = [A.muscles[key][1][0], A.muscles[key][-1][0]].map((q) => { const y = Math.atan2(q.normal[0], q.normal[2]); let d = y - state.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); return d; });
    const d = Math.abs(all[0]) < Math.abs(all[1]) ? all[0] : all[1];
    state.yawTo = state.yaw + d - Math.sign(d) * 0.45; home = [was, state.yawTo, wasP];
  }
  /* The skin recedes with its own colour, so nothing in its material changes: the colour is put back exactly when the focus ends. */
  const skins = [], AWAY = new THREE.Color(), _c = new THREE.Color();
  [].concat(A.bodyMesh.material[0]).forEach((m) => skins.push({ m, was: m.color.clone(), on: false }));
  /* read when a focus starts, not with every picture */
  function theme() { const t = document.documentElement.dataset.theme, dark = t ? t === 'dark' : !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches; AWAY.setHex(dark ? 0x3A4046 : 0xDFE3E6).convertSRGBToLinear(); }
  function recede(x) {
    for (let i = 0; i < skins.length; i++) {
      const q = skins[i]; if (!x && !q.on) continue;
      if (!q.on) q.was.copy(q.m.color); q.on = x > 0;
      if (x) q.m.color.copy(q.was).lerp(AWAY, 0.52 * x); else q.m.color.copy(q.was);
    }
  }

  /* ---------- every tick, every picture ---------- */
  A.on('frame', (dt, tl) => {
    const T = ready(), ds = lastS < 0 ? 0 : tl.s - lastS, k = CALM ? 1 : 1 - Math.exp(-dt / 0.14); lastS = tl.s;
    const play = state.playing && !CALM ? 1 : 0; run += (play - run) * k; if (Math.abs(play - run) < 0.01) run = play;
    const sp = dt > 0 ? clamp(Math.abs(ds) / dt * 2.2 / (state.speed || 1), 0, 1) : 0;
    const ks = keysOf(); let busy = run !== play;
    for (let i = 0; i < ks.length; i++) {
      const m = ks[i], t = T[m], to = !t || t.still || !play || Math.abs(ds) < 1e-6 ? 0 : wayOf(t, tl.s, ds) * sp, was = dirs[m];
      dirs[m] += (to - was) * k; if (Math.abs(to - dirs[m]) < 0.01) dirs[m] = to; if (Math.abs(dirs[m] - was) > 0.004) busy = true;
    }
    const step = CALM ? 1 : dt / 0.38, to = focus ? 1 : 0, dTo = state.deep ? 1 : 0;
    if (f !== to) { f = to > f ? Math.min(1, f + step) : Math.max(0, f - step); busy = true; if (!f) shown = null; }
    if (deep !== dTo) { deep = dTo > deep ? Math.min(1, deep + step) : Math.max(0, deep - step); busy = true; }
    if (busy) tick++;
    if (focus) say(T, tl);
  });
  A.on('sig', () => tick);
  let keyList = null, keyFor = ''; function keysOf() { if (keyFor !== A.key) { keyFor = A.key; keyList = Object.keys(A.EX.muscles); } return keyList; }

  /* How much a belly can rise, in metres, by the way it is drawn. */
  const riseOf = (o) => (o.def ? 0.45 * o.def.thick : o.Mr ? 0.006 : 0.0055);
  const LEAD = { latU: 'latM', latL: 'latM', deltA: 'deltP', deltM: 'deltP' };   // regions of one muscle swell together, so that no crack opens between them
  A.on('paint', () => {
    const T = ready(), s = A.rig.s, ks = A.rig.keys, x = smooth(f);
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i], m = A.tendonOf[k] || k, L = look[k], q = T[LEAD[k]] ? LEAD[k] : m, t = T[q], n = lengthAt(t, s), e = live[q], o = A.muscles[k][1][0];
      const rel = 1 + (n - 0.5) * 2 * Math.min(0.16, t.half);   // 1 = the middle of its range
      L.length = rel; L.swell = Math.min(0.0085, riseOf(o) * (0.6 * smooth((e - 0.2) / 0.8) + 0.7 * (1 - n) * Math.min(1, t.change / 0.12)));
      const loaded = smooth((e - 0.12) / 0.4), many = Math.min(3, 3 * Math.sqrt(t.change / 0.2));
      L.phase = (1 - n) * many; L.cue = dirs[m] * run * loaded * Math.min(1, t.change / 0.06) * (shown === m ? 0.42 + 1.0 * x : 0.42 * (1 - x));
      if (TRAPS.indexOf(m) >= 0) L.alpha = 1 - smooth(deep); else if (D.muscles[m].deep) L.alpha = smooth(deep);   // the deep layer: one fades in as the other fades out
      if (shown) {
        if (m === shown) { L.focus = x; if (k === shown) L.emissive.copy(L.color).multiplyScalar(0.05 * (1 - x) + 0.10 * x); }
        else { const g = L.color.r * 0.3 + L.color.g * 0.59 + L.color.b * 0.11; L.color.lerp(_c.setRGB(g, g, g).lerp(AWAY, 0.6), 0.8 * x); L.emissive.multiplyScalar(1 - x); L.alpha *= 1 - x; }
      }
    }
    recede(x);
  });

  /* ---------- the page: what the picked muscle is doing, its attachments and its line of pull ---------- */
  const css = document.createElement('style');
  css.textContent = [
    '.act-chip { position: absolute; left: 14px; top: 38px; max-width: calc(100% - 28px); display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 4px 0 9px; border-radius: 4px; font-size: 12.5px; white-space: nowrap;',
    '  background: var(--card); border: 1px solid var(--line); box-shadow: 0 1px 3px rgb(0 0 0 / 0.08); animation: act-in 0.3s ease-out; }',
    '.act-chip b { font-weight: 600; } .act-chip span { color: var(--muted); overflow: hidden; text-overflow: ellipsis; }',
    '.act-chip i { font: 500 12px var(--f-mono); color: var(--ink); min-width: 2ch; }',
    '.act-chip button { border: 0; background: var(--chip); border-radius: 3px; font-size: 11.5px; line-height: 18px; padding: 0 7px; cursor: pointer; }',
    '.act-lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; animation: act-in 0.45s ease-out; }',
    '.act-lines path { fill: none; stroke-linecap: round; } .act-lines .under { stroke: var(--card); stroke-width: 3.6; opacity: 0.55; } .act-lines .over { stroke: var(--ink); stroke-width: 1.3; }',
    '.act-lines circle { fill: var(--card); stroke: var(--ink); stroke-width: 1.6; } .act-lines circle.end { fill: var(--ink); stroke: var(--card); }',
    '.act-lines text { font: 500 11px var(--f-mono); fill: var(--ink); paint-order: stroke; stroke: var(--card); stroke-width: 3.5px; stroke-linejoin: round; }',
    '.stage .lab, .stage #leaders { transition: opacity 0.3s; } .stage.act-focus .lab:not(.on), .stage.act-focus #leaders { opacity: 0.28; } .stage.act-focus .lab:hover { opacity: 1; }',
    '@keyframes act-in { from { opacity: 0; } }',
    '@media (max-width: 560px) { .act-chip { left: 8px; font-size: 12px; } .stage.act-focus .lab:not(.on), .stage.act-focus #leaders { opacity: 0; pointer-events: none; } }',
    '@media (prefers-reduced-motion: reduce) { .act-chip, .act-lines { animation: none; } .stage .lab, .stage #leaders { transition: none; } }'
  ].join('\n');
  document.head.appendChild(css);
  const chip = el('div', 'act-chip'), chipName = el('b'), chipWay = el('i'), chipSay = el('span'), all = el('button', null, 'Ver todos');
  chip.hidden = true; chip.dataset.act = ''; chipWay.setAttribute('aria-hidden', 'true'); all.type = 'button'; all.setAttribute('aria-label', 'Ver todos los músculos'); all.addEventListener('click', () => setFocus(null));
  chip.title = 'Las bandas claras van hacia el centro del músculo cuando se acorta y hacia sus extremos cuando se alarga frenando.';
  [chipName, chipWay, chipSay, all].forEach((e) => chip.appendChild(e)); stage.appendChild(chip);
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), part = (tag, cls, txt) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); if (txt) e.textContent = txt; svg.appendChild(e); return e; };
  svg.setAttribute('class', 'act-lines'); svg.setAttribute('aria-hidden', 'true'); svg.dataset.act = ''; svg.style.display = 'none';
  const under = part('path', 'under'), over = part('path', 'over'), dotO = part('circle'), dotI = part('circle', 'end'), txtO = part('text', null, 'Origen'), txtI = part('text', null, 'Inserción');
  dotO.setAttribute('r', 4); dotI.setAttribute('r', 4); A.$('#labels').before(svg);

  function mark() {
    stage.classList.toggle('act-focus', !!focus); chip.hidden = !focus; svg.style.display = focus ? '' : 'none'; said = '';
    if (focus) chipName.textContent = D.muscles[focus].short;
  }
  /* In words, from the same geometry and effort model as the picture. */
  let said = '';
  function say(T, tl) {
    const t = T[focus], way = t.still ? 0 : wayOf(t, tl.s, tl.phase === 'con' ? 1 : tl.phase === 'ecc' ? -1 : 0), hard = live[focus] >= 0.33, lifting = (tl.phase === 'con') === !A.EX.effortFlip, idle = !A.EX.muscles[focus].tier;
    const w = way > 0 ? (hard ? (lifting ? 'Se acorta' : 'Trabaja mientras se acorta') : idle ? 'Se acorta sin trabajar' : 'Se acorta con poca tensión')
      : way < 0 ? (hard ? (lifting ? 'Trabaja mientras se alarga' : 'Se alarga frenando') : idle ? 'Se alarga sin trabajar' : 'Se alarga con poca tensión')
        : hard ? 'Trabaja sin acortarse' : idle ? 'Casi no participa' : 'Poca tensión';
    if (w === said) return; said = w; chipSay.textContent = w; chipWay.textContent = way > 0 ? '→ ←' : way < 0 ? '← →' : '';
  }

  /* Attachments of the leg muscles, whose patches of skin stop short of the bone: [bone, joint, metres outward, up, forward] in the rest pose. */
  const ISCHIUM = ['torso', 'hip', -0.03, -0.05, -0.05], KNEECAP = ['shin', 'knee', 0, -0.055, 0.045], HEEL = ['foot', 'ankle', 0, -0.03, -0.045];
  const ENDS = {
    rectFem: [['torso', 'hip', 0.005, 0.04, 0.04], KNEECAP], vastLat: [['thigh', 'hip', 0.05, -0.01, 0], KNEECAP], vastMed: [['thigh', 'hip', 0.005, -0.09, 0.02], KNEECAP],
    adductor: [['torso', 'hip', -0.055, -0.05, -0.02], ['thigh', 'knee', -0.035, 0.03, -0.01]],
    hamstr: [ISCHIUM, null], bicFem: [ISCHIUM, ['shin', 'knee', 0.042, -0.04, -0.015]], semiten: [ISCHIUM, ['shin', 'knee', -0.03, -0.065, 0.012]], semimem: [ISCHIUM, ['shin', 'knee', -0.034, -0.025, -0.02]],
    gastroc: [null, HEEL], gasMed: [['thigh', 'knee', -0.022, 0.02, -0.03], HEEL], gasLat: [['thigh', 'knee', 0.022, 0.02, -0.03], HEEL], soleus: [null, HEEL],
    tibAnt: [null, ['foot', 'ankle', -0.022, -0.04, 0.06]], extDig: [null, ['foot', 'ankle', 0.012, -0.05, 0.12]]
  };
  const pts = new Float32Array(16), v = new THREE.Vector3(); let np = 0;
  function put(size) { v.project(A.camera); pts[np * 2] = (v.x * 0.5 + 0.5) * size[0]; pts[np * 2 + 1] = (0.5 - v.y * 0.5) * size[1]; np++; }
  function bonePoint(e, side, size) {
    if (!e) return; const S = side > 0 ? 'L' : 'R', j = A.joints[e[1] + S], b = A.bones[e[0] === 'torso' ? 0 : A.boneIndex[e[0] + S]];
    v.set(j[0] + side * e[2], j[1] + e[3], j[2] + e[4]).applyMatrix4(b.matrix); put(size);
  }
  const h1 = [0, 0], h2 = [0, 0], stageSize = [1, 1]; let drawnItem = null;
  function way(i, l, out) { const a = Math.max(0, i - 1) * 2, b = Math.min(np - 1, i + 1) * 2, x = pts[b] - pts[a], y = pts[b + 1] - pts[a + 1], m = l / (Math.hypot(x, y) || 1); out[0] = x * m; out[1] = y * m; }
  /* Runs with every picture, only while a muscle is alone. */
  A.on('draw', () => {
    if (!focus) return;
    const t = A.rig.track, o = sideShown(focus), size = stageSize, items = A.rig.items; if (!t.a) return;
    if (!drawnItem || drawnItem.obj !== o || items.indexOf(drawnItem) < 0) { drawnItem = null; for (let i = 0; i < items.length; i++) if (items[i].obj === o) drawnItem = items[i]; }
    const it = drawnItem; if (!it) return; size[0] = A.size[0]; size[1] = A.size[1];
    const P = t.a.pos.array, Q = t.b.pos.array, g = o.grid, col = o.anchorI % g[1], row = Math.floor(o.anchorI / g[1]), ends = ENDS[focus], NP = ends ? 3 : 5; np = 0;
    if (ends) bonePoint(ends[0], o.side, size);
    for (let i = 0; i < NP; i++) {
      const q = ends && (ends[0] || ends[1]) ? (ends[0] ? 0.3 : 0.03) + ((ends[1] ? 0.72 : 0.97) - (ends[0] ? 0.3 : 0.03)) * i / (NP - 1) : 0.02 + 0.96 * i / (NP - 1), a = (it.v0 + (o.def || o.Mr ? Math.round(q * (g[0] - 1)) * g[1] + col : row * g[1] + Math.round(q * (g[1] - 1)))) * 3;
      v.set(P[a] + (Q[a] - P[a]) * t.f, P[a + 1] + (Q[a + 1] - P[a + 1]) * t.f, P[a + 2] + (Q[a + 2] - P[a + 2]) * t.f); put(size);
    }
    if (ends) bonePoint(ends[1], o.side, size);
    let d = 'M' + pts[0].toFixed(1) + ' ' + pts[1].toFixed(1);
    for (let i = 0; i < np - 1; i++) {   // a smooth curve through the points: each handle is a third of its own stretch
      const b = i * 2, c = b + 2, l = Math.hypot(pts[c] - pts[b], pts[c + 1] - pts[b + 1]) / 3; way(i, l, h1); way(i + 1, l, h2);
      d += 'C' + (pts[b] + h1[0]).toFixed(1) + ' ' + (pts[b + 1] + h1[1]).toFixed(1) + ' ' + (pts[c] - h2[0]).toFixed(1) + ' ' + (pts[c + 1] - h2[1]).toFixed(1) + ' ' + pts[c].toFixed(1) + ' ' + pts[c + 1].toFixed(1);
    }
    under.setAttribute('d', d); over.setAttribute('d', d);
    const n = np * 2 - 2, right = pts[0] >= pts[n], clash = Math.abs(pts[0] - pts[n]) < 60 && Math.abs(pts[1] - pts[n + 1]) < 14;
    label(dotO, txtO, pts[0], pts[1] - (clash ? 8 : 0), right); label(dotI, txtI, pts[n], pts[n + 1] + (clash ? 8 : 0), !right);
  });
  function label(dot, txt, x, y, right) {
    dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1)); txt.setAttribute('x', (x + (right ? 9 : -9)).toFixed(1)); txt.setAttribute('y', (y + 4).toFixed(1)); txt.setAttribute('text-anchor', right ? 'start' : 'end');
  }

  /* ---------- what starts and ends the focus ---------- */
  A.on('select', (key) => { if (A.rig && A.rig.key === A.key) setFocus(key && key !== focus ? key : null); });   // not while the exercise is being changed
  A.on('stage', () => { focus = shown = null; f = 0; home = null; lastS = -1; run = 0; Object.keys(dirs).forEach((k) => { dirs[k] = 0; }); mark(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && focus) setFocus(null); });

  A.activation = {
    state: (key) => { const t = ready()[key]; return t ? { length: lengthAt(t, A.rig.s || 0), dir: dirs[key] || 0, change: t.change } : null; },
    get focus() { return focus; }, unfocus: () => setFocus(null), table: ready
  };
})();
