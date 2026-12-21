/* Atlas Muscular — 3D rendering, muscles and side panel. */
(function () {
  'use strict';
  const K = window.KIN, D = window.ATLAS_DATA, V = K.v, BODY = K.BODY;
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  /* Active exercise. Everything that depends on it is recomputed in loadExercise. */
  let exKey, EX, prep, TEMPO, T_TOTAL;
  function loadExercise(key) {
    exKey = key; EX = D.exercises[key]; prep = K.prepare(EX.kin); TEMPO = EX.tempo;
    T_TOTAL = TEMPO.con + TEMPO.hold + TEMPO.ecc + TEMPO.stretch;
  }
  /* The URL may carry #exercise, or #contact-exercise for the contact sheet. */
  const hash0 = location.hash.slice(1), key0 = hash0.replace(/^contact-?/, '');
  loadExercise(D.exercises[key0] ? key0 : D.defaultExercise);

  const state = {
    t: 0, playing: true, speed: 1, selected: EX.defaultMuscle, hover: null,
    labels: true, deep: false, contact: /^contact/.test(hash0),
    yaw: Math.PI - 0.5, yawTo: Math.PI - 0.5, pitch: 0.12, pitchTo: 0.12, zoom: 1
  };

  /* ---------- effort within the rep (a model, not EMG) ---------- */
  /* effortFlip: in a squat the first half of the loop (s rising) is the descent, so the hard push comes second. */
  function drive(tl) {
    const push = EX.effortFlip ? 'ecc' : 'con', lower = EX.effortFlip ? 'con' : 'ecc';
    if (tl.phase === push) return 0.8 + 0.2 * Math.sin(Math.PI * tl.u);
    if (tl.phase === 'hold') return 0.92;
    if (tl.phase === lower) return 0.62;
    return 0.28;
  }
  function intensity(profile, tl) {
    const d = drive(tl), s = tl.s;
    switch (profile) {
      case 'pull': return d;
      case 'end': return d * (0.45 + 0.55 * s);
      case 'flex': return d * (0.55 + 0.45 * Math.pow(s, 0.6));
      case 'start': return d * (1 - 0.6 * s);
      case 'const': return tl.phase === 'stretch' ? 0.55 : 0.7;
      default: return 0;
    }
  }
  const live = {};   // key → smoothed effort
  Object.keys(D.muscles).forEach((k) => { live[k] = 0; });

  /* ======================= PANEL ======================= */
  const rows = {};
  function srcLinks(ids) {
    const wrap = el('p', 'srcs');
    (ids || []).forEach((id, i) => {
      const s = D.sources[id]; if (!s) return;
      const a = el('a', null, s.short || (s.cite.split('(')[0].trim().replace(/[.,]$/, '') + ' ' + (s.cite.match(/\((\d{4})\)/) || ['', ''])[1]));
      a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
      if (i) wrap.appendChild(document.createTextNode(' · '));
      wrap.appendChild(a);
    });
    return wrap;
  }

  function renderNav() {
    const nav = $('#exnav'); nav.textContent = '';
    let area = '';
    Object.keys(D.exercises).forEach((k) => {
      const x = D.exercises[k];
      if (x.area !== area) { area = x.area; nav.appendChild(el('span', 'area', area)); }
      const b = el('button', 'ex', x.name + ' · ' + x.variant.toLowerCase()); b.type = 'button'; b.dataset.key = k;
      b.addEventListener('click', () => setExercise(k));
      nav.appendChild(b);
    });
  }
  function renderPanel() {
    ['#ex-actions', '#muscle-list', '#cues', '#findings', '#sources'].forEach((q) => { $(q).textContent = ''; });
    Object.keys(rows).forEach((k) => { delete rows[k]; });
    $('#ex-name').textContent = EX.name;
    $('#ex-variant').textContent = EX.variant;
    $('#ex-grip').textContent = EX.grip;
    const acts = $('#ex-actions');
    EX.actions.forEach(([j, a]) => { acts.appendChild(el('dt', null, j)); acts.appendChild(el('dd', null, a)); });

    const list = $('#muscle-list');
    [3, 2, 1, 0].forEach((tier) => {
      const keys = Object.keys(EX.muscles).filter((k) => EX.muscles[k].tier === tier);
      if (!keys.length) return;
      const head = el('div', 'tier-head');
      head.appendChild(el('span', 'swatch t' + tier));
      head.appendChild(el('span', 'tier-name', D.tiers[tier].label));
      if (D.tiers[tier].hint) head.appendChild(el('span', 'tier-hint', D.tiers[tier].hint));
      list.appendChild(head);
      keys.forEach((k) => {
        const m = D.muscles[k];
        const b = el('button', 'mrow'); b.type = 'button'; b.dataset.key = k; b.id = 'row-' + k;
        const txt = el('span', 'mtxt');
        txt.appendChild(el('span', 'mname', m.name));
        txt.appendChild(el('span', 'mlatin', m.latin));
        b.appendChild(txt);
        const bar = el('span', 'mbar'); const fill = el('span', 'mfill t' + tier); bar.appendChild(fill); b.appendChild(bar);
        b.addEventListener('click', () => select(k, true));
        list.appendChild(b);
        rows[k] = { btn: b, fill };
      });
    });

    const cues = $('#cues');
    EX.cues.forEach((c) => cues.appendChild(el('li', null, c)));

    const fx = $('#findings');
    EX.findings.forEach((f) => {
      const c = el('article', 'finding');
      const h = el('div', 'fhead');
      h.appendChild(el('h3', null, f.title));
      h.appendChild(el('span', 'level ' + f.level, D.levels[f.level]));
      c.appendChild(h);
      c.appendChild(el('p', null, f.body));
      c.appendChild(srcLinks(f.src));
      fx.appendChild(c);
    });
    $('#caveat').textContent = EX.caveat;

    const sl = $('#sources'), used = [];
    EX.findings.forEach((f) => (f.src || []).forEach((id) => { if (used.indexOf(id) < 0) used.push(id); }));
    Object.keys(EX.muscles).forEach((k) => (EX.muscles[k].src || []).forEach((id) => { if (used.indexOf(id) < 0) used.push(id); }));
    used.forEach((id) => {
      const s = D.sources[id]; if (!s) return;
      const li = el('li');
      const a = el('a', null, s.cite); a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
      li.appendChild(a); li.appendChild(el('span', 'swhat', s.what));
      sl.appendChild(li);
    });

    const [c, h, e, st] = [TEMPO.con, TEMPO.hold, TEMPO.ecc, TEMPO.stretch];
    $('#seg-con').style.flexGrow = c; $('#seg-hold').style.flexGrow = h;
    $('#seg-ecc').style.flexGrow = e; $('#seg-stretch').style.flexGrow = st;
    const f1 = (x) => x.toFixed(1).replace('.', ',');
    const tw = EX.tempoWords;
    $('#tempo-note').textContent = 'Ritmo de la animación: ' + f1(c) + ' s de ' + tw[0] + ', ' + f1(h) + ' s de ' + tw[1] + ', ' + f1(e) + ' s de ' + tw[2] + '.';
    ['con', 'hold', 'ecc', 'stretch'].forEach((n, i) => { $('#seg-' + n).textContent = EX.segs[i]; });
  }

  function select(key, fromPanel) {
    state.selected = key;
    const m = D.muscles[key], x = EX.muscles[key];
    Object.keys(rows).forEach((k) => rows[k].btn.classList.toggle('on', k === key));
    const chip = $('#d-tier'); chip.textContent = D.tiers[x.tier].label; chip.className = 'tierchip t' + x.tier;
    $('#d-name').textContent = m.name;
    $('#d-latin').textContent = m.latin;
    $('#d-origin').textContent = m.origin;
    $('#d-insertion').textContent = m.insertion;
    $('#d-does').textContent = x.does;
    const note = $('#d-note'); note.textContent = x.note || ''; note.hidden = !x.note;
    const ds = $('#d-src'); ds.textContent = '';
    if (x.src && x.src.length) { const l = srcLinks(x.src); while (l.firstChild) ds.appendChild(l.firstChild); }
    ds.hidden = !(x.src && x.src.length);
    if (m.deep && !state.deep) setDeep(true);
    if (!fromPanel) {
      /* When picked on the figure, the muscle card must scroll into view. */
      const p = $('#panel'), d = $('#detail');
      if (p.scrollHeight > p.clientHeight + 4) p.scrollTop = Math.max(0, d.offsetTop - p.offsetTop - 12);
    }
  }

  function setDeep(on) {
    state.deep = on;
    const b = $('#btn-deep'); b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  /* Switching exercise: the panel first (works even without 3D), then the scene. */
  let stageExercise = null;
  function showExercise(key) {
    loadExercise(key);
    Object.keys(live).forEach((k) => { live[k] = 0; });
    renderPanel();
    select(EX.muscles[state.selected] ? state.selected : EX.defaultMuscle, true);
    document.querySelectorAll('#exnav .ex').forEach((b) => {
      const on = b.dataset.key === key; b.classList.toggle('on', on);
      if (on) { b.setAttribute('aria-current', 'page'); const n = b.parentNode; n.scrollLeft = b.offsetLeft - n.offsetLeft - 24; } else b.removeAttribute('aria-current');
    });
    state.t = 0;
  }
  function setExercise(key) {
    if (!D.exercises[key] || key === exKey) return;
    showExercise(key);
    if (stageExercise) stageExercise();
    try { if (location.hash.slice(1).replace(/^contact-?/, '') !== key) location.hash = (state.contact ? 'contact-' : '') + key; } catch (err) { /* no access to the URL */ }
  }
  renderNav();
  showExercise(exKey);

  /* ======================= CONTROLS ======================= */
  const scrub = $('#scrub'), playBtn = $('#btn-play');
  function setPlaying(p) {
    state.playing = p;
    playBtn.setAttribute('aria-label', p ? 'Pausar' : 'Reproducir');
    playBtn.classList.toggle('paused', !p);
  }
  setPlaying(state.playing);
  playBtn.addEventListener('click', () => setPlaying(!state.playing));
  scrub.addEventListener('input', () => { setPlaying(false); state.t = scrub.value / 1000; });
  document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
    state.speed = parseFloat(b.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  const VIEWS = { back: [Math.PI, 0.1], q: [Math.PI - 0.5, 0.12], side: [Math.PI / 2, 0.06], front: [0, 0.08] };
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
    const v = VIEWS[b.dataset.view];
    let d = v[0] - state.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    state.yawTo = state.yaw + d; state.pitchTo = v[1];
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  $('#btn-labels').addEventListener('click', (e) => {
    state.labels = !state.labels; e.currentTarget.setAttribute('aria-pressed', state.labels ? 'true' : 'false');
  });
  $('#btn-deep').addEventListener('click', () => setDeep(!state.deep));

  /* ======================= 3D ======================= */
  const stage = $('#stage'), canvas = $('#gl');
  if (!window.THREE) { stage.classList.add('nogl'); return; }
  const THREE = window.THREE;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
  catch (err) { stage.classList.add('nogl'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));   // 1.5 looks close to 2 and draws 44% fewer pixels
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
  scene.add(camera);
  const TARGET = new THREE.Vector3(EX.view.target[0], EX.view.target[1], EX.view.target[2]);
  let VIEW = EX.view;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8690, 0.22));
  const key = new THREE.DirectionalLight(0xffffff, 0.42); key.position.set(-1.4, 1.8, 1.2); camera.add(key);
  /* Fixed overhead light, like a gym's: this is the one that casts shadows. */
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;   // redrawn only when the pose changes
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const sun = new THREE.DirectionalLight(0xfff5e8, 0.62); sun.position.set(-0.9, 5.0, 0.7);
  sun.target.position.set(0, 0.8, 0.25); scene.add(sun); scene.add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  (function (sc) { sc.left = -1.5; sc.right = 1.5; sc.top = 1.7; sc.bottom = -1.7; sc.near = 0.5; sc.far = 9; })(sun.shadow.camera);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  scene.add(key.target); key.target.position.copy(TARGET);
  const rim = new THREE.DirectionalLight(0xdfe8f2, 0.38); rim.position.set(2.2, 1.2, -5); camera.add(rim);
  scene.add(rim.target); rim.target.position.copy(TARGET);

  /* Studio environment (gradient sky and three light panels) so materials have something to reflect. */
  (function buildEnvironment() {
    const es = new THREE.Scene(), sg = new THREE.SphereGeometry(12, 32, 16);
    const P = sg.attributes.position, cl = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const t = P.getY(i) / 12, up = Math.max(0, t), dn = Math.max(0, -t);
      cl[i * 3] = 0.52 + 0.55 * up - 0.36 * dn; cl[i * 3 + 1] = 0.54 + 0.55 * up - 0.38 * dn; cl[i * 3 + 2] = 0.57 + 0.56 * up - 0.41 * dn;
    }
    sg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const panel = (w, h, x, y, z, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.03), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 1, 0); es.add(m);
    };
    panel(7, 4, -5, 6, -7, 5); panel(5, 5, 7, 4, 3, 3.2); panel(6, 6, 0, 10, 2, 2.4);
    try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.035).texture; pm.dispose(); } catch (err) { /* no environment: the direct lights remain */ }
  })();

  const col = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const YAX = new THREE.Vector3(0, 1, 0);

  /* Skin: matte, with a warm rim on silhouettes that mimics light passing through skin. */
  function skinShader(shader) {
    shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>',
      'float skRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.6);\ngl_FragColor.rgb += vec3(0.36, 0.17, 0.11) * skRim * 0.3;\n#include <tonemapping_fragment>');
  }
  const shellMat = new THREE.MeshStandardMaterial({ color: col(0xCEC4BA), roughness: 0.6, metalness: 0, envMapIntensity: 0.34 });
  shellMat.onBeforeCompile = skinShader;
  const handMat = new THREE.MeshStandardMaterial({ color: col(0xCEC4BA), roughness: 0.6, metalness: 0, envMapIntensity: 0.34, side: THREE.DoubleSide });
  handMat.onBeforeCompile = skinShader;
  const frameMat = new THREE.MeshStandardMaterial({ color: col(0x66727E), roughness: 0.5, metalness: 0.35, envMapIntensity: 0.7, transparent: true });
  const padMat = new THREE.MeshStandardMaterial({ color: col(0x2E363F), roughness: 0.62, metalness: 0, envMapIntensity: 0.6, transparent: true });
  const steelMat = new THREE.MeshStandardMaterial({ color: col(0xC9D1D9), roughness: 0.2, metalness: 0.95, envMapIntensity: 1.25 });
  const cableMat = new THREE.MeshStandardMaterial({ color: col(0x2C343C), roughness: 0.6, metalness: 0.3 });
  const plateMat = new THREE.MeshStandardMaterial({ color: col(0x4B5661), roughness: 0.6, metalness: 0.3, transparent: true });
  const rodMat = new THREE.MeshStandardMaterial({ color: col(0xC9D1D9), roughness: 0.2, metalness: 0.95, envMapIntensity: 1.25, transparent: true });
  const ghosts = [];
  const fadeMats = [frameMat, padMat, plateMat, rodMat];

  let PARENT = scene;   // where the pieces made by limb, ball, box and loft are attached
  function limb(rA, rB, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, 1, 22, 1, false), mat || shellMat);
    PARENT.add(m); return m;
  }
  function place(mesh, a, b) {
    const A = v3(a), d = v3(b).sub(A), L = d.length();
    mesh.position.copy(A).addScaledVector(d, 0.5); mesh.scale.set(1, L, 1);
    mesh.quaternion.setFromUnitVectors(YAX, d.normalize());
  }
  /* Elliptical-section tube along Y (0..1). secs = [t, rx, rz, ox, oz], in metres. */
  function loftGeo(secs, radial, rings) {
    const C = radial || 22, R = rings || 22, pos = new Float32Array(R * C * 3), idx = [];
    const at = (t, k) => {
      let j = 0; while (j < secs.length - 2 && t > secs[j + 1][0]) j++;
      const p0 = secs[Math.max(0, j - 1)], p1 = secs[j], p2 = secs[j + 1], p3 = secs[Math.min(secs.length - 1, j + 2)];
      const h = p2[0] - p1[0], u = Math.min(1, Math.max(0, (t - p1[0]) / h)), u2 = u * u, u3 = u2 * u;
      const m1 = ((p2[k] || 0) - (p0[k] || 0)) / ((p2[0] - p0[0]) || 1) * h, m2 = ((p3[k] || 0) - (p1[k] || 0)) / ((p3[0] - p1[0]) || 1) * h;
      return (2 * u3 - 3 * u2 + 1) * (p1[k] || 0) + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * (p2[k] || 0) + (u3 - u2) * m2;
    };
    for (let i = 0; i < R; i++) {
      const t = i / (R - 1), rx = Math.max(0.001, at(t, 1)), rz = Math.max(0.001, at(t, 2)), ox = at(t, 3), oz = at(t, 4);
      for (let j = 0; j < C; j++) {
        const a = 2 * Math.PI * j / C, o = (i * C + j) * 3;
        pos[o] = ox + rx * Math.cos(a); pos[o + 1] = t; pos[o + 2] = oz + rz * Math.sin(a);
      }
    }
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C; j++) {
      const a = i * C + j, b = i * C + (j + 1) % C, c = a + C, d = b + C; idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function loft(secs, mat) {
    const m = new THREE.Mesh(loftGeo(secs), mat || shellMat); m.matrixAutoUpdate = false; m.frustumCulled = false; PARENT.add(m); return m;
  }
  /* Places a tube from a to b; zRef sets where its local Z axis points. */
  function placeFrame(mesh, a, b, zRef) {
    const d = V.sub(b, a), L = V.len(d), Yv = V.mul(d, 1 / L);
    const Zv = V.norm(V.sub(zRef, V.mul(Yv, V.dot(zRef, Yv)))), Xv = V.cross(Yv, Zv);
    mesh.matrix.makeBasis(v3(Xv), v3(Yv).multiplyScalar(L), v3(Zv)); mesh.matrix.setPosition(a[0], a[1], a[2]);
    mesh.matrixWorldNeedsUpdate = true;
  }
  /* Ring-based mesh builder (fingers, palm, ellipsoids). */
  function GeoBuilder() { this.pos = []; this.idx = []; }
  GeoBuilder.prototype.rings = function (R) {
    const base = this.pos.length / 3, C = R[0].length;
    for (let i = 0; i < R.length; i++) for (let j = 0; j < C; j++) this.pos.push(R[i][j][0], R[i][j][1], R[i][j][2]);
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < C; j++) {
      const a = base + i * C + j, b = base + i * C + (j + 1) % C, c = a + C, d = b + C; this.idx.push(a, c, b, b, c, d);
    }
  };
  GeoBuilder.prototype.ellipsoid = function (c, r, C, Rn) {
    C = C || 12; Rn = Rn || 8; const R = [];
    for (let i = 0; i <= Rn; i++) {
      const th = Math.PI * i / Rn, ring = [];
      for (let j = 0; j < C; j++) { const ph = 2 * Math.PI * j / C; ring.push([c[0] + r[0] * Math.sin(th) * Math.cos(ph), c[1] + r[1] * Math.cos(th), c[2] + r[2] * Math.sin(th) * Math.sin(ph)]); }
      R.push(ring);
    }
    this.rings(R);
  };
  /* Finger: arc around the bar axis (local X axis), from angle a0 to a1. */
  GeoBuilder.prototype.arc = function (x0, Rc, r0, r1, a0, a1, n, C) {
    const R = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, ph = a0 + (a1 - a0) * t, r = r0 + (r1 - r0) * t, ring = [];
      for (let j = 0; j < C; j++) {
        const a = 2 * Math.PI * j / C, cn = Math.cos(a) * r, sn = Math.sin(a) * r;
        ring.push([x0 + sn, (Rc + cn) * Math.cos(ph), (Rc + cn) * Math.sin(ph)]);
      }
      R.push(ring);
    }
    this.rings(R);
    return [x0, Rc * Math.cos(a1), Rc * Math.sin(a1)];
  };
  /* Elliptical tube along a polyline in the local YZ plane: width along X, thickness perpendicular to the path. */
  GeoBuilder.prototype.slab = function (pts, widths, thick, C) {
    const R = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const ty = b[1] - a[1], tz = b[2] - a[2], tl = Math.hypot(ty, tz) || 1, ny = -tz / tl, nz = ty / tl, ring = [];
      for (let j = 0; j < C; j++) {
        const an = 2 * Math.PI * j / C, w = Math.cos(an) * widths[i], h = Math.sin(an) * thick[i];
        ring.push([pts[i][0] + w, pts[i][1] + ny * h, pts[i][2] + nz * h]);
      }
      R.push(ring);
    }
    this.rings(R);
  };
  GeoBuilder.prototype.build = function () {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  };

  function ball(r, mat, parent) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), mat || shellMat);
    (parent || PARENT).add(m); return m;
  }
  function box(w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); PARENT.add(m); return m;
  }

  /* ---------- body: skinned human mesh (derived from MakeHuman, CC0) ---------- */
  const AB = window.ATLAS_BODY, MJ = AB.meta.joints, SEGS = AB.meta.segs.concat(['toeL', 'toeR']), SI = {};   // the toes get their own bones, so they can stay flat while the heel lifts
  SEGS.forEach((n, i) => { SI[n] = i; });
  const unb64 = (str, T) => { const bin = atob(str), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new T(u8.buffer); };
  const bones = SEGS.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });
  function eyeShader(shader) {
    shader.uniforms.uEye = { value: new THREE.Vector3(MJ.eyeL[0], MJ.eyeL[1], MJ.eyeL[2]) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'varying vec3 vHp;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHp = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', 'uniform vec3 uEye; varying vec3 vHp;\n#include <common>')
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        'vec3 ed = normalize(vec3(abs(vHp.x) - uEye.x, vHp.y - uEye.y, vHp.z - uEye.z));',
        'float eIris = smoothstep(0.80, 0.84, ed.z), ePup = smoothstep(0.955, 0.97, ed.z);',
        'diffuseColor.rgb = mix(vec3(0.84, 0.83, 0.80), vec3(0.15, 0.09, 0.05) * (0.7 + 0.6 * ed.z), eIris);',
        'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008), ePup);'
      ].join('\n'));
  }
  const bodyMesh = (function buildBody() {
    const g = new THREE.BufferGeometry();
    const si8 = unb64(AB.skinIndex, Uint8Array), sw8 = unb64(AB.skinWeight, Uint8Array);
    const si = new Uint16Array(si8.length), sw = new Float32Array(sw8.length);
    for (let i = 0; i < si8.length; i++) { si[i] = si8[i]; sw[i] = sw8[i] / 255; }
    const P0 = unb64(AB.pos, Float32Array);
    for (let i = 0; i < AB.meta.counts.body; i++) {
      const share = V.smooth((P0[i * 3 + 2] - BODY.ballZ + 0.014) / 0.028); if (!share) continue;
      for (let k = 0; k < 4; k++) {
        const foot = si[i * 4 + k] === SI.footL ? 'L' : si[i * 4 + k] === SI.footR ? 'R' : '', w = sw[i * 4 + k]; if (!foot || !w) continue;
        for (let q = 0; q < 4; q++) if (!sw[i * 4 + q]) { si[i * 4 + q] = SI['toe' + foot]; sw[i * 4 + q] = w * share; sw[i * 4 + k] = w * (1 - share); break; }
        break;
      }
    }
    const iB = unb64(AB.idxBody, Uint16Array), iE = unb64(AB.idxEyes, Uint16Array), idx = new Uint16Array(iB.length + iE.length);
    idx.set(iB); idx.set(iE, iB.length);
    g.setAttribute('position', new THREE.BufferAttribute(P0, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.addGroup(0, iB.length, 0); g.addGroup(iB.length, iE.length, 1);
    g.computeVertexNormals();
    const skin = new THREE.MeshStandardMaterial({ color: col(0xCEC4BA), roughness: 0.6, metalness: 0, envMapIntensity: 0.34, skinning: true });
    skin.onBeforeCompile = skinShader;
    const eye = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.6, skinning: true });
    eye.onBeforeCompile = eyeShader;
    const m = new THREE.SkinnedMesh(g, [skin, eye]); m.frustumCulled = false;
    bones.forEach((b) => m.add(b));
    m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    scene.add(m); return m;
  })();

  /* Each bone holds the rigid transform that moves its patch of skin from the rest pose to the current pose. */
  const _q = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _m = new THREE.Matrix4(), _t = new THREE.Vector3();
  function setRigid(m, bo, bx, by, bz, po, px, py, pz) {   // T(po) · [px py pz] · [bx by bz]ᵀ · T(−bo)
    const r = [0, 0, 0, 0, 0, 0, 0, 0, 0], t = [0, 0, 0];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = px[i] * bx[j] + py[i] * by[j] + pz[i] * bz[j];
    for (let i = 0; i < 3; i++) t[i] = po[i] - (r[i * 3] * bo[0] + r[i * 3 + 1] * bo[1] + r[i * 3 + 2] * bo[2]);
    m.set(r[0], r[1], r[2], t[0], r[3], r[4], r[5], t[1], r[6], r[7], r[8], t[2], 0, 0, 0, 1);
  }
  function setPivot(m, q, bo, po) {   // rotates by q about bo and moves bo to po
    m.makeRotationFromQuaternion(q);
    _t.set(bo[0], bo[1], bo[2]).applyMatrix4(m);
    m.setPosition(po[0] - _t.x, po[1] - _t.y, po[2] - _t.z);
  }
  const BIND = {};
  [1, -1].forEach((sd) => {
    const s = sd > 0 ? 'L' : 'R', gh = MJ['gh' + s], el = MJ['elbow' + s], wr = MJ['wrist' + s], sc = MJ['sc' + s];
    const u = V.norm(V.sub(el, gh)), vv = V.norm(V.sub(wr, el));
    const f = V.norm(V.sub(vv, V.mul(u, V.dot(vv, u)))), l = V.mul(V.cross(f, u), sd), f2 = V.mul(V.cross(vv, l), sd);
    const th = V.sub(MJ['f21' + s], MJ['f51' + s]);
    const t = V.norm(V.sub(th, V.mul(vv, V.dot(th, vv)))), pn = V.mul(V.cross(vv, t), sd);
    const hv = V.norm(V.sub(MJ['f31' + s], wr)), ht = V.norm(V.sub(th, V.mul(hv, V.dot(th, hv)))), hp = V.mul(V.cross(hv, ht), sd);
    BIND[sd] = { gh, el, wr, sc, u, f, l, vv, f2, t, p: pn, hv, ht, hp, dClav: V.norm(V.sub(gh, sc)) };
  });
  /* Legs: each exercise gives the thigh, shin and foot directions. They stay still during the rep. */
  function legPose(legs, sd) {
    const s = sd > 0 ? 'L' : 'R', hip = MJ['hip' + s], knee = MJ['knee' + s], ankle = MJ['ankle' + s], toe = MJ['toe' + s];
    const hipW = [hip[0], BODY.hipY, 0];
    const dT = V.norm([sd * legs.thigh[0], legs.thigh[1], legs.thigh[2]]), dS = V.norm([sd * legs.shin[0], legs.shin[1], legs.shin[2]]);
    const kneeW = V.add(hipW, V.mul(dT, V.len(V.sub(knee, hip)))), ankleW = V.add(kneeW, V.mul(dS, V.len(V.sub(ankle, knee))));
    const qT = new THREE.Quaternion().setFromUnitVectors(v3(V.norm(V.sub(knee, hip))), v3(dT));
    const qS = new THREE.Quaternion().setFromUnitVectors(v3(V.norm(V.sub(ankle, knee))), v3(dS));
    const qF = new THREE.Quaternion();
    if (legs.foot) qF.setFromUnitVectors(v3(V.norm(V.sub(toe, ankle))), v3(V.norm([sd * legs.foot[0], legs.foot[1], legs.foot[2]])));
    return { s, hip, knee, ankle, hipW, kneeW, ankleW, qT, qS, qF };
  }
  function poseLegs(legs) {
    [1, -1].forEach((sd) => {
      const L = legPose(legs, sd);
      setPivot(bones[SI['thigh' + L.s]].matrix, L.qT, L.hip, L.hipW);
      setPivot(bones[SI['shin' + L.s]].matrix, L.qS, L.knee, L.kneeW);
      setPivot(bones[SI['foot' + L.s]].matrix, L.qF, L.ankle, L.ankleW);
      bones[SI['toe' + L.s]].matrix.copy(bones[SI['foot' + L.s]].matrix);
    });
    for (let i = 0; i < bones.length; i++) bones[i].matrixWorldNeedsUpdate = true;
  }
  /* Legs that move during the rep (squat): world hip, knee and ankle come from the kinematics. */
  function poseLegsLive(legs, flat) {
    [1, -1].forEach((sd) => {
      const s = sd > 0 ? 'L' : 'R', L = legs[sd], hip = MJ['hip' + s], knee = MJ['knee' + s], ankle = MJ['ankle' + s], toe = MJ['toe' + s];
      _q.setFromUnitVectors(v3(V.norm(V.sub(knee, hip))), v3(V.norm(V.sub(L.K, L.H)))); setPivot(bones[SI['thigh' + s]].matrix, _q, hip, L.H);
      _q.setFromUnitVectors(v3(V.norm(V.sub(ankle, knee))), v3(V.norm(V.sub(L.A, L.K)))); setPivot(bones[SI['shin' + s]].matrix, _q, knee, L.K);
      _q.setFromUnitVectors(v3(V.norm(V.sub(toe, ankle))), v3(L.foot)); setPivot(bones[SI['foot' + s]].matrix, _q, ankle, L.A);
      const tb = bones[SI['toe' + s]].matrix;
      if (flat) { _q.set(0, 0, 0, 1); setPivot(tb, _q, [ankle[0], AB.meta.floor, BODY.ballZ], L.ball); } else tb.copy(bones[SI['foot' + s]].matrix);
    });
  }
  function poseBody(ctx, MF) {
    bones[0].matrix.copy(MF);
    _qf.setFromRotationMatrix(MF);
    [1, -1].forEach((sd) => {
      const s = sd > 0 ? 'L' : 'R', c = ctx[sd], B = BIND[sd];
      /* clavicle: rotates at the sternoclavicular joint until it points at the shoulder */
      _q.setFromUnitVectors(v3(B.dClav), v3(V.norm(V.sub(c.G, B.sc))));
      setPivot(_m, _q, B.sc, B.sc); bones[SI['clav' + s]].matrix.multiplyMatrices(MF, _m);
      /* upper half of the arm: swing only; lower half: twist as well, to spread the rotation */
      _t.set(B.u[0], B.u[1], B.u[2]).applyQuaternion(_q).applyQuaternion(_qf);
      _qs.setFromUnitVectors(_t.normalize(), v3(c.u)).multiply(_qf).multiply(_q);
      setPivot(bones[SI['armA' + s]].matrix, _qs, B.gh, c.S);
      setRigid(bones[SI['armB' + s]].matrix, B.gh, B.u, B.f, B.l, c.S, c.u, c.f, c.lat);
      /* forearm: near the elbow it follows the hinge; near the wrist it follows the hand (pronation) */
      setRigid(bones[SI['foreA' + s]].matrix, B.el, B.vv, B.f2, B.l, c.E, c.v, V.mul(V.cross(c.v, c.lat), sd), c.lat);
      const tp = V.norm(V.sub(c.hx, V.mul(c.v, V.dot(c.hx, c.v))));
      setRigid(bones[SI['foreB' + s]].matrix, B.el, B.vv, B.t, B.p, c.E, c.v, tp, V.mul(V.cross(c.v, tp), sd));
      setRigid(bones[SI['hand' + s]].matrix, B.wr, B.hv, B.ht, B.hp, c.wrist, c.hy, c.hx, c.hz);
    });
    for (let i = 0; i < bones.length; i++) bones[i].matrixWorldNeedsUpdate = true;
  }

  /* ---------- machines: one per exercise, each in its own group ---------- */
  function roundedPad(w, h, r) {
    const x = -w / 2, y = -h / 2, sh = new THREE.Shape();
    sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r);
    sh.lineTo(x + w, y + h - r); sh.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    sh.lineTo(x + r, y + h); sh.quadraticCurveTo(x, y + h, x, y + h - r); sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 4, curveSegments: 8 });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, padMat); PARENT.add(m); return m;
  }
  function pulleyAt(y, z) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24), rodMat);
    p.rotation.z = Math.PI / 2; p.position.set(0, y, z); PARENT.add(p); return p;
  }
  const knobMat = new THREE.MeshStandardMaterial({ color: col(0xB5282F), roughness: 0.45, transparent: true }); fadeMats.push(knobMat);
  /* Weight stack: separate plates with gaps; the top five rise with the bar. */
  function makeStack(colZ) {
    const PLATE_H = 0.036, PLATE_P = 0.04, Y0 = 0.07, FIXED = 12, MOVING = 5, top = Y0 + (FIXED + MOVING) * PLATE_P;
    const plateG = new THREE.BoxGeometry(0.24, PLATE_H, 0.11), moving = new THREE.Group(); PARENT.add(moving);
    for (let i = 0; i < FIXED + MOVING; i++) {
      const m = new THREE.Mesh(plateG, plateMat); m.position.set(0, Y0 + PLATE_H / 2 + i * PLATE_P, colZ);
      (i < FIXED ? PARENT : moving).add(m);
    }
    const pinY = Y0 + PLATE_H / 2 + FIXED * PLATE_P;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 10), rodMat);
    pin.rotation.x = Math.PI / 2; pin.position.set(0, pinY, colZ - 0.075); moving.add(pin);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), knobMat); knob.position.set(0, pinY, colZ - 0.112); moving.add(knob);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.06), frameMat); cap.position.set(0, top + 0.015, colZ); moving.add(cap);
    return { moving, top };
  }
  /* Wide bar with bent ends. The hook points toward +Y. */
  function makeBar() {
    const bar = new THREE.Group();
    const add = (a, b, r) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 16), steelMat);
      const A = v3(a), d = v3(b).sub(A), L = d.length();
      m.position.copy(A).addScaledVector(d, 0.5); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(YAX, d.normalize()); bar.add(m);
    };
    add([-0.48, 0, 0], [0.48, 0, 0], 0.0145);
    add([0.48, 0, 0], [0.63, -0.075, 0], 0.0145);
    add([-0.48, 0, 0], [-0.63, -0.075, 0], 0.0145);
    add([0, 0, 0], [0, 0.06, 0], 0.01);
    PARENT.add(bar); return bar;
  }
  const BUILD = {
    pulldown: function (ex) {
      const kin = ex.kin, g = new THREE.Group(); scene.add(g); PARENT = g;
      const PULLEY_Y = 2.12, COL_Z = 0.78;
      roundedPad(0.40, 0.38, 0.06).position.set(0, 0.392, 0.07);
      box(0.07, 0.38, 0.07, 0, 0.20, 0.07, frameMat);
      box(0.07, 0.05, 1.20, 0, 0.025, 0.40, frameMat);
      box(0.62, 0.05, 0.07, 0, 0.025, 0.07, frameMat);
      box(0.62, 0.05, 0.07, 0, 0.025, COL_Z, frameMat);
      [-1, 1].forEach((sd) => {
        box(0.05, 2.2, 0.05, sd * 0.17, 1.1, COL_Z, frameMat);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.22, 20), padMat);
        pad.rotation.z = Math.PI / 2; pad.position.set(sd * 0.125, 0.688, 0.30); g.add(pad);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.1, 8), rodMat);
        rod.position.set(sd * 0.07, 1.1, COL_Z); g.add(rod);
      });
      box(0.05, 0.05, 0.50, 0, 0.688, 0.54, frameMat);
      box(0.40, 0.06, 0.06, 0, 2.2, COL_Z, frameMat);
      box(0.06, 0.06, COL_Z + 0.02, 0, 2.2, (COL_Z + 0.02) / 2 - 0.02, frameMat);
      pulleyAt(PULLEY_Y, kin.pulleyZ + 0.06); pulleyAt(PULLEY_Y, COL_Z - 0.07);
      const st = makeStack(COL_Z);
      const cableBar = limb(0.0045, 0.0045, cableMat), cableStack = limb(0.0045, 0.0045, cableMat);
      place(limb(0.0045, 0.0045, cableMat), [0, PULLEY_Y + 0.06, kin.pulleyZ + 0.06], [0, PULLEY_Y + 0.06, COL_Z - 0.07]);
      const bar = makeBar();
      PARENT = scene;
      return {
        group: g,
        update: function (p, lift) {
          bar.position.set(p.bar[0], p.bar[1], p.bar[2]);
          place(cableBar, [0, p.bar[1] + 0.06, p.bar[2]], [0, PULLEY_Y, kin.pulleyZ]);
          st.moving.position.y = lift;
          place(cableStack, [0, st.top + 0.03 + lift, COL_Z], [0, PULLEY_Y, COL_Z]);
        }
      };
    },
    /* Low-pulley row: long bench, angled foot plates, low pulley and weight tower in front. */
    row: function (ex) {
      const kin = ex.kin, g = new THREE.Group(); scene.add(g); PARENT = g;
      const PY = kin.lowPulley[0], PZ = kin.lowPulley[1], TZ = 1.80, TOPY = 1.74, TPY = TOPY - 0.09;
      roundedPad(0.34, 0.84, 0.06).position.set(0, 0.392, 0.14);
      box(0.07, 0.38, 0.07, 0, 0.20, -0.14, frameMat); box(0.07, 0.38, 0.07, 0, 0.20, 0.42, frameMat);
      box(0.07, 0.05, 2.30, 0, 0.025, 0.77, frameMat);
      box(0.50, 0.05, 0.07, 0, 0.025, -0.30, frameMat); box(0.62, 0.05, 0.07, 0, 0.025, TZ, frameMat);
      [-1, 1].forEach((sd) => {
        box(0.05, TOPY, 0.05, sd * 0.17, TOPY / 2, TZ, frameMat);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, TOPY - 0.1, 8), rodMat);
        rod.position.set(sd * 0.07, TOPY / 2, TZ); g.add(rod);
        /* foot plates: one under each sole, tilted like the foot */
        const L = legPose(kin.legs, sd), drop = MJ['ankle' + L.s][1] - AB.meta.floor;
        const c = new THREE.Vector3(0, -(drop + 0.012), 0.075).applyQuaternion(L.qF).add(v3(L.ankleW));
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.30), plateMat);
        plate.quaternion.copy(L.qF); plate.position.copy(c); g.add(plate);
        box(0.04, c.y, 0.04, c.x, c.y / 2, c.z + 0.03, frameMat);
        if (sd > 0) box(Math.abs(c.x) * 2 + 0.04, 0.04, 0.04, 0, c.y - 0.02, c.z + 0.03, frameMat);
      });
      box(0.40, 0.06, 0.06, 0, TOPY, TZ, frameMat);
      box(0.05, PY + 0.07, 0.05, 0.045, (PY + 0.07) / 2, PZ, frameMat);
      pulleyAt(PY, PZ); pulleyAt(TPY, TZ - 0.06);
      const st = makeStack(TZ);
      const cableBar = limb(0.0045, 0.0045, cableMat), cableStack = limb(0.0045, 0.0045, cableMat);
      place(limb(0.0045, 0.0045, cableMat), [0, PY, PZ + 0.06], [0, TPY, TZ - 0.12]);
      const bar = makeBar(); bar.rotation.x = Math.PI / 2;
      PARENT = scene;
      return {
        group: g,
        update: function (p, lift) {
          bar.position.set(p.bar[0], p.bar[1], p.bar[2]);
          place(cableBar, [0, p.bar[1], p.bar[2] + 0.06], [0, PY + 0.055, PZ - 0.02]);
          st.moving.position.y = lift;
          place(cableStack, [0, st.top + 0.03 + lift, TZ], [0, TPY, TZ]);
        }
      };
    }
  };
  /* Hack squat: inclined rails, a carriage (back pad, shoulder pads, handles) that rides with the torso,
     and a fixed, tilted foot platform. */
  BUILD.hack = function (ex) {
    const kin = ex.kin, g = new THREE.Group(); scene.add(g); PARENT = g;
    const prep = K.prepare(kin), d = prep.down, F = K.frame(prep.lean).F, hip0 = prep.hip0;
    const railAt = (tau, x, back) => V.add(V.add(hip0, V.mul(d, tau)), V.add([x, 0, 0], V.mul(F, back)));
    const t0 = -0.85, t1 = prep.travel + 0.32, BACK = -0.27;
    [-1, 1].forEach((sd) => {
      const a = railAt(t0, sd * 0.16, BACK), b = railAt(t1, sd * 0.16, BACK);
      place(limb(0.022, 0.022, rodMat), a, b);
      place(limb(0.03, 0.03, frameMat), railAt(t0 - 0.04, sd * 0.16, BACK - 0.06), railAt(t1 + 0.04, sd * 0.16, BACK - 0.06));
      const top = railAt(t0, sd * 0.16, BACK - 0.06), low = railAt(t1, sd * 0.16, BACK - 0.06);
      box(0.05, top[1], 0.05, top[0], top[1] / 2, top[2], frameMat);
      box(0.05, low[1], 0.05, low[0], low[1] / 2, low[2], frameMat);
    });
    const topC = railAt(t0, 0, BACK - 0.06), lowC = railAt(t1, 0, BACK - 0.06);
    box(0.40, 0.05, 0.05, 0, topC[1], topC[2], frameMat);
    box(0.07, 0.05, Math.abs(prep.ankles[1][2] - topC[2]) + 0.5, 0, 0.025, (prep.ankles[1][2] + topC[2]) / 2 - 0.05, frameMat);
    box(0.62, 0.05, 0.07, 0, 0.025, topC[2], frameMat); box(0.62, 0.05, 0.07, 0, 0.025, lowC[2], frameMat);
    /* foot platform: one wide plate under both soles, tilted like the feet */
    const qF = new THREE.Quaternion().setFromUnitVectors(v3(V.norm(V.sub(MJ.toeL, MJ.ankleL))), v3(V.norm([0, kin.footDir[1], kin.footDir[2]])));
    const drop = MJ.ankleL[1] - AB.meta.floor, A = prep.ankles[1];
    const c = new THREE.Vector3(0, -(drop + 0.016), 0.06).applyQuaternion(qF).add(new THREE.Vector3(0, A[1], A[2]));
    const plat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.52), plateMat); plat.quaternion.copy(qF); plat.position.copy(c); g.add(plat);
    [-1, 1].forEach((sd) => { box(0.05, c.y, 0.05, sd * 0.26, c.y / 2, c.z + 0.1, frameMat); box(0.05, c.y - 0.08, 0.05, sd * 0.26, (c.y - 0.08) / 2, c.z - 0.14, frameMat); });
    /* carriage: built in the torso frame, moved every frame */
    const car = new THREE.Group(); car.matrixAutoUpdate = false; g.add(car); PARENT = car;
    const back = roundedPad(0.38, 0.66, 0.06); back.rotation.x = Math.PI / 2; back.position.set(0, 0.34, -0.152);
    const head = roundedPad(0.24, 0.16, 0.05); head.rotation.x = Math.PI / 2; head.position.set(0, 0.84, -0.16);
    box(0.30, 0.86, 0.05, 0, 0.33, -0.21, frameMat);
    [-1, 1].forEach((sd) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 20), padMat);
      pad.rotation.x = Math.PI / 2; pad.position.set(sd * 0.11, 0.615, 0.03); car.add(pad);
      box(0.03, 0.03, 0.26, sd * 0.11, 0.565, -0.07, frameMat);
      const hz = kin.handles[2], hy = kin.handles[1];
      const handle = limb(0.016, 0.016, padMat); place(handle, [sd * (kin.gripHalf - 0.07), hy, hz], [sd * (kin.gripHalf + 0.07), hy, hz]);
      place(limb(0.011, 0.011, rodMat), [sd * 0.11, 0.565, 0.03], [sd * (kin.gripHalf - 0.06), hy, hz]);
      /* plate horn with two plates */
      place(limb(0.022, 0.022, rodMat), [sd * 0.19, 0.12, -0.24], [sd * 0.40, 0.12, -0.24]);
      [0.27, 0.315].forEach((x) => {
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.035, 36), plateMat);
        pl.rotation.z = Math.PI / 2; pl.position.set(sd * x, 0.12, -0.24); car.add(pl);
      });
    });
    PARENT = scene;
    return {
      group: g,
      update: function (p) {
        const fr = p.fr;
        car.matrix.makeBasis(v3(fr.R), v3(fr.U), v3(fr.F)); car.matrix.setPosition(fr.o[0], fr.o[1], fr.o[2]);
        car.matrixWorldNeedsUpdate = true;
      }
    };
  };
  /* Seated leg extension and leg curl. Both have a backrest, a short seat, a lever that turns about the knee and a stack behind.
     Extension: the roller sits on the front of the ankles. Curl: behind the calves, with a pad holding the thighs down. */
  BUILD.knee = function (ex) {
    const kin = ex.kin, g = new THREE.Group(); scene.add(g); PARENT = g;
    const prep = K.prepare(kin), Y = kin.hipY, curl = kin.curl, p0 = K.pose(0, prep), knee = p0.legs[1].K, SX = -0.30, TZ = -0.86;
    /* the curl's seat is see-through: the muscles that matter are pressed against it */
    const seatMat = curl ? new THREE.MeshStandardMaterial({ color: col(0x55636F), roughness: 0.6, transparent: true, opacity: 0.22, depthWrite: false }) : padMat;
    const seatL = knee[2] - 0.09 + 0.14, seat = roundedPad(0.44, seatL, 0.06);
    seat.material = seatMat; seat.position.set(0, Y - 0.156, seatL / 2 - 0.14); seat.rotation.x = -V.rad(kin.thighUp || 0); seat.userData.noCast = !!curl;
    /* frame: a spine on the floor, posts, and side rails that carry the seat without hiding the thighs */
    box(0.07, 0.05, knee[2] - TZ + 0.2, 0, 0.025, (knee[2] + TZ) / 2, frameMat);
    box(0.66, 0.05, 0.07, 0, 0.025, knee[2] + 0.06, frameMat); box(0.62, 0.05, 0.07, 0, 0.025, TZ, frameMat);
    box(0.07, Y - 0.2, 0.07, 0, (Y - 0.2) / 2, -0.10, frameMat);
    [-1, 1].forEach((sd) => box(0.035, 0.035, seatL - 0.04, sd * 0.2, Y - 0.2, seatL / 2 - 0.14, frameMat));
    box(0.05, knee[1], 0.05, SX, knee[1] / 2, knee[2], frameMat);
    box(0.05, 0.05, knee[2] + 0.1, SX, Y - 0.2, knee[2] / 2 - 0.05, frameMat); box(0.32, 0.05, 0.05, SX / 2, Y - 0.2, -0.10, frameMat);
    /* backrest, in the torso frame */
    const car = new THREE.Group(); car.matrixAutoUpdate = false; g.add(car); PARENT = car;
    const fr = prep.fr; car.matrix.makeBasis(v3(fr.R), v3(fr.U), v3(fr.F)); car.matrix.setPosition(fr.o[0], fr.o[1], fr.o[2]);
    const back = roundedPad(0.40, 0.62, 0.06); back.rotation.x = Math.PI / 2; back.position.set(0, 0.34, -0.155);
    box(0.08, 0.72, 0.05, 0, 0.24, -0.20, frameMat);
    PARENT = g;
    /* handles beside the hips */
    [-1, 1].forEach((sd) => {
      const h = kin.handles, x = kin.gripHalf;
      place(limb(0.016, 0.016, padMat), [sd * (x - 0.06), h[1], h[2]], [sd * (x + 0.07), h[1], h[2]]);
      place(limb(0.012, 0.012, rodMat), [sd * (x + 0.06), h[1], h[2]], [sd * (x + 0.06), Y - 0.2, h[2]]);
      place(limb(0.012, 0.012, rodMat), [sd * (x + 0.06), Y - 0.2, h[2]], [sd * 0.2, Y - 0.2, h[2]]);
    });
    if (curl) {
      const t = V.add(p0.legs[1].H, V.mul(prep.T, 0.33)), y = t[1] + 0.142;
      place(limb(0.05, 0.05, padMat), [-0.25, y, t[2]], [0.25, y, t[2]]);
      place(limb(0.014, 0.014, rodMat), [SX, y, t[2]], [0.25, y, t[2]]); place(limb(0.018, 0.018, rodMat), [SX, y, t[2]], [SX, knee[1], knee[2]]);
    }
    /* weight tower behind */
    [-1, 1].forEach((sd) => {
      box(0.05, 1.42, 0.05, sd * 0.17, 0.71, TZ, frameMat);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.36, 8), rodMat); rod.position.set(sd * 0.07, 0.70, TZ); g.add(rod);
    });
    box(0.40, 0.06, 0.06, 0, 1.42, TZ, frameMat); pulleyAt(1.34, TZ);
    const st = makeStack(TZ), cable = limb(0.0045, 0.0045, cableMat);
    /* lever: turns about the knee axis */
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 24), plateMat); hub.rotation.z = Math.PI / 2; hub.position.set(SX + 0.045, knee[1], knee[2]); g.add(hub);
    const arm = limb(0.02, 0.02, frameMat), cross = limb(0.013, 0.013, rodMat), roll = limb(0.047, 0.047, padMat);
    PARENT = scene;
    return {
      group: g,
      update: function (p, lift) {
        const c = V.add([0, knee[1], knee[2]], V.add(V.mul(p.shinDir, curl ? 0.36 : 0.385), V.mul(p.shinFront, curl ? -0.108 : 0.092)));
        place(arm, [SX + 0.045, knee[1], knee[2]], [SX + 0.045, c[1], c[2]]);
        place(cross, [SX + 0.045, c[1], c[2]], [0.27, c[1], c[2]]); place(roll, [-0.235, c[1], c[2]], [0.255, c[1], c[2]]);
        st.moving.position.y = lift; place(cable, [0, st.top + 0.03 + lift, TZ], [0, 1.34, TZ]);
      }
    };
  };
  /* Materials that would hide the figure from some angles: [material, how see-through (0..1) for a camera yaw]. */
  const ghost = (hex, hide) => { const m = new THREE.MeshStandardMaterial({ color: col(hex), roughness: 0.6, metalness: 0.2, envMapIntensity: 0.6, transparent: true }); ghosts.push([m, hide]); return m; };
  /* Barbell: the plates turn see-through from the side, where they would cover the legs. */
  BUILD.barbell = function () {
    const g = new THREE.Group(); scene.add(g); PARENT = g;
    const mat = ghost(0x2F3942, (yaw) => 0.8 * V.smooth((Math.abs(Math.sin(yaw)) - 0.86) / 0.11));
    place(limb(0.0135, 0.0135, steelMat), [-0.62, 0, 0], [0.62, 0, 0]);
    [-1, 1].forEach((sd) => {
      place(limb(0.024, 0.024, steelMat), [sd * 0.62, 0, 0], [sd * 0.86, 0, 0]);
      [[0.655, 0.205, 0.045], [0.70, 0.205, 0.04], [0.738, 0.15, 0.03]].forEach((q) => {
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(q[1], q[1], q[2], 40), mat); pl.rotation.z = Math.PI / 2; pl.position.set(sd * q[0], 0, 0); g.add(pl);
      });
    });
    PARENT = scene;
    return { group: g, update: (p) => { g.position.set(p.bar[0], p.bar[1], p.bar[2]); } };
  };
  /* Standing calf machine: a step under the balls of the feet, shoulder pads on a carriage that slides up two posts. */
  BUILD.calf = function (ex) {
    const kin = ex.kin, g = new THREE.Group(); scene.add(g); PARENT = g;
    const CZ = 0.56, TOP = 1.98, local = CZ - kin.hipZ;
    const step = roundedPad(0.62, 0.28, 0.03); step.material = padMat; step.scale.y = 0.5; step.position.set(0, kin.stepY - 0.027, 0.105);
    box(0.58, kin.stepY - 0.04, 0.24, 0, (kin.stepY - 0.04) / 2, 0.105, frameMat);
    box(0.07, 0.05, CZ + 0.5, 0, 0.025, CZ / 2 - 0.05, frameMat); box(0.62, 0.05, 0.07, 0, 0.025, CZ, frameMat); box(0.62, 0.05, 0.07, 0, 0.025, -0.28, frameMat);
    [-1, 1].forEach((sd) => {
      box(0.05, TOP, 0.05, sd * 0.19, TOP / 2, CZ, frameMat);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, TOP - 0.1, 8), rodMat); rod.position.set(sd * 0.07, TOP / 2, CZ); g.add(rod);
    });
    box(0.43, 0.06, 0.06, 0, TOP, CZ, frameMat); pulleyAt(TOP - 0.09, CZ);
    const st = makeStack(CZ), cable = limb(0.0045, 0.0045, cableMat);
    const car = new THREE.Group(); car.matrixAutoUpdate = false; g.add(car); PARENT = car;
    [-1, 1].forEach((sd) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.2, 20), padMat); pad.rotation.x = Math.PI / 2; pad.position.set(sd * 0.135, 0.612, 0.02); car.add(pad);
      place(limb(0.017, 0.017, frameMat), [sd * 0.135, 0.612, 0.1], [sd * 0.19, 0.612, local]);
      box(0.075, 0.12, 0.075, sd * 0.19, 0.612, local, plateMat);
      const h = kin.handles; place(limb(0.016, 0.016, padMat), [sd * (kin.gripHalf - 0.06), h[1], h[2]], [sd * (kin.gripHalf + 0.07), h[1], h[2]]);
      place(limb(0.011, 0.011, rodMat), [sd * 0.145, 0.612, h[2]], [sd * (kin.gripHalf - 0.05), h[1], h[2]]);
    });
    box(0.34, 0.04, 0.04, 0, 0.612, local, frameMat);
    PARENT = scene;
    return {
      group: g,
      update: function (p, lift) {
        const fr = p.fr; car.matrix.makeBasis(v3(fr.R), v3(fr.U), v3(fr.F)); car.matrix.setPosition(fr.o[0], fr.o[1], fr.o[2]); car.matrixWorldNeedsUpdate = true;
        st.moving.position.y = lift; place(cable, [0, st.top + 0.03 + lift, CZ], [0, TOP - 0.09, CZ]);
      }
    };
  };
  /* A wall to lean on; it turns see-through when the camera goes behind it. */
  BUILD.wall = function (ex) {
    const g = new THREE.Group(); scene.add(g); PARENT = g;
    const z = ex.kin.hipZ - 0.094, mat = ghost(0xAEB8C1, (yaw) => 0.88 * V.smooth((-Math.cos(yaw) - 0.02) / 0.2));
    const w = box(1.5, 2.02, 0.05, 0, 1.01, z - 0.025, mat); w.userData.noCast = true;
    box(1.5, 0.09, 0.012, 0, 0.045, z + 0.006, mat);
    PARENT = scene;
    return { group: g, update: () => {} };
  };
  const machines = {};
  Object.keys(D.exercises).forEach((k) => { machines[k] = BUILD[D.exercises[k].machine](D.exercises[k]); machines[k].group.visible = k === exKey; });

  /* Gym rubber floor: light flecks, tile joints every metre and an edge that fades into the background. */
  const floorMat = new THREE.MeshStandardMaterial({ color: col(0x3B4147), roughness: 0.93, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.22 });
  floorMat.defines = { USE_UV: '' };
  floorMat.onBeforeCompile = function (shader) {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', [
      '#include <color_fragment>',
      'vec2 fp = vUv * 5.2; vec2 fc = fp * 170.0; float ffw = fwidth(fc.x) + fwidth(fc.y);',
      'float fl = fract(sin(dot(floor(fc), vec2(12.9898, 78.233))) * 43758.5453);',
      'float fleck = step(0.94, fl) * (1.0 - smoothstep(0.5, 1.6, ffw));',
      'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.34, 0.38), fleck * 0.55);',
      'vec2 ft = abs(fract(fp) - 0.5); float fsw = fwidth(fp.x) + fwidth(fp.y);',
      'diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.5 - 1.5 * fsw - 0.002, 0.5, max(ft.x, ft.y)) * (1.0 - smoothstep(0.01, 0.03, fsw));',
      'diffuseColor.a *= 1.0 - smoothstep(0.40, 0.98, length(vUv - 0.5) * 2.0);'
    ].join('\n'));
  };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.6, 72), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.001, 0.35); floor.renderOrder = -1; scene.add(floor);
  /* Each exercise takes up a different space: the camera, the shadow light and the floor are repositioned. */
  function applyView(v) {
    VIEW = v; TARGET.set(v.target[0], v.target[1], v.target[2]);
    key.target.position.copy(TARGET); rim.target.position.copy(TARGET);
    sun.target.position.set(0, 0.8, v.floorZ - 0.1); sun.position.set(-0.9, 5.0, v.floorZ + 0.35);
    const sc = sun.shadow.camera;
    sc.left = -v.shadow; sc.right = v.shadow; sc.top = v.shadow + 0.2; sc.bottom = -(v.shadow + 0.2); sc.updateProjectionMatrix();
    floor.position.z = v.floorZ;
  }

  /* Hand in a pronated grip. Local axes: X toward the thumb, Y away from the elbow, Z where the palm faces.
     The origin is the bar's centre; the fingers wrap over the bar and the thumb under it. */
  const handGeo = (function () {
    const gb = new GeoBuilder(), RB = 0.0145, D = Math.PI / 180;
    const fx = [0.031, 0.0105, -0.0095, -0.028], fr = [0.0088, 0.0092, 0.0087, 0.0076], fe = [165, 172, 166, 150];
    for (let i = 0; i < 4; i++) {
      const Rc = RB + fr[i], tip = gb.arc(fx[i], Rc, fr[i], fr[i] * 0.84, -78 * D, fe[i] * D, 16, 9);
      gb.ellipsoid(tip, [fr[i] * 0.84, fr[i] * 0.84, fr[i] * 0.84], 9, 6);
      gb.ellipsoid([fx[i], Rc * Math.cos(-78 * D), Rc * Math.sin(-78 * D)], [fr[i] * 1.1, fr[i] * 1.15, fr[i] * 1.15], 9, 6);
    }
    const tr = 0.0105, tip = gb.arc(0.047, RB + tr, tr, tr * 0.82, -112 * D, -236 * D, 12, 9);
    gb.ellipsoid(tip, [tr * 0.82, tr * 0.82, tr * 0.82], 9, 6);
    gb.slab([[0, -0.068, -0.006], [0, -0.05, -0.010], [0, -0.03, -0.016], [0.001, -0.01, -0.0215], [0.001, 0.006, -0.0235]],
      [0.027, 0.034, 0.041, 0.043, 0.041], [0.019, 0.0185, 0.016, 0.0135, 0.011], 14);
    gb.ellipsoid([0, -0.068, -0.006], [0.027, 0.014, 0.019], 12, 7);          // wrist
    gb.ellipsoid([0.033, -0.03, -0.011], [0.017, 0.027, 0.015], 12, 7);       // thenar eminence
    gb.ellipsoid([-0.024, -0.034, -0.012], [0.012, 0.025, 0.0125], 12, 7);    // hypothenar eminence
    return gb.build();
  })();
  const arms = {};
  [-1, 1].forEach((sd) => {
    const hand = new THREE.Mesh(handGeo, handMat); hand.matrixAutoUpdate = false; hand.frustumCulled = false; scene.add(hand);
    arms[sd] = { hand };
  });

  /* ---------- muscles ---------- */
  const NEUTRAL = col(0xB9A9A1);
  const TIER = [null, col(0xEFC04A), col(0xEE7B30), col(0xC8243B)];
  const M = {};        // key → { side → [objs] }
  const allObjs = [];

  function crSample(P, N) {
    const n = P.length, out = [];
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * (n - 1), j = Math.min(n - 2, Math.floor(x)), t = x - j;
      const p0 = P[Math.max(0, j - 1)], p1 = P[j], p2 = P[j + 1], p3 = P[Math.min(n - 1, j + 2)];
      const t2 = t * t, t3 = t2 * t, o = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        o[k] = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      }
      out.push(o);
    }
    return out;
  }

  /* Look of each muscle. F = fascicles across the width. tend = [end of the origin tendon ×2,
     start of the insertion tendon ×2], 0 to 1 along the fibre. inscr = tendinous intersections. */
  const FIB = {
    latU: { F: 34, tend: [0.03, 0.12, 0.86, 0.96] }, latM: { F: 34, tend: [0.05, 0.20, 0.86, 0.96] }, latL: { F: 34, tend: [0.02, 0.09, 0.86, 0.96] },
    erector: { F: 7, tend: [0.0, 0.16, 0.90, 1.0] }, rhomb: { F: 14, tend: [0.03, 0.12, 0.90, 0.98] },
    infra: { F: 14, tend: [0.02, 0.08, 0.72, 0.92] }, trapL: { F: 20, tend: [0.03, 0.10, 0.80, 0.95] },
    trapM: { F: 16, tend: [0.06, 0.22, 0.88, 0.97] }, trapU: { F: 14, tend: [0.02, 0.10, 0.88, 0.97] },
    pec: { F: 24, tend: [0.02, 0.08, 0.80, 0.94] }, abs: { F: 6, tend: [0.0, 0.05, 0.95, 1.0], inscr: 3 },
    rectFem: { F: 9, tend: [0.0, 0.07, 0.74, 0.86], shape: 2 }, vastLat: { F: 18, tend: [0.0, 0.05, 0.86, 0.97], shape: 2 },
    vastMed: { F: 11, tend: [0.0, 0.03, 0.9, 0.99], shape: 2 }, _quadTendon: { F: 6, tend: [0.0, 0.0, 0.0, 0.01], shape: 2 }, adductor: { F: 12, tend: [0.02, 0.1, 0.9, 0.99], shape: 2 },
    bicFem: { F: 10, tend: [0.0, 0.07, 0.76, 0.93], shape: 2 }, semiten: { F: 8, tend: [0.0, 0.06, 0.66, 0.84], shape: 2 }, semimem: { F: 8, tend: [0.0, 0.1, 0.84, 0.97], shape: 2 },
    hamstr: { F: 12, tend: [0.03, 0.1, 0.8, 0.95], shape: 2 }, gluteMax: { F: 22, tend: [0.02, 0.08, 0.86, 0.98], shape: 2 },
    gasMed: { F: 10, tend: [0.03, 0.1, 0.84, 0.99], shape: 2 }, gasLat: { F: 9, tend: [0.03, 0.1, 0.84, 0.99], shape: 2 }, _achilles: { F: 6, tend: [0, 0, 0, 0.01], shape: 2 },
    tibAnt: { F: 8, tend: [0.0, 0.05, 0.5, 0.68], shape: 2 }, extDig: { F: 6, tend: [0.0, 0.06, 0.55, 0.74], shape: 2 },
    gastroc: { F: 9, tend: [0.04, 0.12, 0.78, 0.95], shape: 2 }, soleus: { F: 8, tend: [0.03, 0.1, 0.7, 0.9], shape: 2 },
    teres: { F: 10, tend: [0.03, 0.12, 0.78, 0.93] }, deltP: { F: 30, tend: [0.03, 0.09, 0.84, 0.96] }, deltA: { F: 30, tend: [0.03, 0.09, 0.84, 0.96] }, deltM: { F: 30, tend: [0.03, 0.09, 0.84, 0.96] }, _scm: { F: 8, tend: [0.05, 0.2, 0.85, 0.97] },
    biceps: { F: 14, tend: [0.06, 0.20, 0.80, 0.93] }, triceps: { F: 16, tend: [0.04, 0.14, 0.70, 0.90] },
    brach: { F: 10, tend: [0.02, 0.08, 0.80, 0.94] }, brad: { F: 10, tend: [0.02, 0.08, 0.58, 0.80] }, forearm: { F: 12, tend: [0.02, 0.08, 0.55, 0.80] }
  };

  /* Fibre shading: grooves between fascicles, pearly tendons at the ends and a wet coat on top. */
  const FIB_DECL = [
    'uniform vec4 uTend; uniform float uBump; uniform float uInscr; uniform vec3 uTendCol; uniform float uShape;',
    'varying vec3 vFib;',
    'float fHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float fNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y); }'
  ].join('\n');
  const FIB_COLOR = [
    'float fa = vFib.x, fv = vFib.y, fz = vFib.z;',
    /* overlay muscles: discard outside a lens-shaped outline, so the edge is smooth whatever the triangles */
    'if (uShape > 0.5) { float hw = uShape > 1.5 ? 0.5 : 0.5 * pow(max(sin(3.14159265 * clamp(fv, 0.0, 1.0)), 0.0), 0.45);',
    '  if (fv < 0.0 || fv > 1.0 || abs(fz - 0.5) > hw) discard; fz = 0.5 + (fz - 0.5) * 0.5 / max(hw, 0.001); }',
    'float fWarp = fa + 0.55 * fNoise(vec2(fa * 0.5, fv * 1.6)) + 0.10 * fNoise(vec2(fa * 1.9, fv * 4.5));',
    'float fAA = 1.0 - smoothstep(0.16, 0.85, fwidth(fWarp));',
    'float fRidge = smoothstep(0.0, 0.42, abs(sin(3.14159265 * fWarp)));',
    'float fFine = fNoise(vec2(fWarp * 4.0, fv * 1.5));',
    'float fId = fHash(vec2(floor(fWarp), 7.0));',
    'float fH = mix(0.8, fRidge * (0.84 + 0.16 * fFine), fAA);',
    'float fJ = (fNoise(vec2(fa * 1.7, 3.1)) - 0.5) * 0.10 + (fNoise(vec2(fa * 6.0, 9.7)) - 0.5) * 0.035;',
    'float fBelly = smoothstep(uTend.x, uTend.y, fv + fJ) * (1.0 - smoothstep(uTend.z, uTend.w, fv + fJ));',
    'if (uInscr > 0.5) { float fb = abs(fract(fv * uInscr + 0.5) - 0.5); fBelly *= smoothstep(0.035, 0.10, fb + fJ * 0.4); }',
    'float fEdge = smoothstep(0.0, 0.07, min(fz, 1.0 - fz));',
    'vec3 fTendC = uTendCol * (0.90 + 0.10 * fNoise(vec2(fa * 5.0, fv * 30.0))) * mix(0.86, 1.0, fH);',
    'diffuseColor.rgb *= mix(0.60, 1.05, fH) * mix(0.90, 1.05, fNoise(vec2(fa * 0.35, fv * 2.2))) * mix(1.0, mix(0.90, 1.06, fId), fAA);',
    'diffuseColor.rgb = mix(fTendC, diffuseColor.rgb, fBelly);',
    'diffuseColor.rgb *= mix(0.68, 1.0, fEdge);'
  ].join('\n');
  const FIB_ROUGH = 'roughnessFactor = clamp(roughnessFactor - 0.14 * (1.0 - fBelly) + 0.18 * (1.0 - fH), 0.06, 1.0);';
  const FIB_NORMAL = [
    /* relief from an analytic derivative: the groove is a sine of fWarp, so thin fibres don't alias */
    '{ vec2 fD = 3.14159265 * sin(6.2831853 * fWarp) * vec2(dFdx(fWarp), dFdy(fWarp)) * uBump * (0.35 + 0.65 * fBelly) * (1.0 - smoothstep(0.10, 0.45, fwidth(fWarp)));',
    '  vec3 fSx = dFdx(-vViewPosition), fSy = dFdy(-vViewPosition);',
    '  vec3 fR1 = cross(fSy, normal), fR2 = cross(normal, fSx);',
    '  float fDet = dot(fSx, fR1) * (gl_FrontFacing ? 1.0 : -1.0);',
    '  normal = normalize(abs(fDet) * normal - sign(fDet) * (fD.x * fR1 + fD.y * fR2)); }'
  ].join('\n');
  function fibreShader(shader) {
    const u = this.userData.u;
    for (const k in u) shader.uniforms[k] = u[k];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute vec3 fib;\nvarying vec3 vFib;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFib = fib;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FIB_DECL + '\n#include <common>')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FIB_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FIB_ROUGH)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FIB_NORMAL);
  }
  const TENDON = col(0xF2ECDF);
  function muscleMat(cfg) {
    const m = new THREE.MeshPhysicalMaterial({
      color: NEUTRAL.clone(), roughness: 0.48, metalness: 0, side: THREE.DoubleSide,
      clearcoat: 0.3, clearcoatRoughness: 0.4
    });
    m.envMapIntensity = 0.5;
    m.userData.u = {
      uTend: { value: new THREE.Vector4(cfg.tend[0], cfg.tend[1], cfg.tend[2], cfg.tend[3]) },
      uBump: { value: 0.0011 }, uInscr: { value: cfg.inscr || 0 }, uTendCol: { value: TENDON }, uShape: { value: cfg.shape || 0 }
    };
    if (cfg.shape) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    m.extensions = { derivatives: true };
    m.onBeforeCompile = fibreShader;
    return m;
  }

  function register(keyName, sd, obj) {
    const cfg = FIB[keyName];
    obj.key = keyName; obj.side = sd; obj.mesh.userData.key = keyName; obj.mesh.frustumCulled = false;
    obj.mesh.material = muscleMat(cfg); obj.initFib(cfg.F);
    scene.add(obj.mesh); allObjs.push(obj);
    (M[keyName] = M[keyName] || {}); (M[keyName][sd] = M[keyName][sd] || []).push(obj);
  }

  /* Sheet: Kf fibres × N samples, resting on the torso.
     span = [t0, t1] when the sheet is part of a larger muscle (the lat regions). */
  function Sheet(Kf, N, build, span) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(Kf * N * 3), idx = [];
    for (let k = 0; k < Kf - 1; k++) for (let i = 0; i < N - 1; i++) {
      const a = k * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g); this.Kf = Kf; this.N = N; this.build = build; this.pos = pos; this.span = span || [0, 1];
    this.anchor = [0, 0, 0]; this.normal = [0, 0, 1];
  }
  Sheet.prototype.initFib = function (F) {
    const Kf = this.Kf, N = this.N, fb = new Float32Array(Kf * N * 3);
    for (let k = 0; k < Kf; k++) for (let i = 0; i < N; i++) {
      const o = (k * N + i) * 3, t = V.lerp(this.span[0], this.span[1], k / (Kf - 1));
      fb[o] = t * F; fb[o + 1] = i / (N - 1); fb[o + 2] = t;
    }
    this.mesh.geometry.setAttribute('fib', new THREE.BufferAttribute(fb, 3));
  };
  Sheet.prototype.update = function (c) {
    const r = this.build(c), Kf = this.Kf, N = this.N, pos = this.pos;
    const ak = (r.anchorK != null ? r.anchorK : 0.5), ai = Math.round((r.anchorV != null ? r.anchorV : 0.45) * (N - 1)), akk = Math.round(ak * (Kf - 1));
    for (let k = 0; k < Kf; k++) {
      const pts = crSample(r.fibres[k], N), kq = k / (Kf - 1);
      for (let i = 0; i < N; i++) {
        const l = r.push ? r.push(pts[i], i / (N - 1), kq) : K.pushOut(pts[i], r.off(i / (N - 1), kq));
        const w = K.toWorld(c.fr, l), o = (k * N + i) * 3;
        pos[o] = w[0]; pos[o + 1] = w[1]; pos[o + 2] = w[2];
        if (k === akk && i === ai) {
          this.anchor = w;
          const s = K.section(l[1]);
          this.normal = V.norm(K.dirWorld(c.fr, r.center ? V.sub(l, r.center) : [l[0], 0, l[2] - s.zc]));
        }
      }
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.boundingSphere = null;
  };

  /* Spindle: flattened tube along a curve, with its belly in the middle.
     Each ring repeats its first vertex so the fibres close without a seam. */
  function Spindle(N, Mr, build) {
    const g = new THREE.BufferGeometry(), C = Mr + 1;
    const pos = new Float32Array(N * C * 3), idx = [];
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < Mr; j++) {
      const a = i * C + j, b = a + 1, c = a + C, d = c + 1; idx.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g); this.N = N; this.Mr = Mr; this.build = build; this.pos = pos;
    this.anchor = [0, 0, 0]; this.normal = [0, 0, 1];
  }
  Spindle.prototype.initFib = function (F) {
    const N = this.N, C = this.Mr + 1, fb = new Float32Array(N * C * 3);
    for (let i = 0; i < N; i++) for (let j = 0; j < C; j++) {
      const o = (i * C + j) * 3; fb[o] = (j / this.Mr) * F; fb[o + 1] = i / (N - 1); fb[o + 2] = 0.5;
    }
    this.mesh.geometry.setAttribute('fib', new THREE.BufferAttribute(fb, 3));
  };
  Spindle.prototype.update = function (c) {
    const r = this.build(c), N = this.N, Mr = this.Mr, C = Mr + 1, pos = this.pos;
    const pts = crSample(r.ctrl, N); let nPrev = [0, 0, 1];
    for (let i = 0; i < N; i++) {
      const v = i / (N - 1), p = pts[i];
      const tan = V.norm(V.sub(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)]));
      const ref = V.lerp3(r.refA, r.refB, v);
      let n = V.sub(p, ref); n = V.sub(n, V.mul(tan, V.dot(n, tan)));
      n = V.len(n) < 1e-5 ? nPrev : V.norm(n); nPrev = n;
      const b = V.cross(tan, n), rw = r.rw(v), rt = r.rt(v);
      for (let j = 0; j < C; j++) {
        const a = 2 * Math.PI * j / Mr, cs = Math.cos(a) * rt, sn = Math.sin(a) * rw, o = (i * C + j) * 3;
        pos[o] = p[0] + n[0] * cs + b[0] * sn; pos[o + 1] = p[1] + n[1] * cs + b[1] * sn; pos[o + 2] = p[2] + n[2] * cs + b[2] * sn;
      }
      if (i === Math.round((r.anchorV != null ? r.anchorV : 0.5) * (N - 1))) { this.anchor = V.add(p, V.mul(n, rt)); this.normal = n; }
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.boundingSphere = null;
    const nr = g.attributes.normal.array;   // the seam shares one normal
    for (let i = 0; i < N; i++) {
      const a = i * C * 3, z = (i * C + Mr) * 3;
      for (let k = 0; k < 3; k++) { const m = nr[a + k] + nr[z + k]; nr[a + k] = nr[z + k] = m; }
      const l = Math.hypot(nr[a], nr[a + 1], nr[a + 2]) || 1;
      for (let k = 0; k < 3; k++) { nr[a + k] /= l; nr[z + k] /= l; }
    }
  };


  /* ---------- muscles drawn on the real skin (legs and buttocks) ----------
     A patch of the body mesh is copied, pushed out a few millimetres and moved with the same bone weights as the skin,
     so it fits the body in any pose. (across, along) place each vertex inside the muscle's outline. */
  const RG = bodyMesh.geometry, RP = RG.attributes.position.array, RN = RG.attributes.normal.array;
  const RSI = RG.attributes.skinIndex.array, RSW = RG.attributes.skinWeight.array, RIDX = unb64(AB.idxBody, Uint16Array), NBODY = AB.meta.counts.body;
  const ARMSEG = SEGS.map((n) => /^(arm|fore|hand|clav)/.test(n));
  /* Each muscle is a fine grid (across × along) laid over its outline. Every grid point is found on the rest-pose skin
     by casting a ray out from the bone (or backward, for the glute), and takes the skin's normal and bone weights
     at the hit, so the muscle is smooth however coarse the body mesh is. */
  function limbFrame(a, b, sd) {
    const s = sd > 0 ? 'L' : 'R', A = MJ[a + s], B = MJ[b + s], L = V.len(V.sub(B, A)), ax = V.norm(V.sub(B, A));
    /* angle around the bone: 0 = front, +90 = outer side, ±180 = back, −90 = inner side */
    const fwd = V.norm(V.sub([0, 0, 1], V.mul(ax, ax[2])));
    const lat0 = V.sub([sd, 0, 0], V.mul(ax, ax[0] * sd)), lat = V.norm(V.sub(lat0, V.mul(fwd, V.dot(lat0, fwd))));
    return { A, L, ax, fwd, lat };
  }
  /* rows [t, θmin, θmax]: t = 0 at the proximal joint, 1 at the distal one */
  function rowsAt(rows, al) {
    const t = rows[0][0] + (rows[rows.length - 1][0] - rows[0][0]) * al;
    let j = 0; while (j < rows.length - 2 && t > rows[j + 1][0]) j++;
    const r0 = rows[j], r1 = rows[j + 1], u = Math.max(0, Math.min(1, (t - r0[0]) / (r1[0] - r0[0]))), e = u * u * (3 - 2 * u);
    return [t, r0[1] + (r1[1] - r0[1]) * e, r0[2] + (r1[2] - r0[2]) * e];
  }
  const TRIS = []; for (let f = 0; f < RIDX.length; f += 3) TRIS.push(f);
  function rayHit(o, d, cand) {
    let best = null, bt = 1e9;
    for (let c = 0; c < cand.length; c++) {
      const f = cand[c], ia = RIDX[f] * 3, ib = RIDX[f + 1] * 3, ic = RIDX[f + 2] * 3;
      const e1x = RP[ib] - RP[ia], e1y = RP[ib + 1] - RP[ia + 1], e1z = RP[ib + 2] - RP[ia + 2];
      const e2x = RP[ic] - RP[ia], e2y = RP[ic + 1] - RP[ia + 1], e2z = RP[ic + 2] - RP[ia + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
      const inv = 1 / det, tx = o[0] - RP[ia], ty = o[1] - RP[ia + 1], tz = o[2] - RP[ia + 2];
      const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 1e-4 && t < bt) { bt = t; best = [f, 1 - u - v, u, v]; }
    }
    return best;
  }
  function Overlay(def, sd) {
    const NU = def.nu || 14, NV = def.nv || 36, n = (NU + 1) * (NV + 1);
    let ray, cand;
    if (def.glute) {
      /* back view: from the sacrum (medial, high) to the outer thigh (lateral, low) */
      const O = [0.015, 0.075], I = [0.19, -0.125], dd = V.norm([I[0] - O[0], I[1] - O[1], 0]), Lg = Math.hypot(I[0] - O[0], I[1] - O[1]), perp = [-dd[1], dd[0]];
      ray = (ac, al) => {
        const w = def.width(al), x = O[0] + dd[0] * al * Lg + perp[0] * (ac - 0.5) * w, y = O[1] + dd[1] * al * Lg + perp[1] * (ac - 0.5) * w;
        return [[x * sd, y, 0.02], [0, 0, -1]];
      };
      cand = TRIS.filter((f) => { const a = RIDX[f] * 3; return RP[a] * sd > -0.01 && RP[a + 2] < 0.03 && RP[a + 1] > -0.3 && RP[a + 1] < 0.22 && Math.abs(RP[a]) < 0.3; });
    } else {
      const F = limbFrame(def.a, def.b, sd);
      ray = (ac, al) => {
        const r = rowsAt(def.rows, al), th = (r[1] + (r[2] - r[1]) * ac) * Math.PI / 180;
        return [V.add(F.A, V.mul(F.ax, r[0] * F.L)), V.add(V.mul(F.fwd, Math.cos(th)), V.mul(F.lat, Math.sin(th)))];
      };
      const tA = def.rows[0][0] - 0.12, tB = def.rows[def.rows.length - 1][0] + 0.12;
      cand = TRIS.filter((f) => {
        let arm = 0; const vi = RIDX[f];
        for (let k = 0; k < 4; k++) if (ARMSEG[RSI[vi * 4 + k]]) arm += RSW[vi * 4 + k];
        if (arm > 0.2) return false;
        const p = [RP[vi * 3], RP[vi * 3 + 1], RP[vi * 3 + 2]], dp = V.sub(p, F.A), t = V.dot(dp, F.ax) / F.L;
        if (t < tA || t > tB || p[0] * sd < -0.01) return false;
        return V.len(V.sub(dp, V.mul(F.ax, t * F.L))) < 0.2;
      });
    }
    this.rest = new Float32Array(n * 3); this.si = new Uint16Array(n * 4); this.sw = new Float32Array(n * 4); this.ac = new Float32Array(n * 2);
    const ok = new Uint8Array(n), skinN = new Float32Array(n * 3), kpk = def.peak ? Math.log(0.5) / Math.log(def.peak) : 1;
    for (let jv = 0; jv <= NV; jv++) for (let iu = 0; iu <= NU; iu++) {
      const j = jv * (NU + 1) + iu, ac = iu / NU, al = jv / NV, r = ray(ac, al), h = rayHit(r[0], r[1], cand);
      this.ac[j * 2] = ac; this.ac[j * 2 + 1] = al;
      if (!h) continue;
      ok[j] = 1;
      const vs = [RIDX[h[0]], RIDX[h[0] + 1], RIDX[h[0] + 2]], b = [h[1], h[2], h[3]];
      const pos = [0, 0, 0], nr = [0, 0, 0], wm = {};
      for (let q = 0; q < 3; q++) {
        for (let k = 0; k < 3; k++) { pos[k] += b[q] * RP[vs[q] * 3 + k]; nr[k] += b[q] * RN[vs[q] * 3 + k]; }
        for (let k = 0; k < 4; k++) { const bi = RSI[vs[q] * 4 + k]; wm[bi] = (wm[bi] || 0) + b[q] * RSW[vs[q] * 4 + k]; }
      }
      const nn = V.norm(nr), top = Object.keys(wm).map((k) => [+k, wm[k]]).sort((x, y) => y[1] - x[1]).slice(0, 4), tw = top.reduce((a2, x) => a2 + x[1], 0) || 1;
      top.forEach((x, k) => { this.si[j * 4 + k] = x[0]; this.sw[j * 4 + k] = x[1] / tw; });
      /* thickness: full across the middle, thin at the edges; thickest at `peak` along the muscle; thin over the tendon */
      const lens = Math.pow(Math.max(0, 1 - Math.pow(2 * ac - 1, 2)), def.flat || 1);
      const bel = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(al, kpk))), 0.6);
      const tend = def.tendonThin ? Math.max(0.15, 1 - Math.max(0, al - def.tendonThin) / (1 - def.tendonThin)) : 1;
      const off = 0.0014 + def.thick * lens * bel * tend;
      for (let k = 0; k < 3; k++) { this.rest[j * 3 + k] = pos[k] + nn[k] * off; skinN[j * 3 + k] = nn[k]; }
    }
    const idx = [];
    for (let jv = 0; jv < NV; jv++) for (let iu = 0; iu < NU; iu++) {
      const a = jv * (NU + 1) + iu, b2 = a + 1, c = a + NU + 1, d = c + 1;
      if (ok[a] && ok[c] && ok[b2]) idx.push(a, c, b2);
      if (ok[b2] && ok[c] && ok[d]) idx.push(b2, c, d);
    }
    /* The grid is mirrored between sides, so on one of them the triangles face inward: turn them outward, like the skin. */
    let out = 0; const at = (arr, i) => [arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]];
    for (let f = 0; f < idx.length; f += 3) {
      const p = at(this.rest, idx[f]);
      out += V.dot(V.cross(V.sub(at(this.rest, idx[f + 1]), p), V.sub(at(this.rest, idx[f + 2]), p)), at(skinN, idx[f]));
    }
    if (out < 0) for (let f = 0; f < idx.length; f += 3) { const q = idx[f + 1]; idx[f + 1] = idx[f + 2]; idx[f + 2] = q; }
    this.anchorI = Math.round((def.anchorV || 0.5) * NV) * (NU + 1) + Math.round(NU / 2);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g); this.mesh.castShadow = false; this.mesh.userData.noCast = true;
    this.anchor = [0, 0, 0]; this.normal = [0, 0, 1]; this.n = n; this.def = def; this.ok = ok;
  }
  Overlay.prototype.initFib = function (F) {
    const fb = new Float32Array(this.n * 3);
    /* penn: fibres slant toward the tendon; bip: bipennate, fibres meet a central tendon in a V */
    const penn = this.def.penn || 0, bip = this.def.bip;
    for (let j = 0; j < this.n; j++) {
      const ac = this.ac[j * 2], al = this.ac[j * 2 + 1];
      fb[j * 3] = (bip ? Math.abs(ac - 0.5) * 2 : ac) * F + al * penn * F; fb[j * 3 + 1] = al; fb[j * 3 + 2] = ac;
    }
    this.mesh.geometry.setAttribute('fib', new THREE.BufferAttribute(fb, 3));
  };
  Overlay.prototype.update = function () {
    const R = this.rest, P = this.pos, SI2 = this.si, SW2 = this.sw;
    for (let j = 0; j < this.n; j++) {
      const x = R[j * 3], y = R[j * 3 + 1], z = R[j * 3 + 2]; let px = 0, py = 0, pz = 0;
      for (let k = 0; k < 4; k++) {
        const w = SW2[j * 4 + k]; if (!w) continue;
        const e = bones[SI2[j * 4 + k]].matrix.elements;
        px += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); py += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); pz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      P[j * 3] = px; P[j * 3 + 1] = py; P[j * 3 + 2] = pz;
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.boundingSphere = null;
    const a = this.anchorI, nr = g.attributes.normal.array;
    this.anchor = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]]; this.normal = [nr[a * 3], nr[a * 3 + 1], nr[a * 3 + 2]];
  };
  const LEG_MUSCLES = [
    /* Quadriceps. Rectus femoris: spindle down the front, bipennate, ends in the quadriceps tendon above the kneecap.
       Vastus lateralis: wide on the outer thigh, curving toward the kneecap. Vastus medialis: teardrop above the inner knee. */
    { key: 'rectFem', a: 'hip', b: 'knee', rows: [[0.05, -4, 4], [0.18, -15, 14], [0.42, -23, 21], [0.66, -19, 17], [0.8, -12, 11], [0.9, -8, 8]],
      thick: 0.013, peak: 0.42, bip: true, penn: 0.55, tendonThin: 0.78, flat: 0.7, nu: 12, nv: 40 },
    { key: 'vastLat', a: 'hip', b: 'knee', rows: [[0.12, 30, 88], [0.26, 20, 112], [0.5, 24, 116], [0.7, 20, 106], [0.84, 14, 78], [0.95, 10, 38]],
      thick: 0.016, peak: 0.5, penn: 0.5, flat: 0.55, anchorV: 0.45, nu: 18, nv: 40 },
    { key: 'vastMed', a: 'hip', b: 'knee', rows: [[0.46, -36, -25], [0.62, -60, -21], [0.78, -76, -14], [0.9, -66, -10], [0.98, -34, -9]],
      thick: 0.018, peak: 0.74, penn: -0.9, flat: 0.55, anchorV: 0.7, nu: 14, nv: 30 },
    { key: '_quadTendon', a: 'hip', b: 'knee', rows: [[0.88, -9, 9], [0.94, -12, 12], [1.02, -10, 10]], thick: 0.004, nu: 8, nv: 10 },
    { key: 'adductor', a: 'hip', b: 'knee', rows: [[0.02, -150, -96], [0.3, -142, -86], [0.45, -128, -86], [0.64, -112, -90]], thick: 0.008, peak: 0.35, penn: 0.3, flat: 0.6 },
    /* Hamstrings one by one (leg curl). Biceps femoris runs to the outer knee, the other two to the inner knee; the hollow behind the knee opens between them. */
    { key: 'bicFem', a: 'hip', b: 'knee', rows: [[0.24, 168, 190], [0.42, 138, 183], [0.65, 118, 177], [0.84, 109, 156], [1.0, 108, 126]],
      thick: 0.015, peak: 0.45, penn: 0.45, flat: 0.55, tendonThin: 0.8, nu: 14, nv: 40 },
    { key: 'semiten', a: 'hip', b: 'knee', rows: [[0.24, 190, 210], [0.42, 184, 220], [0.62, 180, 222], [0.8, 200, 224], [1.0, 226, 238]],
      thick: 0.014, peak: 0.36, penn: -0.3, flat: 0.55, tendonThin: 0.68, nu: 12, nv: 40 },
    { key: 'semimem', a: 'hip', b: 'knee', rows: [[0.4, 218, 228], [0.6, 220, 244], [0.8, 225, 252], [0.96, 239, 256]],
      thick: 0.012, peak: 0.6, penn: 0.35, flat: 0.55, nu: 12, nv: 30 },
    { key: 'hamstr', a: 'hip', b: 'knee', rows: [[0.3, 140, 222], [0.55, 128, 236], [0.8, 140, 224], [0.93, 150, 212]], thick: 0.01, peak: 0.45, flat: 0.6 },
    { key: 'gluteMax', glute: true, width: (al) => 0.2 * (0.7 + 0.3 * Math.sin(Math.PI * al)), thick: 0.012, peak: 0.4, flat: 0.5, penn: 0.15, nu: 18, nv: 30 },
    { key: 'gastroc', a: 'knee', b: 'ankle', rows: [[0.0, 130, 230], [0.2, 104, 256], [0.42, 118, 242], [0.58, 150, 210]], thick: 0.013, peak: 0.35, bip: true, penn: 0.4, flat: 0.6 },
    { key: 'soleus', a: 'knee', b: 'ankle', rows: [[0.36, 72, 108], [0.6, 66, 116], [0.84, 88, 112]], thick: 0.006, peak: 0.5, penn: 0.3 },
    { key: 'soleus', a: 'knee', b: 'ankle', rows: [[0.34, 254, 284], [0.6, 236, 290], [0.84, 246, 270]], thick: 0.007, peak: 0.5, penn: -0.3 },
    /* Calf raise: the two heads apart (the inner one is bigger and reaches lower), both running into the Achilles tendon. */
    { key: '_achilles', a: 'knee', b: 'ankle', rows: [[0.44, 160, 200], [0.58, 162, 198], [0.8, 170, 190], [0.98, 171, 189]], thick: 0.004, nu: 8, nv: 22 },
    { key: 'gasLat', a: 'knee', b: 'ankle', rows: [[0.0, 142, 172], [0.14, 112, 177], [0.3, 112, 178], [0.44, 136, 178], [0.53, 158, 179]],
      thick: 0.015, peak: 0.42, penn: 0.35, flat: 0.5, nu: 14, nv: 34 },
    { key: 'gasMed', a: 'knee', b: 'ankle', rows: [[0.0, 188, 220], [0.14, 183, 249], [0.32, 182, 251], [0.5, 181, 230], [0.58, 181, 204]],
      thick: 0.018, peak: 0.45, penn: -0.35, flat: 0.5, nu: 14, nv: 36 },
    /* Front of the shin: tibialis anterior beside the shinbone, its tendon crossing to the inner foot; toe extensors outside it. */
    { key: 'tibAnt', a: 'knee', b: 'ankle', rows: [[0.04, 14, 38], [0.18, 7, 44], [0.38, 5, 40], [0.58, 0, 22], [0.75, -8, 6], [0.96, -24, -11]],
      thick: 0.012, peak: 0.36, bip: true, penn: 0.5, flat: 0.5, tendonThin: 0.6, nu: 12, nv: 40 },
    { key: 'extDig', a: 'knee', b: 'ankle', rows: [[0.07, 44, 60], [0.28, 47, 72], [0.5, 42, 64], [0.7, 24, 40], [0.95, 2, 15]],
      thick: 0.008, peak: 0.42, penn: 0.35, flat: 0.55, tendonThin: 0.62, nu: 10, nv: 36 }
  ];

  const belly = (v, p) => 0.16 + 0.84 * Math.pow(Math.sin(Math.PI * v), p || 0.75);
  const edge = (kq) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, kq))), 0.5);
  const L3 = V.lerp3, lp = V.lerp;

  function latFibre(c, t) {
    const sd = c.side; let O;
    if (t <= 0.36) { const q = t / 0.36; O = K.backSurf(sd * 0.012, lp(0.345, 0.215, q), 0); }
    else if (t <= 0.70) { const q = (t - 0.36) / 0.34; O = K.backSurf(sd * lp(0.02, 0.08, q), lp(0.205, 0.115, q), 0); }
    else { const q = (t - 0.70) / 0.30; O = K.backSurf(sd * lp(0.09, 0.15, q), lp(0.112, 0.128, q), 0); }
    const yA = lp(0.405, 0.335, t) + 0.03 * c.up, sA = K.section(yA);
    const A = K.backSurf(sd * sA.a * lp(0.9, 0.99, t), yA, 0);
    const I = c.L(c.arm(lp(0.10, 0.065, t), 0.018, -0.012));
    return [O, L3(O, A, 0.35), L3(O, A, 0.7), A, I];
  }
  function latRegion(t0, t1, Kf) {
    return new Sheet(Kf, 30, (c) => {
      const fibres = [];
      for (let k = 0; k < Kf; k++) fibres.push(latFibre(c, lp(t0, t1, k / (Kf - 1))));
      return {
        fibres,
        off: (v, kq) => {
          const t = lp(t0, t1, kq), e = Math.min(1, t / 0.07, (1 - t) / 0.07);
          return 0.005 + (0.003 + 0.019 * V.smooth(v / 0.75) * (1 + 0.45 * c.s)) * (0.2 + 0.8 * e);
        },
        anchorV: 0.5, anchorK: t0 > 0.6 ? 0.15 : 0.5
      };
    }, [t0, t1]);
  }

  function polyAt(P, q) {
    const x = q * (P.length - 1), j = Math.min(P.length - 2, Math.floor(x));
    return L3(P[j], P[j + 1], x - j);
  }

  function buildMuscles(sd) {
    register('latU', sd, latRegion(0, 0.36, 13));
    register('latM', sd, latRegion(0.36, 0.70, 13));
    register('latL', sd, latRegion(0.70, 1, 13));

    register('erector', sd, new Sheet(4, 18, (c) => {
      const xs = [0.014, 0.03, 0.048, 0.064], ys = [0.0, 0.11, 0.22, 0.335];
      return { fibres: xs.map((x) => ys.map((y) => K.backSurf(sd * x, y, 0))), off: (v, kq) => 0.003 + 0.008 * edge(kq) * Math.pow(Math.sin(Math.PI * v), 0.3), anchorV: 0.25 };
    }));
    register('rhomb', sd, new Sheet(11, 18, (c) => {
      const f = [];
      for (let k = 0; k < 11; k++) { const q = k / 10, O = K.backSurf(sd * 0.01, lp(0.545, 0.41, q), 0), I = L3(c.sc.spineRoot, c.sc.infAngle, 0.05 + 0.75 * q); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.004 + 0.004 * Math.sin(Math.PI * v) * edge(kq) };
    }));
    register('infra', sd, new Sheet(11, 20, (c) => {
      const f = [];
      for (let k = 0; k < 11; k++) { const q = k / 10, O = L3(c.sc.spineRoot, c.sc.infAngle, 0.12 + 0.7 * q), I = V.add(c.G, [sd * 0.03, 0.012 - 0.012 * q, -0.036]); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.006 + 0.007 * Math.sin(Math.PI * v) * edge(kq) };
    }));
    register('trapL', sd, new Sheet(15, 26, (c) => {
      const f = [];
      for (let k = 0; k < 15; k++) { const q = k / 14, O = K.backSurf(sd * 0.01, lp(0.44, 0.225, q), 0), I = L3(c.sc.spineRoot, c.sc.spineLat, lp(0.5, 0.12, q)); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.011 + 0.007 * Math.pow(Math.sin(Math.PI * v), 0.7) * edge(kq), anchorK: 0.4 };
    }));
    register('trapM', sd, new Sheet(12, 22, (c) => {
      const f = [];
      for (let k = 0; k < 12; k++) { const q = k / 11, O = K.backSurf(sd * 0.01, lp(0.545, 0.45, q), 0), I = L3(c.sc.acromion, c.sc.spineRoot, lp(0.02, 0.5, q)); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.012 + 0.007 * Math.pow(Math.sin(Math.PI * v), 0.7) * edge(kq) };
    }));
    register('trapU', sd, new Sheet(11, 22, (c) => {
      const f = [], clav = V.add(c.sc.acromion, [-sd * 0.06, -0.01, 0.04]);
      for (let k = 0; k < 11; k++) { const q = k / 10, O = K.backSurf(sd * 0.012, lp(0.655, 0.555, q), 0), I = L3(clav, c.sc.acromion, q); f.push([O, V.add(L3(O, I, 0.5), [0, 0.012, -0.012]), I]); }
      return { fibres: f, off: (v, kq) => 0.008 + 0.006 * Math.sin(Math.PI * v) * edge(kq) };
    }));
    register('pec', sd, new Sheet(15, 26, (c) => {
      const OR = [[0.11, 0.498], [0.035, 0.494], [0.012, 0.44], [0.012, 0.37], [0.03, 0.315]].map((p) => K.frontSurf(sd * p[0], p[1], 0));
      const f = [];
      for (let k = 0; k < 15; k++) { const q = k / 14, O = polyAt(OR, q), I = c.L(c.arm(lp(0.085, 0.115, q), 0.03, 0)); f.push([O, L3(O, I, 0.55), I]); }
      return { fibres: f, off: (v, kq) => 0.005 + 0.013 * Math.pow(Math.sin(Math.PI * v), 0.8) * edge(kq), anchorV: 0.35 };
    }));
    register('abs', sd, new Sheet(4, 18, (c) => {
      const xs = [0.006, 0.028, 0.05, 0.072], ys = [0.02, 0.12, 0.22, 0.31];
      return { fibres: xs.map((x) => ys.map((y) => K.frontSurf(sd * x, y, 0))), off: (v, kq) => 0.003 + 0.006 * edge(kq) * Math.pow(Math.sin(Math.PI * v), 0.3) };
    }));

    register('teres', sd, new Spindle(10, 10, (c) => {
      const Ol = V.add(c.sc.infAngle, [sd * 0.012, 0.02, 0]), I = c.arm(0.085, 0.012, -0.012), Il = c.L(I);
      const mid = K.pushOut(L3(Ol, Il, 0.5), 0.024), ax = K.section(mid[1]);
      const ref = K.toWorld(c.fr, [0, mid[1], ax.zc]);
      return { ctrl: [K.toWorld(c.fr, K.pushOut(Ol, 0.014)), K.toWorld(c.fr, mid), I], rw: (v) => 0.024 * belly(v), rt: (v) => 0.015 * belly(v), refA: ref, refB: ref };
    }));

    /* Deltoid: a fan from the clavicle, acromion and scapular spine to the deltoid tuberosity.
       Each fibre rests on the humeral head (sphere) and the arm (cylinder), so it covers the joint. */
    const deltSheet = (t0, t1, Kf) => new Sheet(Kf, 20, (c) => {
      const ac = c.sc.acromion, ul = V.norm(V.sub(c.L(c.E), c.G));
      const OR = [V.add(ac, [-sd * 0.062, -0.012, 0.042]), V.add(ac, [-sd * 0.022, -0.004, 0.032]), V.add(ac, [sd * 0.006, 0.002, 0.004]), V.add(ac, [-sd * 0.014, -0.002, -0.024]), c.sc.spineLat];
      const fibres = [];
      for (let k = 0; k < Kf; k++) {
        const t = lp(t0, t1, k / (Kf - 1)), O = polyAt(OR, t), I = c.L(c.arm(0.155, (0.5 - t) * 0.026, 0.031));
        fibres.push([O, L3(O, I, 0.33), L3(O, I, 0.66), I]);
      }
      return {
        fibres, center: c.G, anchorV: 0.5,
        push: (p, v, kq) => {
          const t = lp(t0, t1, kq), e = Math.min(1, t / 0.1, (1 - t) / 0.1), bl = Math.pow(Math.sin(Math.PI * v), 0.6) * (0.3 + 0.7 * e);
          const R = 0.064 + 0.012 * bl;
          let d = V.sub(p, c.G); const dl = V.len(d);
          if (dl < R) d = V.mul(d, R / (dl || 1e-6));
          const along = V.dot(d, ul);
          if (along > 0) {
            const rad = V.sub(d, V.mul(ul, along)), rl = V.len(rad), Rh = 0.058 + 0.010 * bl;
            if (rl < Rh) d = V.add(V.mul(ul, along), V.mul(rad, Rh / (rl || 1e-6)));
          }
          return K.pushOut(V.add(c.G, d), 0.012);
        }
      };
    }, [t0, t1]);
    register('deltA', sd, deltSheet(0, 0.36, 9));
    register('deltM', sd, deltSheet(0.36, 0.62, 8));
    register('deltP', sd, deltSheet(0.62, 1, 9));
    register('biceps', sd, new Spindle(12, 12, (c) => ({
      ctrl: [c.arm(0.02, 0.026, 0), c.arm(0.10, 0.036, 0), c.arm(0.21, 0.038, 0), c.fa(0.055, 0, 0.004)],
      rw: (v) => 0.034 * AR * belly(v) * (1 + 0.2 * c.flex), rt: (v) => 0.017 * AR * belly(v) * (1 + 0.55 * c.flex), refA: c.S, refB: c.E
    })));
    register('triceps', sd, new Spindle(12, 12, (c) => ({
      ctrl: [c.arm(0.045, -0.026, -0.006), c.arm(0.13, -0.037, 0), c.arm(0.24, -0.034, 0), c.arm(0.318, -0.022, 0)],
      rw: (v) => 0.038 * AR * belly(v), rt: (v) => 0.018 * AR * belly(v), refA: c.S, refB: c.E
    })));
    register('brach', sd, new Spindle(10, 10, (c) => ({
      ctrl: [c.arm(0.16, 0.012, 0.03), c.arm(0.255, 0.022, 0.03), c.fa(0.045, 0, 0.008)],
      rw: (v) => 0.019 * AR * belly(v), rt: (v) => 0.017 * AR * belly(v) * (1 + 0.3 * c.flex), refA: c.S, refB: c.E
    })));
    register('brad', sd, new Spindle(10, 10, (c) => ({
      ctrl: [c.arm(0.225, 0.004, 0.032), c.fa(0.06, 0.012, 0.012, 0.03), c.fa(0.15, 0.026, 0.008), c.fa(0.235, 0.02, 0)],
      rw: (v) => 0.018 * belly(v), rt: (v) => 0.016 * belly(v), refA: c.E, refB: c.wrist
    })));
    register('forearm', sd, new Spindle(10, 10, (c) => ({
      ctrl: [c.arm(0.31, 0, -0.032), c.fa(0.07, -0.01, 0.022, -0.02), c.fa(0.15, -0.006, 0.022), c.fa(0.235, 0, 0.012)],
      rw: (v) => 0.022 * belly(v), rt: (v) => 0.018 * belly(v), refA: c.E, refB: c.wrist
    })));
  }
  buildMuscles(-1); buildMuscles(1);
  [-1, 1].forEach((sd) => LEG_MUSCLES.forEach((def) => register(def.key, sd, new Overlay(def, sd))));

  /* ---------- applying a pose ---------- */
  /* Arm muscle sizes were authored for a 32 cm arm with a 4.3 cm radius: they are scaled to the model. */
  const AL = BODY.upperArm / 0.32, AR = AB.meta.armR[0] / 0.043, FL = (BODY.forearm - 0.068) / 0.26;
  function sideCtx(p, sd) {
    const r = p.sides[sd], fr = p.fr;
    const u = V.norm(V.sub(r.E, r.S)), v = V.norm(V.sub(r.W, r.E));
    const f = V.norm(V.sub(v, V.mul(u, V.dot(v, u))));
    const lat = V.mul(V.cross(f, u), sd);
    const xin = r.hx || [-sd, 0, 0];   // which way the thumb points: inward on a bar, forward when the arms just hang
    const thumb = V.norm(V.sub(xin, V.mul(v, V.dot(xin, v))));
    const hy = V.norm(V.sub(v, V.mul(xin, V.dot(v, xin)))), hz = V.mul(V.cross(xin, hy), -sd);
    const palm = V.norm(V.sub(hz, V.mul(v, V.dot(hz, v))));   // where the palm faces, perpendicular to the forearm
    const wrist = V.add(r.W, V.add(V.mul(hy, -0.068), V.mul(hz, -0.006)));
    return {
      hx: xin, hy, hz,
      side: sd, fr, S: r.S, E: r.E, W: r.W, G: r.G, sc: r.sc, s: p.s, up: V.smooth((p.angles.shoulder - 58) / 82),   // 1 with the arm overhead
     
      flex: Math.min(1, p.angles.elbow / 140), u, v, f, lat, wrist,
      L: (w) => K.toLocal(fr, w),
      arm: (du, df, dl) => V.add(r.S, V.add(V.mul(u, du * AL), V.add(V.mul(f, df * AR), V.mul(lat, dl * AR)))),
      fa: (dv, dthumb, dpalm, dlat) => V.add(r.E, V.add(V.mul(v, dv * FL), V.add(V.mul(thumb, dthumb), V.add(V.mul(palm, dpalm), V.mul(lat, dlat || 0)))))
    };
  }

  const m4 = new THREE.Matrix4();
  function applyPose(p) {
    const fr = p.fr;
    m4.makeBasis(v3(fr.R), v3(fr.U), v3(fr.F)); m4.setPosition(fr.o[0], fr.o[1], fr.o[2]);
    machines[exKey].update(p, p.s * prep.travel);   // the stack rises as far as the bar travels
    const ctx = {};
    [-1, 1].forEach((sd) => {
      const c = ctx[sd] = sideCtx(p, sd), a = arms[sd];
      a.hand.matrix.makeBasis(v3(c.hx), v3(c.hy), v3(c.hz)); a.hand.matrix.setPosition(c.W[0], c.W[1], c.W[2]);
      a.hand.matrixWorldNeedsUpdate = true;
    });
    poseBody(ctx, m4);
    if (p.legs) poseLegsLive(p.legs, p.toesFlat);
    /* Only the muscles of this exercise are rebuilt; the rest are hidden. */
    for (let i = 0; i < allObjs.length; i++) { const o = allObjs[i]; if (inUse(o.key)) o.update(ctx[o.side]); }
    renderer.shadowMap.needsUpdate = true;
  }
  const TENDON_OF = { _quadTendon: 'rectFem', _achilles: 'gasMed' };   // tendons shown along with a muscle
  const inUse = (key) => !!EX.muscles[TENDON_OF[key] || key];

  /* ---------- colours ---------- */
  const tmpC = new THREE.Color();
  function paint() {
    for (let i = 0; i < allObjs.length; i++) {
      const o = allObjs[i], x = EX.muscles[o.key], mat = o.mesh.material;
      if (TENDON_OF[o.key]) { o.mesh.visible = inUse(o.key); mat.color.copy(TENDON); mat.emissive.setRGB(0, 0, 0); continue; }
      if (!x) { o.mesh.visible = false; continue; }
      const tc = TIER[x.tier];
      if (tc) mat.color.copy(NEUTRAL).lerp(tc, 0.3 + 0.7 * live[o.key]); else mat.color.copy(NEUTRAL);
      const sel = o.key === state.selected, hov = o.key === state.hover;
      tmpC.copy(tc || NEUTRAL).multiplyScalar(sel ? 0.34 : hov ? 0.18 : 0);
      mat.emissive.copy(tmpC);
      const deepM = D.muscles[o.key].deep;
      o.mesh.visible = !(state.deep && (o.key === 'trapL' || o.key === 'trapM' || o.key === 'trapU'));
      if (deepM) o.mesh.visible = true;
    }
  }

  /* ---------- camera ---------- */
  let W = 1, H = 1;
  function setCamera(yaw, pitch, aspect, zoom) {
    const th = Math.tan((camera.fov * Math.PI / 180) / 2);
    /* On portrait screens a long exercise (the row) is framed on the body, not the whole machine. */
    const vw = (aspect < 0.8 && VIEW.narrow) || VIEW;
    TARGET.set(vw.target[0], vw.target[1], vw.target[2]);
    const dist = Math.max(vw.fitH / th, vw.fitW / (th * aspect)) * zoom;
    camera.aspect = aspect; camera.updateProjectionMatrix();
    camera.position.set(TARGET.x + dist * Math.sin(yaw) * Math.cos(pitch), TARGET.y + dist * Math.sin(pitch), TARGET.z + dist * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(TARGET); camera.updateMatrixWorld(true);
    /* The machine column sits in front of the figure: it fades when viewed from the front. */
    const op = VIEW.noFade ? 1 : 1 - 0.9 * V.smooth((Math.cos(yaw) - 0.1) / 0.5);
    for (let i = 0; i < fadeMats.length; i++) { fadeMats[i].opacity = op; fadeMats[i].depthWrite = op > 0.6; }
    ghosts.forEach(([m, hide]) => { m.opacity = 1 - hide(yaw); m.depthWrite = m.opacity > 0.6; });
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(50, Math.round(r.width)); H = Math.max(50, Math.round(r.height));
    renderer.setSize(W, H, false);
    leaders.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  }

  /* ---------- labels ---------- */
  const labelLayer = $('#labels'), leaders = $('#leaders');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const labels = {};
  function buildLabels() {
    labelLayer.textContent = ''; leaders.textContent = '';
    Object.keys(labels).forEach((k) => { delete labels[k]; });
    Object.keys(EX.muscles).forEach(addLabel);
  }
  function addLabel(k) {
    if (EX.muscles[k].tier < 1) return;
    const b = el('button', 'lab t' + EX.muscles[k].tier, D.muscles[k].short); b.type = 'button';
    b.addEventListener('click', () => select(k));
    labelLayer.appendChild(b);
    const ln = document.createElementNS(SVGNS, 'line'); const dot = document.createElementNS(SVGNS, 'circle'); dot.setAttribute('r', '2.6');
    leaders.appendChild(ln); leaders.appendChild(dot);
    labels[k] = { b, ln, dot, w: 0 };
  }
  const pv = new THREE.Vector3();
  function facing(obj) {
    const a = obj.anchor, n = obj.normal;
    const vx = camera.position.x - a[0], vy = camera.position.y - a[1], vz = camera.position.z - a[2];
    return (n[0] * vx + n[1] * vy + n[2] * vz) / Math.sqrt(vx * vx + vy * vy + vz * vz);
  }
  function layoutLabels() {
    const narrow = W < 560, on = state.labels && !state.contact;
    const cols = { L: [], R: [] };
    Object.keys(labels).forEach((k) => {
      const lb = labels[k], x = EX.muscles[k], info = D.muscles[k];
      let show = on && (!narrow || x.tier >= 2 || k === state.selected);
      if (info.deep && !state.deep) show = false;
      if ((k === 'trapL' || k === 'trapM') && state.deep) show = false;
      if (show) {
        /* Label the side facing the camera; if both are visible, the preferred one. */
        const sd = x.labelSide || info.labelSide, pref = M[k][sd][0], other = M[k][-sd][0];
        const fp = facing(pref), fo = facing(other);
        const obj = (fp >= 0.3 || fp >= fo) ? pref : other, a = obj.anchor;
        if (Math.max(fp, fo) < 0.22) show = false;
        else {
          pv.set(a[0], a[1], a[2]).project(camera);
          lb.sx = (pv.x * 0.5 + 0.5) * W; lb.sy = (-pv.y * 0.5 + 0.5) * H;
          cols[lb.sx < W / 2 ? 'L' : 'R'].push(lb);
        }
      }
      lb.show = show;
      lb.b.hidden = !show; lb.ln.style.display = lb.dot.style.display = show ? '' : 'none';
      lb.b.classList.toggle('on', k === state.selected);
    });
    const gap = narrow ? 21 : 24, top = 64, pad = narrow ? 8 : 14;
    ['L', 'R'].forEach((side) => {
      const arr = cols[side].sort((a, b) => a.sy - b.sy);
      let y = top;
      const total = arr.length * gap, maxStart = Math.max(top, H - 56 - total);
      arr.forEach((lb, i) => {
        y = Math.max(y, Math.min(lb.sy - 10, maxStart + i * gap));
        lb.ly = y; y += gap;
        if (!lb.w) lb.w = lb.b.offsetWidth || 90;
        const lx = side === 'L' ? pad : W - pad - lb.w;
        const sig = side + Math.round(lx) + ',' + Math.round(lb.ly) + ',' + Math.round(lb.sx) + ',' + Math.round(lb.sy);
        if (sig === lb.sig) return;
        lb.sig = sig;
        lb.b.style.transform = 'translate(' + lx + 'px,' + lb.ly + 'px)';
        const ex = side === 'L' ? lx + lb.w + 3 : lx - 3;
        lb.ln.setAttribute('x1', ex); lb.ln.setAttribute('y1', lb.ly + 10);
        lb.ln.setAttribute('x2', lb.sx); lb.ln.setAttribute('y2', lb.sy);
        lb.dot.setAttribute('cx', lb.sx); lb.dot.setAttribute('cy', lb.sy);
      });
    });
  }

  /* ---------- interaction ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(allObjs.filter((o) => o.mesh.visible && EX.muscles[o.key]).map((o) => o.mesh), false);
    return hits.length ? hits[0].object.userData.key : null;
  }
  let drag = null, lastHover = 0; const pointers = new Map(); let pinch0 = 0, zoom0 = 1;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, yaw: state.yawTo, pitch: state.pitchTo, moved: false };
    else if (pointers.size === 2) { const p = [...pointers.values()]; pinch0 = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); zoom0 = state.zoom; drag = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2 && pinch0) {
      const p = [...pointers.values()], d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
      state.zoom = Math.max(0.3, Math.min(1.5, zoom0 * pinch0 / d)); return;
    }
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      if (drag.moved) {
        state.yawTo = state.yaw = drag.yaw - dx * 0.008;
        state.pitchTo = state.pitch = Math.max(-0.5, Math.min(1.1, drag.pitch + dy * 0.006));
        document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      }
    } else if (e.pointerType === 'mouse') {
      const now = performance.now();
      if (now - lastHover > 70) { lastHover = now; state.hover = pick(e); canvas.style.cursor = state.hover ? 'pointer' : 'grab'; }
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId); if (pointers.size < 2) pinch0 = 0;
    if (drag && !drag.moved && e.type === 'pointerup') { const k = pick(e); if (k) select(k); }
    drag = null;
  };
  canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => { state.hover = null; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); state.zoom = Math.max(0.3, Math.min(1.5, state.zoom * Math.exp(e.deltaY * 0.0012)));
  }, { passive: false });

  /* ---------- loop ---------- */
  const HUD_DEFAULT = [['Hombro', 'shoulder'], ['Codo', 'elbow'], ['Torso', 'lean']];
  const hudPhase = $('#hud-phase'), hudSub = $('#hud-sub'), hudSh = $('#hud-sh'), hudEl = $('#hud-el'), hudLean = $('#hud-lean');
  let lastPhase = '', lastT = performance.now(), lastDraw = 0, poseSig = '', viewSig = '', awake = false, onScreen = true, drawn = 0;
  const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  /* Drawing is the expensive part, so it happens only when the picture changes: at most 30 times a second while the
     exercise plays, up to 60 while the camera moves, and never while paused and still, scrolled away or in a hidden tab. */
  const PLAY_MS = 1000 / 30, CAM_MS = 1000 / 60;
  function kick() { if (!awake && onScreen) { awake = true; lastT = performance.now(); requestAnimationFrame(frameTick); } }
  function frameTick(now) {
    if (!onScreen) { awake = false; return; }
    const camMoving = !!drag || pinch0 > 0 || Math.abs(state.yawTo - state.yaw) > 0.001 || Math.abs(state.pitchTo - state.pitch) > 0.001;
    if (now - lastDraw < (camMoving ? CAM_MS : PLAY_MS) - 3) { requestAnimationFrame(frameTick); return; }
    lastDraw = now;
    const dt = Math.max(0, Math.min(0.1, (now - lastT) / 1000)); lastT = now;
    if (state.playing) { state.t = (state.t + dt * state.speed / T_TOTAL) % 1; scrub.value = Math.round(state.t * 1000); }
    if (W !== Math.round(stage.clientWidth) || H !== Math.round(stage.clientHeight)) resize();

    if (state.contact) { renderContact(); awake = false; return; }

    const tl = K.timeline(state.t, TEMPO), k = state.playing ? 1 - Math.exp(-dt / 0.12) : 1;
    let glow = '';
    Object.keys(EX.muscles).forEach((key) => {
      live[key] += (intensity(EX.muscles[key].profile, tl) - live[key]) * k;
      const f = live[key].toFixed(2); glow += f;
      if (rows[key] && rows[key].shown !== f) { rows[key].shown = f; rows[key].fill.style.transform = 'scaleX(' + f + ')'; }
    });
    if (tl.phase !== lastPhase) { lastPhase = tl.phase; hudPhase.textContent = EX.phases[tl.phase][0]; hudSub.textContent = EX.phases[tl.phase][1]; stage.dataset.phase = tl.phase; }

    const ease = Math.min(1, dt * 7);
    state.yaw += (state.yawTo - state.yaw) * ease; state.pitch += (state.pitchTo - state.pitch) * ease;
    if (Math.abs(state.yawTo - state.yaw) < 0.001) state.yaw = state.yawTo;
    if (Math.abs(state.pitchTo - state.pitch) < 0.001) state.pitch = state.pitchTo;

    const ps = exKey + tl.s.toFixed(4), vs = [glow, state.yaw, state.pitch, state.zoom, state.selected, state.hover, state.labels, state.deep, W, H].join();
    if (ps !== poseSig || vs !== viewSig) {
      if (ps !== poseSig) {
        const p = K.pose(tl.s, prep), hud = EX.hud || HUD_DEFAULT;
        applyPose(p);
        [hudSh, hudEl, hudLean].forEach((e, i) => setText(e, Math.round(p.angles[hud[i][1]]) + '°'));
      }
      poseSig = ps; viewSig = vs; drawn++;
      paint();
      renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
      setCamera(state.yaw, state.pitch, W / H, state.zoom);
      renderer.render(scene, camera);
      layoutLabels();
    } else if (!state.playing && !camMoving) { awake = false; return; }   // nothing left to draw: sleep until something happens
    requestAnimationFrame(frameTick);
  }

  /* Contact sheet (#contact): 4 moments × 2 views, to review the movement at a glance. */
  function renderContact() {
    const S = [0, 0.33, 0.66, 1], Y = EX.view.contact || [Math.PI, Math.PI / 2];
    renderer.setScissorTest(true); layoutLabels();
    const cw = W / 4, ch = H / 2;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const tl = { phase: 'con', u: S[c], s: S[c] };
      Object.keys(live).forEach((key) => { live[key] = EX.muscles[key] ? intensity(EX.muscles[key].profile, tl) : 0; });
      applyPose(K.pose(S[c], prep)); paint();
      renderer.setViewport(c * cw, (1 - r) * ch, cw, ch); renderer.setScissor(c * cw, (1 - r) * ch, cw, ch);
      setCamera(Y[r], 0.06, cw / ch, 1);
      renderer.render(scene, camera);
    }
  }

  /* The face receives no shadows: with overhead light the nose and brows smudge it. */
  scene.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noCast; o.receiveShadow = !o.userData.noSelfShadow; } });
  floor.castShadow = false;
  allObjs.forEach((o) => { o.mesh.castShadow = false; });   // they hug the body, which already casts the shadow

  stageExercise = function () {
    Object.keys(machines).forEach((k) => { machines[k].group.visible = k === exKey; });
    if (EX.kin.legs) poseLegs(EX.kin.legs);
    applyView(EX.view); buildLabels(); lastPhase = ''; poseSig = ''; scrub.value = Math.round(state.t * 1000);
    const hud = EX.hud || HUD_DEFAULT; ['#hud-l1', '#hud-l2', '#hud-l3'].forEach((q, i) => { $(q).textContent = hud[i][0]; });
    if (EX.view.yaw != null) { state.yaw = state.yawTo = EX.view.yaw; state.pitch = state.pitchTo = EX.view.pitch || 0.12; }
    canvas.setAttribute('aria-label', EX.aria);
  };
  stageExercise();
  window.addEventListener('hashchange', () => {
    const h = location.hash.slice(1), k = h.replace(/^contact-?/, '');
    state.contact = /^contact/.test(h);
    if (D.exercises[k]) setExercise(k);
  });
  resize();
  ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'click', 'input', 'keydown'].forEach((ev) => document.addEventListener(ev, kick, { passive: true }));
  ['hashchange', 'resize', 'focus'].forEach((ev) => window.addEventListener(ev, kick));
  document.addEventListener('visibilitychange', kick);
  canvas.addEventListener('pointerleave', kick);
  if (window.IntersectionObserver) new IntersectionObserver((en) => { onScreen = en[en.length - 1].isIntersecting; kick(); }).observe(stage);
  if (window.ResizeObserver) new ResizeObserver(kick).observe(stage);
  kick();
  window.__atlas = { state, K, select, setExercise, kick, drawn: () => drawn, objs: allObjs, bench: (n) => {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { applyPose(K.pose(i / n, prep)); paint(); renderer.render(scene, camera); layoutLabels(); }
    return (performance.now() - t0) / n;
  } };
})();
