/* Atlas Muscular — 3D rendering, muscles and side panel.

   Order of this file: panel → controls → scene, lights, materials → body → machines (BUILD) → hands → muscles (shader, shapes, leg
   muscles, recipes) → poses → colours → camera → labels → interaction → loop → window.ATLAS. engine.js holds the generic machinery,
   hands.js the grips, figure.js the look of the skin, ui.js the rest of the interface (index, chart, tabs, phone layout, keyboard)
   through window.ATLAS_UI (see CONTROLS).

   How a frame is made
   - Everything on stage is a function of s (0..1, see K.pose and K.timeline). For the exercise on stage, a "rig" (rigOf) keeps
     POSES + 1 solved samples of s: matrices of the figure's bones and the machine's moving parts, vertices of every muscle, label
     anchors and HUD angles. applyPose(s) blends the two nearest samples; for muscles the GPU does it (uMix). Samples are solved when
     first needed (solvePose) and the rest in spare time, so nothing stalls and there is no loading step.
   - So poses, muscle shapes and machine update() must depend on s only. Motion that does not (breathing, a nod) goes through
     ATLAS.breath, applied in the shaders of skin, eyes, hands and muscles alike (engine.js, LIVE_GLSL).
   - All muscles of an exercise are one mesh, drawn after the skin so that their borders can fade into it. What each looks like is LOOK[key],
     written by paint() and by activation.js (length, bulge, moving bands, focus), and sent to the shader as uMus: 5 vec4 per muscle, see MUSCLE_VERT.
   - Machines are written in BUILD as many plain meshes and fused by engine.js; see the note there before adding parts.
   - Machines, leg muscles and rigs are made the first time an exercise is shown. */
(function () {
  'use strict';
  const K = window.KIN, D = window.ATLAS_DATA, V = K.v, BODY = K.BODY, E = window.ATLAS_ENGINE;
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  /* Modules loaded after this file add behaviour through window.ATLAS.on(event, fn):
       stage(EX)          an exercise was put on stage (also called at once on registration)
       frame(dt, tl)      every tick of the loop (up to 60 a second), before deciding whether to draw
       pose(p, ctx)       after the body, machine and muscles took pose p (see K.pose); costs a fresh K.pose per picture, so only use it if needed
       select(key, fromPanel)   the user, or a change of exercise, picked a muscle; key = null when a tap hit none
       paint(live)        after the muscle colours were set, before they reach the shader: may change ATLAS.look[key]
       draw(tl)           after the picture was rendered and the labels placed
       sig()              returns a string or number; when it changes, the picture is drawn again (at most 30 times a second) */
  const HOOKS = { stage: [], frame: [], pose: [], paint: [], draw: [], sig: [], select: [] };
  const run = (name, a, b) => { const h = HOOKS[name]; for (let i = 0; i < h.length; i++) h[i](a, b); };

  /* Active exercise. Everything that depends on it is recomputed in loadExercise. */
  let exKey, EX, prep, TEMPO, T_TOTAL, effort;
  function loadExercise(key) {
    exKey = key; EX = D.exercises[key]; prep = K.prepare(EX.kin); TEMPO = EX.tempo; effort = window.EFFORT.model(EX, prep);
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

  /* People who ask for less motion get a still picture, part-way through the effort, and the play button. */
  const CALM = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const startT = () => (CALM ? 0.7 * TEMPO.con / T_TOTAL : 0);
  if (CALM) state.playing = false;

  /* ---------- effort within the rep: an estimate from the forces on each joint, not EMG. See effort.js ---------- */
  const drive = (tl) => window.EFFORT.drive(effort, tl);                             // the whole rep, 0..1
  const intensity = (profile, tl) => window.EFFORT.intensity(effort, profile, tl);   // one muscle (EX.muscles[key].profile), 0..1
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

  /* Cues that belong to one moment of the repetition. Matched by how the text starts, so a cue that is rewritten simply loses its mark.
     The names are those of the loop (K.timeline): in a squat 'con' is the way down. 'pre' = before starting,
     'all' = the whole repetition. */
  const CUE_PHASE = {
    'jalon-abierto': { 'Empieza bajando': 'con', 'Lleva los codos': 'con', 'Barra a la parte': 'hold', 'Sube frenando': 'ecc' },
    'remo-abierto': { 'Empieza juntando': 'con', 'Lleva los codos': 'con', 'Barra a la parte': 'hold', 'Vuelve frenando': 'ecc' },
    'sentadilla-hack': { 'Espalda y cadera': 'all', 'Baja frenando': 'con', 'Rodillas en la misma': 'all', 'Empuja con todo': 'ecc' },
    'sentadilla-hack-profunda': { 'Baja hasta donde': 'con', 'Talones siempre': 'all', 'Frena abajo': 'hold', 'Usa menos peso': 'pre' },
    'extension-rodilla': { 'Alinea la rodilla': 'pre', 'Reclina el respaldo': 'pre', 'Estira hasta casi': 'con', 'Baja frenando': 'ecc' },
    'curl-femoral-sentado': { 'Alinea la rodilla': 'pre', 'Empieza con las piernas': 'stretch', 'Lleva los talones': 'con', 'Vuelve frenando': 'ecc' },
    'peso-muerto-rumano': { 'Lleva la cadera': 'con', 'Barra pegada': 'all', 'Rodillas algo': 'all' },
    'elevacion-talones': { 'Baja el talón': 'stretch', 'Rodillas estiradas': 'all', 'Sube todo': 'con', 'Baja frenando': 'ecc' },
    'elevacion-puntas': { 'Cuanto más lejos': 'pre', 'Sube las puntas': 'con', 'No dobles': 'all', 'Baja frenando': 'ecc' },
    'hip-thrust': { 'Apoya el borde': 'pre', 'Sube empujando': 'con', 'Barbilla recogida': 'all', 'Baja frenando': 'ecc' },
    'triceps-polea': { 'Codos junto': 'all', 'Estira hasta casi': 'con', 'Sube frenando': 'ecc', 'Inclina un poco': 'pre' },
    'triceps-sobre-cabeza': { 'De espaldas': 'pre', 'Brazos al lado': 'all', 'Estira los codos': 'con', 'Vuelve frenando': 'ecc' }
  };
  const PHASES = ['con', 'hold', 'ecc', 'stretch'];
  function cuePhase(c) {
    if (c && c.phase) return c.phase;
    const table = CUE_PHASE[exKey] || {}, text = typeof c === 'string' ? c : c.text || '', hit = Object.keys(table).find((start) => text.startsWith(start));
    return hit ? table[hit] : '';
  }
  /* A text from the data in any of the shapes it may come in: 'text', ['title', 'text'] or { title, text, src }. */
  function entry(tag, cls, x) {
    const li = el(tag, cls), parts = typeof x === 'string' ? [x] : Array.isArray(x) ? x : Object.keys(x).filter((k) => typeof x[k] === 'string' && k !== 'phase').map((k) => x[k]);
    if (parts.length > 1) li.appendChild(el('strong', null, parts[0]));
    parts.slice(parts.length > 1 ? 1 : 0).forEach((t) => li.appendChild(el('span', null, t)));
    if (x && x.src) li.appendChild(srcLinks([].concat(x.src)));
    return li;
  }

  function renderPanel() {
    $('#muscle-list').after($('#detail'));   // out of the list before it is emptied
    ['#ex-actions', '#muscle-list', '#cues', '#errors', '#feel', '#findings', '#sources'].forEach((q) => { $(q).textContent = ''; });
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
      const head = el('h2', 'tier-head t' + tier);
      head.appendChild(el('span', 'tier-name', D.tiers[tier].label));
      if (D.tiers[tier].hint) head.appendChild(el('span', 'tier-hint', D.tiers[tier].hint));
      list.appendChild(head);
      keys.forEach((k) => {
        const m = D.muscles[k];
        const b = el('button', 'mrow t' + tier); b.type = 'button'; b.dataset.key = k; b.id = 'row-' + k; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'detail');
        const txt = el('span', 'mtxt');
        txt.appendChild(el('span', 'mname', m.name));
        txt.appendChild(el('span', 'mlatin', m.latin));
        b.appendChild(txt);
        const bar = el('span', 'mbar'); const fill = el('span', 'mfill t' + tier); bar.appendChild(fill); if (tier) b.appendChild(bar);
        b.addEventListener('click', () => select(k, true));
        list.appendChild(b);
        rows[k] = { btn: b, fill };
      });
    });

    const cues = $('#cues'), when = { con: EX.segs[0], hold: EX.segs[1], ecc: EX.segs[2], stretch: EX.segs[3], pre: 'Antes', all: 'Siempre', '': '' };
    EX.cues.forEach((c) => {
      const li = entry('li', 'cue', c), ph = cuePhase(c); li.dataset.phase = ph;
      li.prepend(el('span', 'when', when[ph])); cues.appendChild(li);
    });
    [['#errors', EX.errors, 'li'], ['#feel', EX.feel, 'p']].forEach(([q, x, tag]) => {
      const box = $(q), list2 = x == null ? [] : Array.isArray(x) ? x : [x];
      list2.forEach((t) => box.appendChild(entry(tag, null, t))); box.parentNode.hidden = !list2.length;
    });

    const fx = $('#findings');
    EX.findings.forEach((f) => {
      const c = el('details', 'finding'), h = el('summary');
      h.appendChild(el('span', 'ftitle', f.title));
      h.appendChild(el('span', 'level ' + f.level, D.levels[f.level]));
      c.appendChild(h);
      const body = el('div', 'fbody'); body.appendChild(el('p', null, f.body)); body.appendChild(srcLinks(f.src));
      c.appendChild(body);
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
    $('#src-count').textContent = sl.children.length;

    const f1 = (x) => x.toFixed(1).replace('.', ','), tw = EX.tempoWords;
    $('#tempo-note').textContent = 'Ritmo de la animación: ' + f1(TEMPO.con) + ' s de ' + tw[0] + ', ' + f1(TEMPO.hold) + ' s de ' + tw[1] + ', ' + f1(TEMPO.ecc) + ' s de ' + tw[2] + '.';
  }

  const tell = (name, detail) => document.dispatchEvent(new CustomEvent('atlas:' + name, { detail }));
  /* fromPanel: true when chosen in the list, which must not scroll by itself; 'chart' when chosen in the chart. */
  function select(key, fromPanel) {
    state.selected = key;
    const m = D.muscles[key], x = EX.muscles[key], d = $('#detail');
    Object.keys(rows).forEach((k) => { rows[k].btn.classList.toggle('on', k === key); rows[k].btn.setAttribute('aria-expanded', k === key ? 'true' : 'false'); });
    if (rows[key]) {   // the details open under the row, which stays under the finger although the previous ones close above it
      const b = rows[key].btn, y = b.getBoundingClientRect().top; b.after(d);
      if (fromPanel === true) { const p = $('#panel'), dy = b.getBoundingClientRect().top - y; if (p.scrollHeight > p.clientHeight + 4) p.scrollTop += dy; else if (dy) window.scrollBy(0, dy); }
    }
    d.className = 'detail t' + x.tier;
    $('#d-origin').textContent = m.origin;
    $('#d-insertion').textContent = m.insertion;
    $('#d-does').textContent = x.does;
    const note = $('#d-note'); note.textContent = x.note || ''; note.hidden = !x.note;
    const ds = $('#d-src'); ds.textContent = '';
    if (x.src && x.src.length) { const l = srcLinks(x.src); while (l.firstChild) ds.appendChild(l.firstChild); }
    ds.hidden = !(x.src && x.src.length);
    const cap = $('#caption'); cap.className = 'caption t' + x.tier; $('#cap-name').textContent = m.name; $('#cap-tier').textContent = D.tiers[x.tier].label; $('#cap-does').textContent = x.does;
    if (m.deep && !state.deep) setDeep(true);
    else if (state.deep && /^trap[LMU]$/.test(key)) setDeep(false);   // the deep layer hides the trapezius
    tell('select', { key, from: fromPanel === true ? 'list' : fromPanel || 'figure' });
    run('select', key, fromPanel);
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
    select(EX.muscles[state.selected] && EX.muscles[state.selected].tier > 1 ? state.selected : EX.defaultMuscle, true);
    const layered = Object.keys(EX.muscles).some((k) => D.muscles[k].deep); $('#btn-deep').hidden = !layered; if (!layered) setDeep(false);
    state.t = startT();
    tell('exercise', { key });
  }
  function setExercise(key, fromUrl) {
    if (!D.exercises[key] || key === exKey) return;
    showExercise(key);
    if (stageExercise) stageExercise();
    if (fromUrl) return;
    try { if (location.hash.slice(1).replace(/^contact-?/, '') !== key) location.hash = (state.contact ? 'contact-' : '') + key; } catch (err) { /* no access to the URL */ }
  }
  showExercise(exKey);
  window.addEventListener('hashchange', () => { const k = location.hash.slice(1).replace(/^contact-?/, ''); if (!k || D.exercises[k]) setExercise(k || D.defaultExercise, true); });

  /* ======================= CONTROLS ======================= */
  const scrub = $('#scrub'), playBtn = $('#btn-play');
  function setPlaying(p) {
    state.playing = p;
    playBtn.setAttribute('aria-label', p ? 'Pausar' : 'Reproducir');
    playBtn.classList.toggle('paused', !p);
    tell('playing', { playing: p });
  }
  setPlaying(state.playing);
  playBtn.addEventListener('click', () => setPlaying(!state.playing));
  const seekTo = (t) => { setPlaying(false); state.t = Math.max(0, Math.min(0.9999, t)); scrub.shown = scrub.value = Math.round(state.t * 1000); };
  scrub.addEventListener('input', () => seekTo(scrub.value / 1000));
  document.querySelectorAll('[data-speed]').forEach((b) => b.addEventListener('click', () => {
    state.speed = parseFloat(b.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  }));
  const VIEWS = { back: [Math.PI, 0.1], q: null, side: [Math.PI / 2, 0.06], front: [0, 0.08] };   // q: the view the exercise is best seen from
  const viewButtons = [...document.querySelectorAll('[data-view]')];
  const markView = (name) => viewButtons.forEach((x) => x.setAttribute('aria-pressed', x.dataset.view === name ? 'true' : 'false'));
  const turnTo = (yaw, pitch) => { const d = yaw - state.yaw; state.yawTo = state.yaw + Math.atan2(Math.sin(d), Math.cos(d)); state.pitchTo = pitch; };
  function setView(name) {
    const v = VIEWS[name] || [EX.view.yaw != null ? EX.view.yaw : Math.PI - 0.5, EX.view.pitch || 0.12];
    turnTo(v[0], v[1]); markView(name);
  }
  viewButtons.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('#btn-labels').addEventListener('click', (e) => {
    state.labels = !state.labels; e.currentTarget.setAttribute('aria-pressed', state.labels ? 'true' : 'false');
  });
  $('#btn-deep').addEventListener('click', () => setDeep(!state.deep));

  /* What atlas/ui.js (index of exercises, chart, keyboard, phone layout) needs. It exists even without 3D. Events on document:
     atlas:exercise {key}, atlas:select {key, from: 'list' | 'chart' | 'figure'}, atlas:playing {playing}. */
  const UI = window.ATLAS_UI = {
    D, K, state, el, $, CALM, PHASES, select, setExercise, setPlaying, seekTo, setView,
    get EX() { return EX; }, get key() { return exKey; }, get tempo() { return TEMPO; }, get period() { return T_TOTAL; },
    /* The model's effort (0..1) of a muscle at moment t (0..1) of the loop. Must make the same call as frameTick. */
    effortAt: (key, t) => intensity(EX.muscles[key].profile, K.timeline(t, TEMPO))
  };

  /* ======================= 3D ======================= */
  const stage = $('#stage'), canvas = $('#gl');
  if (!window.THREE || !E) { stage.classList.add('nogl'); return; }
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
  /* Three lights, as in a portrait: a broad key from the camera's left, the room's own light as the fill, and a rim from behind on the
     right. Key and rim move with the camera, so that the relief reads from any side. */
  scene.add(new THREE.HemisphereLight(0xf6f9ff, 0x8c837b, 0.13));
  const key = new THREE.DirectionalLight(0xfffaf3, 0.60); key.position.set(-2.6, 1.7, 0.35); camera.add(key);
  /* Fixed overhead light, like a gym's: this is the one that casts shadows. */
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;   // redrawn only when the pose changes
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const sun = new THREE.DirectionalLight(0xfff5e8, 0.60); sun.position.set(-0.9, 5.0, 0.7);
  sun.target.position.set(0, 0.8, 0.25); scene.add(sun); scene.add(sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  (function (sc) { sc.left = -1.5; sc.right = 1.5; sc.top = 1.7; sc.bottom = -1.7; sc.near = 0.5; sc.far = 9; })(sun.shadow.camera);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  scene.add(key.target); key.target.position.copy(TARGET);
  const rim = new THREE.DirectionalLight(0xe4edf8, 0.85); rim.position.set(3.4, 1.5, -5.4); camera.add(rim);
  scene.add(rim.target); rim.target.position.copy(TARGET);

  /* Studio environment, for reflections and as the fill light: a dim room with a large soft box overhead, a tall strip on each side and a
     broad one behind. The dark gaps between them are what makes chrome look like chrome. */
  function buildEnvironment() {
    const es = new THREE.Scene(), sg = new THREE.SphereGeometry(12, 32, 24);
    const P = sg.attributes.position, cl = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const t = P.getY(i) / 12, up = Math.max(0, t), dn = Math.min(1, Math.max(0, -t * 2.2)), k = 0.40 + 0.34 * up;
      cl[i * 3] = k * (1 - dn) + 0.30 * dn; cl[i * 3 + 1] = k * 1.02 * (1 - dn) + 0.295 * dn; cl[i * 3 + 2] = k * 1.06 * (1 - dn) + 0.285 * dn;
    }
    sg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const panel = (w, h, x, y, z, k, warm) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k * (1 + 0.04 * warm), k, k * (1 - 0.06 * warm)), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 1, 0); es.add(m);
    };
    panel(7, 5, 0, 9.5, 1, 4.2, 1); panel(2.2, 7, -8.5, 3.6, 3.5, 5.0, 1); panel(1.6, 7, 8.8, 3.4, 1.5, 4.2, -1); panel(5, 2.6, 3.5, 5, -8.5, 4.2, -1); panel(2, 5, -5.5, 3.4, -7.4, 3.4, 0);
    try { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.02).texture; pm.dispose(); } catch (err) { /* no environment: the direct lights remain */ }
  }
  buildEnvironment();

  const col = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

  /* Skin: matte, with a warm rim on silhouettes that mimics light passing through skin. */
  function skinShader(shader) {
    shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>',
      'float skRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.6);\ngl_FragColor.rgb += vec3(0.36, 0.17, 0.11) * skRim * 0.3;\n#include <tonemapping_fragment>');
  }
  /* The figure (skin, eyes, hands, muscles) shares these: the trunk's frame and the live motion on top of the baked pose. */
  const LIVE = { uBreath: { value: new THREE.Vector4(0, 0, 0, 0) }, uTorso: { value: new THREE.Matrix4() }, uTorsoInv: { value: new THREE.Matrix4() } };
  const shellMat = new THREE.MeshStandardMaterial({ color: col(0xCEC4BA), roughness: 0.6, metalness: 0, envMapIntensity: 0.34 });
  shellMat.onBeforeCompile = skinShader;
  const GYM = window.ATLAS_GYM(THREE, K);   // finishes and parts of the machines, floor
  const ghosts = [], fadeMats = [];         // see-through machine materials, see setCamera

  let PARENT = scene;   // where the pieces made by ball and loft are attached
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

  /* ---------- body: skinned human mesh (derived from MakeHuman, CC0) ---------- */
  const AB = window.ATLAS_BODY, MJ = AB.meta.joints, SEGS = AB.meta.segs.concat(['toeL', 'toeR', 'gripL', 'gripR']), SI = {};   // the toes get their own bones, so they can stay flat while the heel lifts; the grips carry the hands
  SEGS.forEach((n, i) => { SI[n] = i; });
  const unb64 = (str, T) => { const bin = atob(str), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new T(u8.buffer); };
  const bones = SEGS.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; });   // what is on screen
  const JM = SEGS.map(() => new THREE.Matrix4());   // the pose being solved, which may not be the one on screen
  function eyeShader(shader) {
    E.live(shader, LIVE, E.TRUNK_OF_SKIN);
    shader.uniforms.uEye = { value: new THREE.Vector3(MJ.eyeL[0], MJ.eyeL[1], MJ.eyeL[2]) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'varying vec3 vHp;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHp = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', 'uniform vec3 uEye; varying vec3 vHp;\n#include <common>')
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        'vec3 ed = normalize(vec3(abs(vHp.x) - uEye.x, vHp.y - uEye.y, vHp.z - uEye.z));',
        'float eIris = smoothstep(0.80, 0.84, ed.z), ePup = smoothstep(0.968, 0.980, ed.z);',
        'diffuseColor.rgb = mix(vec3(0.74, 0.70, 0.66), mix(vec3(0.035, 0.022, 0.014), vec3(0.19, 0.105, 0.05), smoothstep(0.83, 0.93, ed.z)), eIris);',
        'diffuseColor.rgb *= 1.0 - 0.6 * smoothstep(0.02, 0.42, ed.y);',   // the upper lid's shade
        'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008), ePup);'
      ].join('\n'));
  }
  let figure;
  const bodyMesh = (function buildBody() {
    const g = new THREE.BufferGeometry();
    const si8 = unb64(AB.skinIndex, Uint8Array), sw8 = unb64(AB.skinWeight, Uint8Array);
    let si = new Uint16Array(si8.length), sw = new Float32Array(sw8.length);
    for (let i = 0; i < si8.length; i++) { si[i] = si8[i]; sw[i] = sw8[i] / 255; }
    let P0 = unb64(AB.pos, Float32Array);
    for (let i = 0; i < AB.meta.counts.body; i++) {
      const share = V.smooth((P0[i * 3 + 2] - BODY.ballZ + 0.014) / 0.028); if (!share) continue;
      for (let k = 0; k < 4; k++) {
        const foot = si[i * 4 + k] === SI.footL ? 'L' : si[i * 4 + k] === SI.footR ? 'R' : '', w = sw[i * 4 + k]; if (!foot || !w) continue;
        for (let q = 0; q < 4; q++) if (!sw[i * 4 + q]) { si[i * 4 + q] = SI['toe' + foot]; sw[i * 4 + q] = w * share; sw[i * 4 + k] = w * (1 - share); break; }
        break;
      }
    }
    const iB = unb64(AB.idxBody, Uint16Array), iH = unb64(AB.idxHand, Uint16Array), iE = unb64(AB.idxEyes, Uint16Array);
    g.setAttribute('position', new THREE.BufferAttribute(P0, 3)); g.setIndex(Array.from(iB).concat(Array.from(iE))); g.computeVertexNormals();
    /* rounder outline where the mesh is coarse; the hands are left alone, since hands.js moves them */
    const isHand = new Uint8Array(P0.length / 3), i0 = Array.from(iB).concat(Array.from(iH)); iH.forEach((v) => { isHand[v] = 1; });
    const R = window.ATLAS_FIGURE.refine({ pos: P0, nrm: g.attributes.normal.array, si, sw, idx: i0 }, 0.0008, (v) => isHand[v] || Math.abs(P0[v * 3]) > 0.45); P0 = R.pos; si = R.si; sw = R.sw;
    const nS = R.idx.length, idx = new Uint16Array(nS + iE.length); idx.set(R.idx); idx.set(iE, nS);
    g.setAttribute('position', new THREE.BufferAttribute(P0, 3)); g.setAttribute('normal', new THREE.BufferAttribute(R.nrm, 3));   // the old vertices keep their normal, so the muscles laid on the skin do not change
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.addGroup(0, nS, 0); g.addGroup(nS, iE.length, 1);
    const skin = new THREE.MeshStandardMaterial({ color: col(0xC9B6A9), roughness: 0.56, metalness: 0, envMapIntensity: 0.36, skinning: true });
    const eye = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.6, skinning: true });
    eye.onBeforeCompile = eyeShader;
    const m = new THREE.SkinnedMesh(g, [skin, eye]); m.frustumCulled = false;
    bones.forEach((b) => m.add(b));
    m.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    figure = window.ATLAS_FIGURE.dress(THREE, { geometry: g, from: R.from, material: skin, mesh: m, joints: MJ, bone: (n) => bones[SI[n]], live: (sh) => E.live(sh, LIVE, E.TRUNK_OF_SKIN) });   // the look of the skin: figure.js
    scene.add(m); return m;
  })();

  /* Each matrix is the rigid transform that moves its patch of skin from the rest pose to the pose being solved. */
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
      setPivot(JM[SI['thigh' + L.s]], L.qT, L.hip, L.hipW);
      setPivot(JM[SI['shin' + L.s]], L.qS, L.knee, L.kneeW);
      setPivot(JM[SI['foot' + L.s]], L.qF, L.ankle, L.ankleW);
      JM[SI['toe' + L.s]].copy(JM[SI['foot' + L.s]]);
    });
  }
  /* Legs that move during the rep (squat): world hip, knee and ankle come from the kinematics. */
  function poseLegsLive(legs, flat) {
    [1, -1].forEach((sd) => {
      const s = sd > 0 ? 'L' : 'R', L = legs[sd], hip = MJ['hip' + s], knee = MJ['knee' + s], ankle = MJ['ankle' + s], toe = MJ['toe' + s];
      _q.setFromUnitVectors(v3(V.norm(V.sub(knee, hip))), v3(V.norm(V.sub(L.K, L.H)))); setPivot(JM[SI['thigh' + s]], _q, hip, L.H);
      _q.setFromUnitVectors(v3(V.norm(V.sub(ankle, knee))), v3(V.norm(V.sub(L.A, L.K)))); setPivot(JM[SI['shin' + s]], _q, knee, L.K);
      _q.setFromUnitVectors(v3(V.norm(V.sub(toe, ankle))), v3(L.foot)); setPivot(JM[SI['foot' + s]], _q, ankle, L.A);
      const tb = JM[SI['toe' + s]];
      if (flat || L.toePitch != null) { _q.set(Math.sin((L.toePitch || 0) / 2), 0, 0, Math.cos((L.toePitch || 0) / 2)); setPivot(tb, _q, [ankle[0], AB.meta.floor, BODY.ballZ], L.ball); } else tb.copy(JM[SI['foot' + s]]);
    });
  }
  const _t2 = new THREE.Quaternion(), _t3 = new THREE.Quaternion(), MAX_TWIST = 1.31;   // 75°, more than any other exercise reaches
  function poseBody(ctx, MF) {
    JM[0].copy(MF);
    _qf.setFromRotationMatrix(MF);
    [1, -1].forEach((sd) => {
      const s = sd > 0 ? 'L' : 'R', c = ctx[sd], B = BIND[sd];
      /* clavicle: rotates at the sternoclavicular joint until it points at the shoulder */
      _q.setFromUnitVectors(v3(B.dClav), v3(V.norm(V.sub(c.G, B.sc))));
      setPivot(_m, _q, B.sc, B.sc); JM[SI['clav' + s]].multiplyMatrices(MF, _m);
      /* upper half of the arm: swing only; lower half: twist as well, to spread the rotation */
      _t.set(B.u[0], B.u[1], B.u[2]).applyQuaternion(_q).applyQuaternion(_qf);
      _qs.setFromUnitVectors(_t.normalize(), v3(c.u)).multiply(_qf).multiply(_q);
      setRigid(JM[SI['armB' + s]], B.gh, B.u, B.f, B.l, c.S, c.u, c.f, c.lat);
      /* With the arm straight overhead that twist nears half a turn and would wring the arm: what goes over MAX_TWIST is taken by the upper half too. */
      _t2.setFromRotationMatrix(JM[SI['armB' + s]]).multiply(_t3.copy(_qs).conjugate());
      let tw = 2 * Math.atan2(_t2.x * c.u[0] + _t2.y * c.u[1] + _t2.z * c.u[2], _t2.w); if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI;
      const over = Math.sign(tw) * Math.max(0, Math.abs(tw) - MAX_TWIST);
      if (over) _qs.premultiply(_t2.setFromAxisAngle(_t.set(c.u[0], c.u[1], c.u[2]), over));
      setPivot(JM[SI['armA' + s]], _qs, B.gh, c.S);
      /* forearm: near the elbow it follows the hinge; near the wrist it follows the hand (pronation) */
      setRigid(JM[SI['foreA' + s]], B.el, B.vv, B.f2, B.l, c.E, c.v, V.mul(V.cross(c.v, c.lat), sd), c.lat);
      const tp = V.norm(V.sub(c.hx, V.mul(c.v, V.dot(c.hx, c.v))));
      setRigid(JM[SI['foreB' + s]], B.el, B.vv, B.t, B.p, c.E, c.v, tp, V.mul(V.cross(c.v, tp), sd));
      setRigid(JM[SI['hand' + s]], B.wr, B.hv, B.ht, B.hp, c.wrist, c.hy, c.hx, c.hz);
    });
  }

  /* ---------- machines: one per exercise, each in its own group ---------- */
  /* machines.js writes them with the parts of gym.js: BUILD[name](ex) returns { group, update(p, lift), foot }. Then E.fuse joins the
     pieces: what update() moves together becomes one bone, and all plain MeshStandardMaterial pieces share a mesh (their colour, roughness,
     metalness, reflection strength and kind of relief travel with the vertices), so a new piece costs triangles, not draw calls.
     - update() places the moving pieces for pose p and must depend on p and lift only. It is not called per frame: it is sampled.
     - Finishes whose userData.family is the same turn see-through together: 'fade' follows VIEW.tower, any other has its own hide(yaw).
     - A material with maps or its own onBeforeCompile gets a mesh of its own (one more draw call); its uniforms must be shared objects.
     - userData.noCast / noSelfShadow on a mesh turn shadows off. userData.keep = true leaves a mesh out of the fusion: use it only for
       something whose look changes at run time; that machine's update() then runs every frame.
     - Changing a source material after the build has no effect, except the fading. */
  /* The plane under a foot: o a point of the sole, X across, Y out of it (up), Z towards the toes. L: { s, ankleW, qF } or, for a foot that points along dir, { s, ankleW, dir }. */
  function sole(L) {
    const a = MJ['ankle' + L.s], q = L.qF || new THREE.Quaternion().setFromUnitVectors(v3(V.norm(V.sub(MJ['toe' + L.s], a))), v3(V.norm(L.dir)));
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q).toArray();
    return { o: V.add(L.ankleW, at(0, AB.meta.floor - a[1] + 0.0015, 0.07)), X: at(1, 0, 0), Y: at(0, 1, 0), Z: at(0, 0, 1) };
  }
  const BUILD = window.ATLAS_MACHINES({ gym: GYM, THREE, KIN: K, legPose, sole });
  const machines = {}, FUSED = {};   // filled as exercises are shown; FUSED: materials shared by all of them
  function machineOf(key) {
    if (machines[key]) return machines[key];
    const ex = D.exercises[key], prep = K.prepare(ex.kin), m = BUILD[ex.machine](ex);
    const f = E.fuse(THREE, m, {
      shared: FUSED, apply: (s) => m.update(K.pose(s, prep), s * prep.travel),   // the stack rises as far as the bar travels
      surface: GYM.SURFACE, family: (mat) => mat.userData.family || null,
      made: (mat, src) => { if (src.userData.hide) ghosts.push([mat, src.userData.hide]); else if (src.userData.family) fadeMats.push(mat); }
    });
    f.group.visible = false; scene.add(f.group);
    return (machines[key] = Object.assign(f, { update: m.update, foot: m.foot }));
  }

  const floor = GYM.floor; scene.add(floor);
  const dressStage = () => { GYM.dress(stage); stale = true; kick(); };   // the floor follows the light or dark theme
  /* What darkens the floor under an exercise: the machine's pieces and the figure's own feet. */
  function onTheFloor() {
    const p = K.pose(0, prep), out = (machineOf(exKey).foot || []).slice();
    [1, -1].forEach((sd) => { const A = p.legs ? p.legs[sd].A : legPose(EX.kin.legs, sd).ankleW; out.push(GYM.oval(A[0], A[2] + 0.06, 0.055, 0.14, 0, Math.max(0, A[1] - BODY.ankleH))); });
    return out;
  }
  /* Each exercise takes up a different space: the camera, the shadow light and the floor are repositioned. */
  function applyView(v) {
    VIEW = v; TARGET.set(v.target[0], v.target[1], v.target[2]);
    key.target.position.copy(TARGET); rim.target.position.copy(TARGET);
    sun.target.position.set(0, 0.8, v.floorZ - 0.1); sun.position.set(-0.9, 5.0, v.floorZ + 0.35);
    const sc = sun.shadow.camera;
    sc.left = -v.shadow; sc.right = v.shadow; sc.top = v.shadow + 0.2; sc.bottom = -(v.shadow + 0.2); sc.updateProjectionMatrix();
    GYM.standOn(exKey, v.floorZ, onTheFloor);
  }

  /* ---------- hands: part of the body mesh; hands.js bends them into the grip of each exercise ---------- */
  const hands = (function () {
    const H = window.ATLAS_HANDS.make(AB), g = bodyMesh.geometry; let now = '';
    return {
      mesh: bodyMesh, get grip() { return now; },
      /* Rewrites the rest position and normal of the hands' vertices: once per exercise, never per picture. */
      take(name) {
        if (name === now) return; now = name;
        const p = H.pose(name), P = g.attributes.position, N = g.attributes.normal;
        for (let i = 0; i < p.idx.length; i++) for (let k = 0; k < 3; k++) { P.array[p.idx[i] * 3 + k] = p.pos[i * 3 + k]; N.array[p.idx[i] * 3 + k] = p.nrm[i * 3 + k]; }
        P.needsUpdate = N.needsUpdate = true; figure.grip(name, p.idx);
      }
    };
  })();
  HOOKS.stage.push((ex) => hands.take(window.ATLAS_HANDS.gripOf(ex)));

  /* ---------- muscles ---------- */
  /* Each role goes from tissue at rest, through its own colour, to a deeper one at full effort. Same scale for every muscle. */
  const NEUTRAL = col(0xB9A9A1), PALE = col(0xC9B3A6);
  const TIER = [null, col(0xEFC04A), col(0xEE7B30), col(0xC8243B)], PEAK = [null, col(0xD08E12), col(0xD85A10), col(0xA3061F)];   // TIER: the same as the page's swatches
  function effortColor(tier, e, out) {
    if (!TIER[tier]) return out.copy(NEUTRAL);
    const x = Math.max(0, Math.min(1, (e - 0.2) / 0.8));
    return (x < 0.55 ? out.copy(PALE).lerp(TIER[tier], 0.34 + 0.66 * x / 0.55) : out.copy(TIER[tier]).lerp(PEAK[tier], (x - 0.55) / 0.45)).multiplyScalar(0.9);   // the studio light brings them back up
  }
  const M = {};        // key → { side → [objs] }, filled as exercises are shown. obj: { key, side, anchor, normal } in world space, up to date in every frame
  const allObjs = [];
  /* key → what the shader reads. color, emissive; visible: can be picked; alpha 0..1; fx: two free numbers;
     length: relative to the middle of its range in the rep (1 = middle); swell: metres the belly rises; phase, cue: see FIB_COLOR */
  const LOOK = {};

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
    latU: { F: 34, tend: [0.03, 0.14, 0.86, 0.96] }, latM: { F: 34, tend: [0.03, 0.14, 0.86, 0.96] }, latL: { F: 34, tend: [0.03, 0.14, 0.86, 0.96] },   // the same in the three, so that they meet without a step

    erector: { F: 7, tend: [0.0, 0.16, 0.90, 1.0] }, rhomb: { F: 14, tend: [0.03, 0.12, 0.90, 0.98] },
    infra: { F: 14, tend: [0.02, 0.08, 0.72, 0.92] }, trapL: { F: 20, tend: [0.03, 0.10, 0.80, 0.95] },
    trapM: { F: 16, tend: [0.04, 0.16, 0.88, 0.97] }, trapU: { F: 14, tend: [0.02, 0.10, 0.88, 0.97] },
    pec: { F: 24, tend: [0.02, 0.08, 0.80, 0.94] }, abs: { F: 6, tend: [0.0, 0.05, 0.95, 1.0], inscr: 3 },
    rectFem: { F: 9, tend: [0.0, 0.07, 0.74, 0.86] }, vastLat: { F: 18, tend: [0.0, 0.05, 0.86, 0.97] },
    vastMed: { F: 11, tend: [0.0, 0.03, 0.9, 0.99] }, _quadTendon: { F: 6, tend: [0.0, 0.0, 0.0, 0.01] }, adductor: { F: 12, tend: [0.02, 0.1, 0.9, 0.99] },
    bicFem: { F: 10, tend: [0.0, 0.07, 0.76, 0.93] }, semiten: { F: 8, tend: [0.0, 0.06, 0.66, 0.84] }, semimem: { F: 8, tend: [0.0, 0.1, 0.84, 0.97] },
    hamstr: { F: 12, tend: [0.03, 0.1, 0.8, 0.95] }, gluteMax: { F: 22, tend: [0.02, 0.08, 0.86, 0.98] },
    gasMed: { F: 10, tend: [0.03, 0.1, 0.84, 0.99] }, gasLat: { F: 9, tend: [0.03, 0.1, 0.84, 0.99] }, _achilles: { F: 6, tend: [0, 0, 0, 0.01] },
    tibAnt: { F: 8, tend: [0.0, 0.05, 0.5, 0.68] }, extDig: { F: 6, tend: [0.0, 0.06, 0.55, 0.74] },
    gastroc: { F: 9, tend: [0.04, 0.12, 0.78, 0.95] }, soleus: { F: 8, tend: [0.03, 0.1, 0.7, 0.9] },
    teres: { F: 10, tend: [0.03, 0.12, 0.78, 0.93] }, deltP: { F: 30, tend: [0.03, 0.09, 0.84, 0.96] }, deltA: { F: 30, tend: [0.03, 0.09, 0.84, 0.96] }, deltM: { F: 30, tend: [0.03, 0.09, 0.84, 0.96] }, _scm: { F: 8, tend: [0.05, 0.2, 0.85, 0.97] },
    triLong: { F: 11, tend: [0.0, 0.10, 0.74, 0.92] }, triLat: { F: 11, tend: [0.0, 0.06, 0.76, 0.95] }, triMed: { F: 8, tend: [0.0, 0.05, 0.86, 0.98] }, _triTendon: { F: 6, tend: [0, 0, 0, 0.01] },
    biceps: { F: 14, tend: [0.06, 0.20, 0.80, 0.93] }, triceps: { F: 16, tend: [0.04, 0.14, 0.70, 0.90] },
    brach: { F: 10, tend: [0.02, 0.08, 0.80, 0.94] }, brad: { F: 10, tend: [0.02, 0.08, 0.58, 0.80] }, forearm: { F: 12, tend: [0.02, 0.08, 0.55, 0.80] }
  };

  /* Fibre shading. Two sizes of fascicle, pearly tendons that the fascicles enter in points, a film of fascia, and a border that sinks
     into the skin over a few millimetres (fEd = metres to the border). Light bands run along the fibres while the length changes: toward the
     belly when it shortens, toward the tendons when it lengthens; each has a sharp front and a long tail, so its direction shows. */
  const FIB_DECL = [
    'uniform float uBump; uniform vec3 uTendCol;',
    'varying vec4 vFib, vTint, vGlow, uTend, vMove;',   // place in the muscle + border · tint + effort · glow + intersections · where the tendons start and end · length, phase, cue, alpha
    'varying float vSwell;',
    '#define uInscr vGlow.w',
    'float fHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float fNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), f.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), f.x), f.y); }'
  ].join('\n');
  const FIB_COLOR = [
    'float fUnder = (vFib.w > 0.0) == gl_FrontFacing ? 0.0 : 1.0;',   // the underside of a sheet that stands off the body: shown as skin
    'float fa = vFib.x, fv = vFib.y, fEd = abs(vFib.w), fEff = vTint.a, fLong = clamp((vMove.x - 1.0) * 5.0, -1.0, 1.0);',
    'float fWave = 1.0 - 0.55 * max(fLong, 0.0);',   // stretched fibres lie straighter
    'float fWarp = 1.7 * (fa + fWave * (0.75 * fNoise(vec2(fa * 0.45, fv * 1.4)) + 0.22 * fNoise(vec2(fa * 1.7, fv * 4.0))));',
    'float fPx = fwidth(fWarp), fAA = 1.0 - smoothstep(0.16, 0.8, fPx), fAA2 = 1.0 - smoothstep(0.04, 0.2, fPx);',
    'float fId = fHash(vec2(floor(fWarp), 7.0)), fStrand = fNoise(vec2(fWarp * 4.0, fv * 2.5 + fId * 9.0));',
    'float fDeep = smoothstep(0.15, 0.85, fNoise(vec2(fWarp * 0.8 + 4.0, fv * 3.0)));',   // some bundles part, others run together
    'float fSin = sin(3.14159265 * fract(fWarp)), fRound = 1.0 - (1.0 - fSin) * (1.0 - fSin) * (1.0 - fSin); fRound = mix(0.8, mix(0.72, 1.0, fDeep) * fRound + mix(0.28, 0.0, fDeep), fAA);',   // 0 in the groove, 1 on top of the bundle
    'float fFine = mix(0.5, 0.5 + 0.5 * cos(6.2831853 * (fWarp * 3.0 + 0.7 * fStrand)), fAA2);',
    'float fJ = (fNoise(vec2(fa * 0.9, 3.1)) - 0.5) * 0.07;',
    'float fB = smoothstep(uTend.x, uTend.y + 0.07, fv + fJ) * (1.0 - smoothstep(uTend.z - 0.07, uTend.w, fv + fJ));',
    'float fBelly = clamp(fB + (fRound - 0.7) * 1.5 * fB * (1.0 - fB) + (fStrand - 0.5) * 1.1 * fB * (1.0 - fB), 0.0, 1.0); fBelly = fBelly * fBelly * (3.0 - 2.0 * fBelly);',
    'if (uInscr > 0.5) { float fb = abs(fract(fv * uInscr + 0.5) - 0.5); fBelly *= smoothstep(0.02, 0.10, fb + fJ * 0.5); }',
    'float fMid = 0.5 * (uTend.y + uTend.z), fHalf = max(0.1, 0.5 * (uTend.z - uTend.y)), fOff = (fv - fMid) / fHalf;',
    'float fCore = exp(-fOff * fOff * 1.3);',
    /* colour gathers in the belly and spreads toward the ends with effort */
    'vec3 fMus = vTint.rgb * mix(1.0, mix(0.80 + 0.34 * fEff, 1.04, fCore), step(0.01, fEff));',
    'fMus = mix(fMus, vec3(dot(fMus, vec3(0.34, 0.5, 0.16))) * vec3(1.32, 1.12, 1.0) + 0.05, 0.26 * max(fLong, 0.0) * (1.0 - 0.5 * fEff) + 0.10 * (1.0 - fCore) * (1.0 - fEff));',
    'fMus *= mix(vec3(0.70, 0.62, 0.62), vec3(1.0), fRound) * mix(0.92, 1.04, fFine) * mix(0.90, 1.06, fStrand) * mix(1.0, mix(0.94, 1.05, fId), fAA) * mix(0.92, 1.07, fNoise(vec2(fa * 0.35, fv * 2.2)));',
    'if (abs(vMove.z) > 0.004) {',
    '  float fX = fract(abs(fOff) * fHalf * 3.2 + vMove.y + 0.42 * fNoise(vec2(fWarp * 0.55, 21.0))); fX = vMove.z > 0.0 ? fX : 1.0 - fX;',
    '  float fBand = smoothstep(0.0, 0.16, fX) * (1.0 - fX) * (1.0 - fX) * (0.55 + 0.9 * fStrand) * smoothstep(0.02, 0.30, abs(fOff)) * abs(vMove.z) * fBelly;',
    '  fMus = mix(fMus, fMus * 1.25 + vec3(0.17, 0.13, 0.11), fBand); }',
    'vec3 fTendC = uTendCol * mix(vec3(0.80, 0.75, 0.70), vec3(1.0), 0.35 + 0.65 * fEff) * (0.88 + 0.12 * fStrand) * mix(0.84, 1.02, fRound);',
    'diffuseColor.rgb = mix(fTendC, fMus, fBelly);',
    'float fRag = fEd + (fNoise(vec2(fa * 1.6, fv * 5.0)) - 0.5) * 0.0035;',
    'diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.52, 0.40, 0.38), vec3(1.0), smoothstep(0.001, 0.011, fRag)), 0.35 + 0.65 * fBelly);',   // the crease between neighbours
    'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.61, 0.55, 0.49), fUnder);',
    'diffuseColor.a = vMove.w * smoothstep(0.0, mix(0.0055, 0.0045, fBelly), fRag) * mix(smoothstep(0.0, 0.07, min(fv, 1.0 - fv) + fJ * 0.4), 1.0, fBelly);',
    'if (diffuseColor.a < 0.012 || fUnder * step(vMove.w, 0.6) > 0.5) discard;'
  ].join('\n');
  const FIB_ROUGH = 'roughnessFactor = clamp(roughnessFactor + 0.10 * (1.0 - fRound) - 0.06 * fEff - 0.10 * (1.0 - fBelly) * fEff + 0.10 * (0.5 - fStrand), 0.08, 1.0);';
  const FIB_NORMAL = [
    'if (fUnder > 0.5) normal = -normal;',   // lit as the skin it stands for
    /* relief as the slope of a height in metres: bundles, fine fibres, the swelling of the belly and a rounded border */
    '{ vec2 fDw = vec2(dFdx(fWarp), dFdy(fWarp)), fDv = vec2(dFdx(fv), dFdy(fv)), fDe = vec2(dFdx(fEd), dFdy(fEd));',
    '  float fP = max(0.0, 1.0 - fOff * fOff), fIn = smoothstep(0.0, 0.03, fEd);',
    '  vec2 fD = fDw * (3.14159265 * uBump * sin(6.2831853 * fWarp) * fAA * (0.25 + 0.75 * fDeep) * (0.3 + 0.7 * fBelly) - 0.00055 * sin(6.2831853 * (fWarp * 3.0 + 0.7 * fStrand)) * fAA2)',
    '    - fDv * (vSwell * fIn * 4.0 * fP * fOff / fHalf) + fDe * (0.42 * exp(-fEd / 0.006) + vSwell * fP * fP * 40.0 * (fIn - fIn * fIn));',
    '  vec3 fSx = dFdx(-vViewPosition), fSy = dFdy(-vViewPosition);',
    '  vec3 fR1 = cross(fSy, normal), fR2 = cross(normal, fSx);',
    '  float fDet = dot(fSx, fR1) * (gl_FrontFacing ? 1.0 : -1.0);',
    '  normal = normalize(abs(fDet) * normal - sign(fDet) * (fD.x * fR1 + fD.y * fR2)); }'
  ].join('\n');
  /* fascia: a thin pale film that shows at a slant */
  const FIB_FILM = 'totalEmissiveRadiance += vGlow.rgb + diffuseColor.rgb * vec3(0.55, 0.5, 0.5) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * 0.35;';
  /* All the muscles of an exercise are one mesh. Each vertex holds two poses (position/normal and posB/nrmB, blended by uMix), where it is
     in its muscle — fib = (fascicle, along 0..1, across 0..1, share of the trunk 0..1) — and mid = (which muscle, metres to its border, negative
     where the normal points inward). uMus has five vec4 per muscle: [colour, alpha] [glow, tendinous intersections] [tendons]
     [effort 0..1, selected 0..1, fx x, fx y] [length, phase of the bands, strength of the bands (+ shortening, − lengthening), swell in metres]. */
  const MAX_MUS = 24, MUS_V4 = 5;
  const MUSCLE_VERT = {
    '#include <common>': 'attribute vec3 posB, nrmB; attribute vec4 fib; attribute vec2 mid;\nuniform float uMix; uniform vec4 uMus[' + MAX_MUS * MUS_V4 + '];\n' +
      'varying vec4 vFib, vTint, vGlow, uTend, vMove; varying float vSwell;\n#include <common>',
    '#include <beginnormal_vertex>': '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, nrmB, uMix));',
    '#include <begin_vertex>': [
      '#include <begin_vertex>',
      'transformed = mix(transformed, posB, uMix); int im = int(mid.x + 0.5) * ' + MUS_V4 + '; vec4 mTint = uMus[im], mFx = uMus[im + 3], mMove = uMus[im + 4];',
      'vFib = vec4(fib.xyz, mid.y); vTint = vec4(mTint.rgb, mFx.x); vGlow = uMus[im + 1]; uTend = uMus[im + 2]; vMove = vec4(mMove.xyz, mTint.a); vSwell = mMove.w;',
      /* the belly rises along the normal, nothing at the border and at the tendons */
      'float mOff = (fib.y - 0.5 * (uTend.y + uTend.z)) / max(0.1, 0.5 * (uTend.z - uTend.y)), mP = max(0.0, 1.0 - mOff * mOff);',
      'transformed += objectNormal * sign(mid.y) * mMove.w * mP * mP * smoothstep(0.0, 0.03, abs(mid.y));'
    ].join('\n'),
    /* hidden: outside the picture. Selected: a little closer, so that what lies over it does not cover it */
    '#include <project_vertex>': '#include <project_vertex>\nif (mTint.a < 0.012) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); else gl_Position.z += projectionMatrix[3][2] * 0.03 * mFx.y / gl_Position.w;'
  };
  const TENDON = col(0xEBE1D2);
  const MUS = { uMix: { value: 0 }, uMus: { value: new Float32Array(MAX_MUS * MUS_V4 * 4) }, uBump: { value: 0.00030 }, uTendCol: { value: TENDON } };
  function fibreShader(shader) {
    for (const k in MUS) shader.uniforms[k] = MUS[k];
    for (const k in MUSCLE_VERT) shader.vertexShader = shader.vertexShader.replace(k, MUSCLE_VERT[k]);
    E.live(shader, LIVE, 'fib.w');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FIB_DECL + '\n#include <common>')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + FIB_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FIB_ROUGH)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FIB_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FIB_FILM);
  }
  function muscleMat(onSkin) {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.5, metalness: 0, side: THREE.DoubleSide, transparent: true,
      clearcoat: 0.32, clearcoatRoughness: 0.36
    });
    m.envMapIntensity = 0.5;
    if (onSkin) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
    m.extensions = { derivatives: true };
    m.onBeforeCompile = fibreShader;
    return m;
  }
  const muscleMats = [muscleMat(false), muscleMat(true)];   // over the torso and arms; on the skin of the legs

  /* A recipe makes one side of a muscle the first time an exercise needs it. trunk = [a, b]: along the muscle (0 origin … 1 insertion),
     it moves with the trunk up to a and with the limb from b on. Muscles laid on the skin take it from the skin itself. */
  const RECIPE = {};
  function register(keyName, sd, trunk, make) {
    const R = RECIPE[keyName] = RECIPE[keyName] || { '-1': [], 1: [] };
    R[sd].push(() => { const o = make(); o.key = keyName; o.side = sd; o.trunk = trunk; o.anchor = [0, 0, 0]; o.normal = [0, 0, 1]; allObjs.push(o); return o; });
  }
  const objsOf = (key) => {
    if (!M[key]) {
      M[key] = { '-1': RECIPE[key][-1].map((f) => f()), 1: RECIPE[key][1].map((f) => f()) };
      LOOK[key] = { color: new THREE.Color(), emissive: new THREE.Color(), visible: true, alpha: 1, fx: [0, 0], length: 1, swell: 0, phase: 0, cue: 0, focus: 0 };
    }
    return M[key];
  };
  const along = (trunk, v) => 1 - V.smooth((v - trunk[0]) / (trunk[1] - trunk[0]));

  /* Every muscle shape has: n vertices, idx triangles, fib(F, out) to describe its vertices to the shader, and
     pose(c, S, P, Nr), which writes positions and normals for a pose and returns anchor and normal of its label (six numbers). */

  /* Sheet: Kf fibres × N samples, resting on the torso.
     span = [t0, t1] when the sheet is part of a larger muscle (the lat regions). joined: 1 its first fibre, 2 its last one, 3 both run beside a neighbour of the same muscle. */
  function Sheet(Kf, N, build, span, joined) {
    const idx = [];
    for (let k = 0; k < Kf - 1; k++) for (let i = 0; i < N - 1; i++) {
      const a = k * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d);
    }
    this.n = Kf * N; this.idx = idx; this.Kf = Kf; this.N = N; this.build = build; this.span = span || [0, 1];
    this.grid = [Kf, N, !(joined & 1) && this.span[0] === 0, !(joined & 2) && this.span[1] === 1, true, true];   // rows, columns and which of its four sides are borders of the muscle
  }
  Sheet.prototype.fib = function (F, fb) {
    const Kf = this.Kf, N = this.N;
    for (let k = 0; k < Kf; k++) for (let i = 0; i < N; i++) {
      const o = (k * N + i) * 4, t = V.lerp(this.span[0], this.span[1], k / (Kf - 1)), v = i / (N - 1);
      fb[o] = t * F; fb[o + 1] = v; fb[o + 2] = t; fb[o + 3] = along(this.trunk, v);
    }
  };
  Sheet.prototype.pose = function (c, S, pos, nr) {
    const r = this.build(c), Kf = this.Kf, N = this.N; let anchor, normal;
    const ak = (r.anchorK != null ? r.anchorK : 0.5), ai = Math.round((r.anchorV != null ? r.anchorV : 0.45) * (N - 1)), akk = Math.round(ak * (Kf - 1));
    for (let k = 0; k < Kf; k++) {
      const pts = crSample(r.fibres[k], N), kq = k / (Kf - 1);
      for (let i = 0; i < N; i++) {
        const l = r.push ? r.push(pts[i], i / (N - 1), kq) : K.pushOut(pts[i], r.off(i / (N - 1), kq));
        const w = K.toWorld(c.fr, l), o = (k * N + i) * 3;
        pos[o] = w[0]; pos[o + 1] = w[1]; pos[o + 2] = w[2];
        if (k === akk && i === ai) {
          anchor = w; this.anchorI = k * N + i; const s = K.section(l[1]);
          normal = V.norm(K.dirWorld(c.fr, r.center ? V.sub(l, r.center) : [l[0], 0, l[2] - s.zc]));
        }
      }
    }
    E.vertexNormals(pos, this.idx, this.n, nr);
    return anchor.concat(normal);
  };

  /* Spindle: flattened tube along a curve, with its belly in the middle.
     Each ring repeats its first vertex so the fibres close without a seam. */
  function Spindle(N, Mr, build) {
    const C = Mr + 1, idx = [];
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < Mr; j++) {
      const a = i * C + j, b = a + 1, c = a + C, d = c + 1; idx.push(a, c, b, b, c, d);
    }
    this.n = N * C; this.idx = idx; this.N = N; this.Mr = Mr; this.build = build; this.grid = [N, C, true, true, false, false];
  }
  Spindle.prototype.fib = function (F, fb) {
    const N = this.N, C = this.Mr + 1;
    for (let i = 0; i < N; i++) for (let j = 0; j < C; j++) {
      const o = (i * C + j) * 4, v = i / (N - 1); fb[o] = (j / this.Mr) * F; fb[o + 1] = v; fb[o + 2] = 0.5; fb[o + 3] = along(this.trunk, v);
    }
  };
  Spindle.prototype.pose = function (c, S, pos, nr) {
    const r = this.build(c), N = this.N, Mr = this.Mr, C = Mr + 1; let anchor, normal;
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
      if (i === Math.round((r.anchorV != null ? r.anchorV : 0.5) * (N - 1))) { anchor = V.add(p, V.mul(n, rt)); normal = n; this.anchorI = i * C; }
    }
    E.vertexNormals(pos, this.idx, this.n, nr);
    for (let i = 0; i < N; i++) {   // the seam shares one normal
      const a = i * C * 3, z = (i * C + Mr) * 3;
      for (let k = 0; k < 3; k++) { const m = nr[a + k] + nr[z + k]; nr[a + k] = nr[z + k] = m; }
      const l = Math.hypot(nr[a], nr[a + 1], nr[a + 2]) || 1;
      for (let k = 0; k < 3; k++) { nr[a + k] /= l; nr[z + k] /= l; }
    }
    return anchor.concat(normal);
  };

  /* Metres from each vertex to the border of its muscle, measured along the grid; near a corner the two distances join, which rounds it off.
     Negative where the normals of the mesh point inward. */
  function rimOf(o, P, nr, normal) {
    const [R, C, r0, r1, c0, c1] = o.grid, inv = new Float32Array(o.n), out = new Float32Array(o.n);
    const walk = (count, len, at, first, last) => {
      for (let q = 0; q < count; q++) [first, last].forEach((real, back) => {
        if (!real) return; let d = 0;
        for (let j = 0; j < len; j++) {
          const a = at(q, back ? len - 1 - j : j) * 3;
          if (j) { const b = at(q, back ? len - j : j - 1) * 3; d += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
          inv[a / 3] += 1 / (d * d + 1e-10);
        }
      });
    };
    walk(R, C, (r, c) => r * C + c, c0, c1); walk(C, R, (c, r) => r * C + c, r0, r1);
    const i = o.anchorI * 3, sign = nr[i] * normal[0] + nr[i + 1] * normal[1] + nr[i + 2] * normal[2] < 0 ? -1 : 1;
    if (o.Mr) for (let j = 0; j < o.n; j++) { const d = 0.018 * Math.max(0, Math.cos(2 * Math.PI * (j % C) / o.Mr) + 0.5); inv[j] += 1 / (d * d + 1e-10); }   // a spindle sinks into the limb where it turns under
    for (let j = 0; j < o.n; j++) out[j] = sign * (Math.min(0.08, 1 / Math.sqrt(inv[j])) + 1e-5);
    return out;
  }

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
  const spanOf = (f, g) => { const a = g(RIDX[f] * 3), b = g(RIDX[f + 1] * 3), c = g(RIDX[f + 2] * 3); return [Math.min(a, b, c), Math.max(a, b, c)]; };
  /* The skin around a thigh or a shin, filed by the distance along the bone. Shared by all the muscles of that limb. */
  const slabs = {};
  function limbSlabs(a, b, sd, F, ofArm) {   // ofArm: the skin of the arm instead of that of the leg
    const Ax = F.A[0], Ay = F.A[1], Az = F.A[2], ux = F.ax[0], uy = F.ax[1], uz = F.ax[2], t = (v) => ((RP[v] - Ax) * ux + (RP[v + 1] - Ay) * uy + (RP[v + 2] - Az) * uz) / F.L;
    return (slabs[a + b + sd] = slabs[a + b + sd] || new E.Slabs(TRIS, (f) => {
      const vi = RIDX[f], v = vi * 3, l = t(v) * F.L; if (l < -0.2 * F.L || l > 1.2 * F.L || RP[v] * sd < -0.01) return null;
      let arm = 0; for (let k = 0; k < 4; k++) if (ARMSEG[RSI[vi * 4 + k]]) arm += RSW[vi * 4 + k];
      if ((ofArm ? arm < 0.25 : arm > 0.2) || Math.hypot(RP[v] - Ax - ux * l, RP[v + 1] - Ay - uy * l, RP[v + 2] - Az - uz * l) >= 0.2) return null;
      return spanOf(f, t);
    }, 120));
  }
  function Overlay(def, sd) {
    const NU = def.nu || 14, NV = def.nv || 36, n = (NU + 1) * (NV + 1);
    let ray, near;   // near(ac, al): the triangles that ray can reach (all rays of a row lie in one plane)
    if (def.glute) {
      /* back view: from the sacrum (medial, high) to the outer thigh (lateral, low) */
      const O = [0.015, 0.075], I = [0.19, -0.125], dd = V.norm([I[0] - O[0], I[1] - O[1], 0]), Lg = Math.hypot(I[0] - O[0], I[1] - O[1]), perp = [-dd[1], dd[0]];
      ray = (ac, al) => {
        const w = def.width(al), x = O[0] + dd[0] * al * Lg + perp[0] * (ac - 0.5) * w, y = O[1] + dd[1] * al * Lg + perp[1] * (ac - 0.5) * w;
        const f = Math.max(0, (x - 0.08) / 0.1);   // straight back over the buttock, then fanning out round the side of the hip
        return [[Math.min(x, 0.08) * sd, y, -0.02], [Math.sin(f) * sd, 0, -Math.cos(f)]];
      };
      const S = new E.Slabs(TRIS, (f) => {
        const a = RIDX[f] * 3; return RP[a] * sd > -0.01 && RP[a + 2] < 0.1 && RP[a + 1] > -0.3 && RP[a + 1] < 0.22 && Math.abs(RP[a]) < 0.3 ? spanOf(f, (v) => RP[v + 1]) : null;
      }, 80);
      near = (r) => S.near(r[0][1]);
    } else if (def.face) {
      /* trunk: rays straight back or forward, from the middle of the body */
      ray = (ac, al) => { const w = rowsAt(def.x, al); return [[lp(w[1], w[2], ac) * sd, lp(def.y[0], def.y[1], al), 0], [0, 0, def.face]]; };
      const S = new E.Slabs(TRIS, (f) => {
        const a = RIDX[f] * 3; return RP[a] * sd > -0.03 && Math.abs(RP[a]) < 0.12 && RP[a + 2] * def.face > -0.02 && RP[a + 1] > def.y[0] - 0.05 && RP[a + 1] < def.y[1] + 0.05 ? spanOf(f, (v) => RP[v + 1]) : null;
      }, 80);
      near = (r) => S.near(r[0][1]);
    } else {
      const F = limbFrame(def.a, def.b, sd);
      ray = (ac, al) => {
        const r = rowsAt(def.rows, al), th = (r[1] + (r[2] - r[1]) * ac) * Math.PI / 180;
        return [V.add(F.A, V.mul(F.ax, r[0] * F.L)), V.add(V.mul(F.fwd, Math.cos(th)), V.mul(F.lat, Math.sin(th)))];
      };
      const S = limbSlabs(def.a, def.b, sd, F, def.arm); near = (r, al) => S.near(rowsAt(def.rows, al)[0]);
    }
    this.rest = new Float32Array(n * 3); this.si = new Uint16Array(n * 4); this.sw = new Float32Array(n * 4); this.ac = new Float32Array(n * 2);
    const ok = new Uint8Array(n), skinN = new Float32Array(n * 3), kpk = def.peak ? Math.log(0.5) / Math.log(def.peak) : 1;
    for (let jv = 0; jv <= NV; jv++) for (let iu = 0; iu <= NU; iu++) {
      const j = jv * (NU + 1) + iu, ac = iu / NU, al = jv / NV, r = ray(ac, al), h = rayHit(r[0], r[1], near(r, al));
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
    this.n = n; this.idx = idx; this.def = def; this.onSkin = !def.face;   // those of the trunk are drawn together with the sheets
    this.grid = [NV + 1, NU + 1, true, true, true, true];
  }
  Overlay.prototype.fib = function (F, fb) {
    /* penn: fibres slant toward the tendon; bip: bipennate, fibres meet a central tendon in a V */
    const penn = this.def.penn || 0, bip = this.def.bip;
    for (let j = 0; j < this.n; j++) {
      const ac = this.ac[j * 2], al = this.ac[j * 2 + 1]; let tr = 0;
      for (let k = 0; k < 4; k++) if (this.si[j * 4 + k] <= SI.clavR) tr += this.sw[j * 4 + k];
      fb[j * 4] = (bip ? Math.abs(ac - 0.5) * 2 : ac) * F + al * penn * F; fb[j * 4 + 1] = al; fb[j * 4 + 2] = ac; fb[j * 4 + 3] = tr;
    }
  };
  Overlay.prototype.pose = function (c, S, P, nr) {
    const R = this.rest, SI2 = this.si, SW2 = this.sw, e = S.mats;   // the bones of the sample being solved
    for (let j = 0; j < this.n; j++) {
      const x = R[j * 3], y = R[j * 3 + 1], z = R[j * 3 + 2]; let px = 0, py = 0, pz = 0;
      for (let k = 0; k < 4; k++) {
        const w = SW2[j * 4 + k], o = SI2[j * 4 + k] * 16; if (!w) continue;
        px += w * (e[o] * x + e[o + 4] * y + e[o + 8] * z + e[o + 12]); py += w * (e[o + 1] * x + e[o + 5] * y + e[o + 9] * z + e[o + 13]); pz += w * (e[o + 2] * x + e[o + 6] * y + e[o + 10] * z + e[o + 14]);
      }
      P[j * 3] = px; P[j * 3 + 1] = py; P[j * 3 + 2] = pz;
    }
    E.vertexNormals(P, this.idx, this.n, nr);
    const a = this.anchorI * 3; return [P[a], P[a + 1], P[a + 2], nr[a], nr[a + 1], nr[a + 2]];
  };
  const TRUNK_MUSCLES = [
    /* Either side of the spine, broad over the sacrum and thinning out toward the ribs; and the straight muscle of the belly. */
    { key: 'erector', flat: 0.6, face: -1, y: [-0.005, 0.35], x: [[0, 0.012, 0.044], [0.3, 0.013, 0.068], [0.65, 0.014, 0.064], [1, 0.016, 0.046]], thick: 0.0125, peak: 0.4, nu: 8, nv: 28, anchorV: 0.25 },
    { key: 'abs', flat: 0.45, face: 1, y: [0.0, 0.325], x: [[0, 0.003, 0.042], [0.3, 0.004, 0.07], [0.7, 0.005, 0.078], [1, 0.007, 0.074]], thick: 0.0085, peak: 0.55, nu: 8, nv: 28 }
  ];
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
  /* Triceps head by head, on the skin of the arm: 180 is the back of it, 90 the outer side. The long head comes down the inner side from the
     armpit, the lateral one the outer side, higher up; both run into the flat tendon over the elbow, with the medial head showing low beside it. */
  const ARM_MUSCLES = [
    { key: 'triLong', a: 'gh', b: 'elbow', arm: true, rows: [[0.16, 196, 232], [0.32, 184, 250], [0.5, 182, 254], [0.66, 188, 244], [0.80, 188, 218]],
      thick: 0.010, peak: 0.45, penn: -0.35, flat: 0.55, tendonThin: 0.78, nu: 14, nv: 34 },
    { key: 'triLat', a: 'gh', b: 'elbow', arm: true, rows: [[0.24, 128, 166], [0.36, 104, 179], [0.52, 98, 178], [0.68, 108, 170], [0.82, 132, 166]],
      thick: 0.010, peak: 0.42, penn: 0.4, flat: 0.55, tendonThin: 0.8, nu: 14, nv: 32 },
    { key: 'triMed', a: 'gh', b: 'elbow', arm: true, rows: [[0.60, 236, 262], [0.72, 216, 264], [0.84, 206, 250], [0.95, 200, 224]], thick: 0.006, peak: 0.5, penn: -0.4, flat: 0.55, nu: 10, nv: 22 },
    { key: 'triMed', a: 'gh', b: 'elbow', arm: true, rows: [[0.70, 98, 116], [0.80, 106, 142], [0.90, 122, 156], [0.96, 140, 160]], thick: 0.005, peak: 0.5, penn: 0.4, flat: 0.55, nu: 10, nv: 18 },
    { key: '_triTendon', a: 'gh', b: 'elbow', arm: true, rows: [[0.52, 178, 184], [0.66, 166, 192], [0.80, 160, 200], [0.98, 162, 198]], thick: 0.003, nu: 8, nv: 18 }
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

  const TRUNK = [2, 3], LIMB = [-2, -1], ON_ARM = [0.5, 0.97], DELT = [-0.2, 0.55];   // what each muscle moves with (see register)
  function buildMuscles(sd) {
    register('latU', sd, ON_ARM, () => latRegion(0, 0.372, 13));
    register('latM', sd, ON_ARM, () => latRegion(0.36, 0.712, 13));
    register('latL', sd, ON_ARM, () => latRegion(0.70, 1, 13));

    register('rhomb', sd, TRUNK, () => new Sheet(11, 18, (c) => {
      const f = [];
      for (let k = 0; k < 11; k++) { const q = k / 10, O = K.backSurf(sd * 0.01, lp(0.545, 0.41, q), 0), I = L3(c.sc.spineRoot, c.sc.infAngle, 0.05 + 0.75 * q); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.004 + 0.004 * Math.sin(Math.PI * v) * edge(kq) };
    }));
    register('infra', sd, [0.6, 1.4], () => new Sheet(11, 20, (c) => {
      const f = [];
      for (let k = 0; k < 11; k++) { const q = k / 10, O = L3(c.sc.spineRoot, c.sc.infAngle, 0.12 + 0.7 * q), I = V.add(c.G, [sd * 0.03, 0.012 - 0.012 * q, -0.036]); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.006 + 0.007 * Math.sin(Math.PI * v) * edge(kq) };
    }));
    register('trapL', sd, TRUNK, () => new Sheet(15, 26, (c) => {
      const f = [];
      for (let k = 0; k < 15; k++) { const q = k / 14, O = K.backSurf(sd * 0.01, lp(0.452, 0.225, q), 0), I = L3(L3(c.sc.acromion, c.sc.spineRoot, 0.5), L3(c.sc.spineRoot, c.sc.spineLat, lp(0.5, 0.12, q)), Math.min(1, q / 0.35)); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.011 + 0.007 * Math.pow(Math.sin(Math.PI * v), 0.7) * edge(kq), anchorK: 0.4 };
    }, null, 1));
    register('trapM', sd, TRUNK, () => new Sheet(12, 22, (c) => {
      const f = [];
      for (let k = 0; k < 12; k++) { const q = k / 11, O = K.backSurf(sd * 0.01, lp(0.545, 0.45, q), 0), I = L3(c.sc.acromion, c.sc.spineRoot, lp(0.02, 0.5, q)); f.push([O, L3(O, I, 0.5), I]); }
      return { fibres: f, off: (v, kq) => 0.012 + 0.007 * Math.pow(Math.sin(Math.PI * v), 0.7) * edge(kq) };
    }, null, 3));
    register('trapU', sd, TRUNK, () => new Sheet(11, 22, (c) => {
      const f = [], clav = V.add(c.sc.acromion, [-sd * 0.06, -0.01, 0.04]);
      for (let k = 0; k < 11; k++) { const q = k / 10, O = K.backSurf(sd * 0.012, lp(0.655, 0.555, q), 0), I = L3(clav, c.sc.acromion, q); f.push([O, V.add(L3(O, I, 0.5), [0, 0.012, -0.012]), I]); }
      return { fibres: f, off: (v, kq) => 0.008 + 0.006 * Math.sin(Math.PI * v) * edge(kq) };
    }, null, 2));
    register('pec', sd, ON_ARM, () => new Sheet(15, 26, (c) => {
      const OR = [[0.11, 0.498], [0.035, 0.494], [0.012, 0.44], [0.012, 0.37], [0.03, 0.315]].map((p) => K.frontSurf(sd * p[0], p[1], 0));
      const f = [];
      for (let k = 0; k < 15; k++) { const q = k / 14, O = polyAt(OR, q), I = c.L(c.arm(lp(0.085, 0.115, q), 0.03, 0)); f.push([O, L3(O, I, 0.55), I]); }
      return { fibres: f, off: (v, kq) => 0.005 + 0.013 * Math.pow(Math.sin(Math.PI * v), 0.8) * edge(kq), anchorV: 0.35 };
    }));
    register('teres', sd, ON_ARM, () => new Spindle(10, 10, (c) => {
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
    register('deltA', sd, DELT, () => deltSheet(0, 0.375, 9));
    register('deltM', sd, DELT, () => deltSheet(0.36, 0.635, 8));
    register('deltP', sd, DELT, () => deltSheet(0.62, 1, 9));
    register('biceps', sd, LIMB, () => new Spindle(12, 12, (c) => ({
      ctrl: [c.arm(0.02, 0.026, 0), c.arm(0.10, 0.036, 0), c.arm(0.21, 0.038, 0), c.fa(0.055, 0, 0.004)],
      rw: (v) => 0.034 * AR * belly(v) * (1 + 0.2 * c.flex), rt: (v) => 0.017 * AR * belly(v) * (1 + 0.55 * c.flex), refA: c.S, refB: c.E
    })));
    register('triceps', sd, LIMB, () => new Spindle(12, 12, (c) => ({
      ctrl: [c.arm(0.045, -0.026, -0.006), c.arm(0.13, -0.037, 0), c.arm(0.24, -0.034, 0), c.arm(0.318, -0.022, 0)],
      rw: (v) => 0.038 * AR * belly(v), rt: (v) => 0.018 * AR * belly(v), refA: c.S, refB: c.E
    })));
    register('brach', sd, LIMB, () => new Spindle(10, 10, (c) => ({
      ctrl: [c.arm(0.16, 0.012, 0.03), c.arm(0.255, 0.022, 0.03), c.fa(0.045, 0, 0.008)],
      rw: (v) => 0.019 * AR * belly(v), rt: (v) => 0.017 * AR * belly(v) * (1 + 0.3 * c.flex), refA: c.S, refB: c.E
    })));
    register('brad', sd, LIMB, () => new Spindle(10, 10, (c) => ({
      ctrl: [c.arm(0.225, 0.004, 0.032), c.fa(0.06, 0.012, 0.012, 0.03), c.fa(0.15, 0.026, 0.008), c.fa(0.235, 0.02, 0)],
      rw: (v) => 0.018 * belly(v), rt: (v) => 0.016 * belly(v), refA: c.E, refB: c.wrist
    })));
    register('forearm', sd, LIMB, () => new Spindle(10, 10, (c) => ({
      ctrl: [c.arm(0.31, 0, -0.032), c.fa(0.07, -0.01, 0.022, -0.02), c.fa(0.15, -0.006, 0.022), c.fa(0.235, 0, 0.012)],
      rw: (v) => 0.022 * belly(v), rt: (v) => 0.018 * belly(v), refA: c.E, refB: c.wrist
    })));
  }
  buildMuscles(-1); buildMuscles(1);
  [-1, 1].forEach((sd) => TRUNK_MUSCLES.concat(LEG_MUSCLES, ARM_MUSCLES).forEach((def) => register(def.key, sd, null, () => new Overlay(def, sd))));

  /* ---------- applying a pose ---------- */
  const HUD_DEFAULT = [['Hombro', 'shoulder'], ['Codo', 'elbow'], ['Torso', 'lean']];
  /* Arm muscle sizes were authored for a 32 cm arm with a 4.3 cm radius: they are scaled to the model. */
  const AL = BODY.upperArm / 0.32, AR = AB.meta.armR[0] / 0.043, FL = (BODY.forearm - 0.068) / 0.26;
  function sideCtx(p, sd) {
    const r = p.sides[sd], fr = p.fr;
    const u = V.norm(V.sub(r.E, r.S)), v = V.norm(V.sub(r.W, r.E));
    const f = V.norm(V.sub(v, V.mul(u, V.dot(v, u))));
    const lat = V.mul(V.cross(f, u), sd);
    const xin = r.hx ? V.norm(V.sub(r.hx, V.mul(v, V.dot(r.hx, v)))) : [-sd, 0, 0];   // which way the thumb points: inward on a bar; forward, square to the forearm, when the arms just hang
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

  const TENDON_OF = { _quadTendon: 'rectFem', _achilles: 'gasMed', _triTendon: 'triLong' };   // tendons shown along with a muscle
  const LAYER = { erector: -3, rhomb: -2, infra: -1, soleus: -1, semimem: -1, adductor: -2, triMed: -1, _quadTendon: 1, _achilles: 1, _triTendon: 1 };   // deep ones are drawn first, so that borders blend with what is under them
  const usedBy = (ex) => Object.keys(RECIPE).filter((k) => ex.muscles[TENDON_OF[k] || k]).sort((a, b) => (LAYER[a] || 0) - (LAYER[b] || 0));

  /* Solves the pose at s for an exercise and its machine: the matrices go to JM and then to the sample. Returns the frames the muscles need. */
  const m4 = new THREE.Matrix4(), NB = bones.length;
  function solvePose(ex, prep, machine, s, S) {
    const p = K.pose(s, prep), fr = p.fr, ctx = { '-1': sideCtx(p, -1), 1: sideCtx(p, 1) };
    m4.makeBasis(v3(fr.R), v3(fr.U), v3(fr.F)); m4.setPosition(fr.o[0], fr.o[1], fr.o[2]);
    poseBody(ctx, m4);
    if (p.legs) poseLegsLive(p.legs, p.toesFlat); else if (ex.kin.legs) poseLegs(ex.kin.legs);
    [['gripL', 1], ['gripR', -1]].forEach(([n, sd]) => { const c = ctx[sd]; JM[SI[n]].makeBasis(v3(c.hx), v3(c.hy), v3(c.hz)).setPosition(c.W[0], c.W[1], c.W[2]); });
    for (let i = 0; i < NB; i++) S.mats.set(JM[i].elements, i * 16);
    machine.update(p, s * prep.travel); machine.read(S.mats, NB);   // the stack rises as far as the bar travels
    (ex.hud || HUD_DEFAULT).forEach((h, i) => { S.hud[i] = p.angles[h[1]]; });
    return ctx;
  }

  /* ---------- rigs: an exercise ready to be drawn ---------- */
  /* Poses solved per exercise. Between two of them a point is off by a few tenths of a millimetre (tools/check-engine.js), except where the
     solved pose itself jumps: there (pulldown, row, Romanian deadlift) the jump is spread over one interval instead of happening at once. */
  const POSES = 40;
  const PROBES = [['hand', 'wrist'], ['foreA', 'elbow'], ['thigh', 'knee'], ['shin', 'ankle'], ['foot', 'toe'], ['clav', 'gh']].map(([b, j]) => [SI[b + 'L']].concat(MJ[j + 'L'])).concat([[0, 0, 0.8, 0.1], [0, 0, 0, 0], [SI.gripL, 0, 0, 0]]);
  const rigs = new Map(), RIGS_KEPT = 3;   // a rig takes up to 7 MB once every pose is solved
  let rig = null;
  function rigOf(key) {
    let r = rigs.get(key);
    if (r) { rigs.delete(key); rigs.set(key, r); return r; }   // most recent last
    const ex = D.exercises[key], prep = K.prepare(ex.kin), machine = machineOf(key), keys = usedBy(ex), items = []; let n = 0, nSkin = 0;
    if (keys.length > MAX_MUS) console.error('Too many muscles in ' + key + ': raise MAX_MUS');
    [false, true].forEach((onSkin) => keys.forEach((k, slot) => [-1, 1].forEach((sd) => objsOf(k)[sd].forEach((o) => {
      if (!!o.onSkin !== onSkin) return;
      items.push({ obj: o, slot, v0: n, n: o.n, idx: o.idx, pose: (ctx, S, pos, nr) => o.pose(ctx[sd], S, pos, nr) }); n += o.n; if (onSkin) nSkin += o.idx.length;
    }))));
    const fib = new Float32Array(n * 4), mid = new Float32Array(n * 2), idx = [];
    const S0 = { mats: new Float32Array((NB + machine.count) * 16), hud: new Float32Array(3) }, c0 = solvePose(ex, prep, machine, 0.5, S0);   // one pose to measure the borders on
    items.forEach((it) => { it.obj.fib(FIB[it.obj.key].F, fib.subarray(it.v0 * 4, (it.v0 + it.n) * 4)); 
      if (!it.obj.rim) { const P = new Float32Array(it.n * 3), nr = new Float32Array(it.n * 3); it.obj.rim = rimOf(it.obj, P, nr, it.pose(c0, S0, P, nr).slice(3)); }
      for (let i = 0; i < it.n; i++) { mid[(it.v0 + i) * 2] = it.slot; mid[(it.v0 + i) * 2 + 1] = it.obj.rim[i]; }
      for (let i = 0; i < it.idx.length; i++) idx.push(it.v0 + it.idx[i]); });
    const geo = new THREE.BufferGeometry(); geo.setIndex(idx);
    geo.setAttribute('fib', new THREE.BufferAttribute(fib, 4)); geo.setAttribute('mid', new THREE.BufferAttribute(mid, 2));
    if (idx.length > nSkin) geo.addGroup(0, idx.length - nSkin, 0); if (nSkin) geo.addGroup(idx.length - nSkin, nSkin, 1);
    const mesh = new THREE.Mesh(geo, muscleMats); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = -2;   // after the skin, before other see-through things
    mesh.receiveShadow = true;   // they cast none: they hug the body, which already does
    scene.add(mesh);
    const probes = PROBES.concat(machine.probes(NB));   // points that tell how fast things move
    const joints = (s, out) => {
      const p = K.pose(s, prep), q = p.sides[1], L = p.legs && p.legs[1]; let n = 0;
      for (const v of [p.fr.o, q.G, q.E, q.W, p.head].concat(L ? [L.H, L.K, L.A] : [], Object.values(q.sc))) { out[n++] = v[0]; out[n++] = v[1]; out[n++] = v[2]; }
    };
    const track = new E.PoseTrack(THREE, { knots: E.knots(POSES, joints), mats: NB + machine.count, verts: n, items, hud: 3, probes, begin: (s, S) => solvePose(ex, prep, machine, s, S) });
    r = { key, keys, items, mesh, track, machine, probes }; rigs.set(key, r);
    if (rigs.size > RIGS_KEPT) { const old = rigs.values().next().value; rigs.delete(old.key); scene.remove(old.mesh); old.track.dispose(old.mesh.geometry); }
    return r;
  }

  /* Once the first picture is up, the machines and muscles of the other exercises are made in the browser's idle moments, one piece at a
     time, so that switching for the first time does not stall. */
  function warmUp() {
    const todo = []; let i = 0;
    Object.keys(D.exercises).forEach((k) => { todo.push(() => machineOf(k)); usedBy(D.exercises[k]).forEach((m) => todo.push(() => objsOf(m))); });
    const next = window.requestIdleCallback ? (f) => requestIdleCallback(f) : (f) => setTimeout(() => f(null), 80);
    next(function step(left) { do todo[i++](); while (i < todo.length && left && left.timeRemaining() > 5); if (i < todo.length) next(step); });
  }

  /* Puts the exercise on stage at s. Nothing here allocates memory, except for the modules that ask for the 'pose' event. */
  function applyPose(s) {
    const t = rig.track, g = rig.mesh.geometry; rig.s = s; t.seek(s); MUS.uMix.value = t.f;
    if (g.attributes.position !== t.a.pos) { g.setAttribute('position', t.a.pos); g.setAttribute('normal', t.a.nrm); }
    if (g.attributes.posB !== t.b.pos) { g.setAttribute('posB', t.b.pos); g.setAttribute('nrmB', t.b.nrm); }
    for (let i = 0; i < NB; i++) { t.mat(i, bones[i].matrix.elements); bones[i].matrixWorldNeedsUpdate = true; }
    LIVE.uTorso.value.copy(bones[0].matrix); LIVE.uTorsoInv.value.copy(bones[0].matrix).invert();
    rig.machine.pose(t, NB);
    for (let i = 0; i < rig.items.length; i++) t.anchor(i, rig.items[i].obj.anchor, rig.items[i].obj.normal);
    renderer.shadowMap.needsUpdate = true;
    if (rig.machine.live || HOOKS.pose.length) {
      const p = K.pose(s, prep);
      if (rig.machine.live) rig.machine.update(p, s * prep.travel);
      if (HOOKS.pose.length) run('pose', p, { '-1': sideCtx(p, -1), 1: sideCtx(p, 1) });
    }
  }

  /* ---------- colours ---------- */
  function paint() {
    const keys = rig.keys, U = MUS.uMus.value;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], L = LOOK[k], x = EX.muscles[k];
      L.length = 1; L.swell = L.phase = L.cue = L.focus = 0; L.alpha = 1; L.visible = true;
      if (TENDON_OF[k]) { L.color.copy(TENDON); L.emissive.setRGB(0, 0, 0); continue; }
      effortColor(x.tier, live[k], L.color);
      L.emissive.copy(L.color).multiplyScalar(k === state.hover ? 0.13 : k === state.selected ? 0.05 : 0);
      if (state.deep && (k === 'trapL' || k === 'trapM' || k === 'trapU')) { L.visible = false; L.alpha = 0; }
    }
    run('paint', live);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], L = LOOK[k], c = FIB[k], o = i * MUS_V4 * 4;
      U[o] = L.color.r; U[o + 1] = L.color.g; U[o + 2] = L.color.b; U[o + 3] = L.alpha;
      U[o + 4] = L.emissive.r; U[o + 5] = L.emissive.g; U[o + 6] = L.emissive.b; U[o + 7] = c.inscr || 0;
      U[o + 8] = c.tend[0] / L.length; U[o + 9] = c.tend[1] / L.length; U[o + 10] = 1 - (1 - c.tend[2]) / L.length; U[o + 11] = 1 - (1 - c.tend[3]) / L.length;   // the tendon keeps its length: the belly takes up the change
      U[o + 12] = live[TENDON_OF[k] || k]; U[o + 13] = L.focus; U[o + 14] = L.fx[0]; U[o + 15] = L.fx[1];
      U[o + 16] = L.length; U[o + 17] = L.phase; U[o + 18] = L.cue; U[o + 19] = L.swell;
    }
  }

  /* ---------- camera ---------- */
  let W = 1, H = 1, pxPerM = 500;   // pxPerM: pixels per metre at the figure
  /* yaw, pitch and zoom follow yawTo, pitchTo and zoomTo. Coming closer (zoom < 1) also moves the aim from the figure to FOCUS, the
     selected muscle, taken over the whole repetition so that the camera does not sway with it. */
  const FOCUS = new THREE.Vector3().copy(TARGET), focusTo = new THREE.Vector3(), ZOOM = [0.32, 1.35];
  let zoomSeen = state.zoomTo = state.zoom, refit = 1;   // refit: after a change of size, starts from the scale before it and goes to 1
  const clampZoom = (z) => Math.max(ZOOM[0], Math.min(ZOOM[1], z));
  const cameraMoving = () => Math.abs(state.yawTo - state.yaw) > 0.001 || Math.abs(state.pitchTo - state.pitch) > 0.001 || Math.abs(state.zoomTo - state.zoom) > 0.001 || refit !== 1;
  const approach = (dt, rate) => (CALM ? 1 : 1 - Math.exp(-dt * rate));   // share of the way covered in dt seconds
  function moveCamera(dt) {
    if (state.zoom !== zoomSeen) state.zoomTo = state.zoom;   // someone set it directly
    const e = approach(dt, drag && drag.moved ? 26 : 7);
    state.yaw += (state.yawTo - state.yaw) * e; state.pitch += (state.pitchTo - state.pitch) * e; state.zoom += (state.zoomTo - state.zoom) * approach(dt, 9);
    if (Math.abs(state.yawTo - state.yaw) < 0.001) state.yaw = state.yawTo;
    if (Math.abs(state.pitchTo - state.pitch) < 0.001) state.pitch = state.pitchTo;
    if (Math.abs(state.zoomTo - state.zoom) < 0.001) state.zoom = state.zoomTo;
    refit += (1 - refit) * approach(dt, 7); if (Math.abs(refit - 1) < 0.002) refit = 1;
    zoomSeen = state.zoom;
    aimAt(state.selected, focusTo);
    if (state.zoom >= 1 || focusTo.distanceToSquared(FOCUS) < 1e-6) FOCUS.copy(focusTo); else FOCUS.lerp(focusTo, approach(dt, 6));
  }
  function setCamera(yaw, pitch, aspect, zoom) {
    const th = Math.tan((camera.fov * Math.PI / 180) / 2);
    /* On portrait screens a long exercise (the row) is framed on the body, not the whole machine. */
    const vw = ((aspect < 0.8 || W < 560) && VIEW.narrow) || VIEW;
    TARGET.set(vw.target[0], vw.target[1], vw.target[2]);
    if (zoom < 1) TARGET.lerp(FOCUS, V.smooth((1 - zoom) / 0.45));
    const dist = Math.max(vw.fitH / th, vw.fitW / (th * aspect)) * zoom * refit;
    pxPerM = H * renderer.getPixelRatio() / (2 * dist * th);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    camera.position.set(TARGET.x + dist * Math.sin(yaw) * Math.cos(pitch), TARGET.y + dist * Math.sin(pitch), TARGET.z + dist * Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(TARGET); camera.updateMatrixWorld(true);
    /* The weight tower fades when the camera looks through it. VIEW.tower: the yaw it stands at, seen from the figure (0 in front, π behind). */
    const op = VIEW.noFade ? 1 : 1 - 0.9 * V.smooth((Math.cos(yaw - (VIEW.tower || 0)) - 0.1) / 0.5);
    for (let i = 0; i < fadeMats.length; i++) fade(fadeMats[i], op);
    for (let i = 0; i < ghosts.length; i++) fade(ghosts[i][0], 1 - ghosts[i][1](yaw));
  }
  function fade(m, op) {
    m.opacity = op; m.depthWrite = op > 0.6;
    if (m.skinning && !m.userData.soft) m.transparent = op < 1;   // drawn with the solid things when it is solid: the GPU skips what it hides
  }
  const frameBox = canvas.parentNode;   // on a phone it leaves room for the caption under it
  function resize() {
    const r = frameBox.getBoundingClientRect();
    W = Math.max(50, Math.round(r.width)); H = Math.max(50, Math.round(r.height));
    renderer.setSize(W, H, false);
    leaders.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  }

  /* ---------- labels ---------- */
  /* Where a label goes is decided for the whole repetition, not for the current pose: side of the picture, order and height come from the
     muscle's mean position over VIA solved poses. So while the figure moves the labels stay still and only the end of the leader follows
     the muscle. The plan is made again when the camera, the size or the selection change, and the labels glide to their new places. */
  const labelLayer = $('#labels'), leaders = $('#leaders');
  const SVGNS = 'http://www.w3.org/2000/svg', VIA = 5;
  const labels = {}; let labelList = [], labelsMoving = false, planned = false, viaReady = false, lastGlide = 0;
  function buildLabels() {
    labelLayer.textContent = ''; leaders.textContent = '';
    Object.keys(labels).forEach((k) => { delete labels[k]; });
    Object.keys(EX.muscles).forEach(addLabel); labelList = Object.keys(labels).map((k) => labels[k]);
    planned = viaReady = false; flesh = null;
  }
  function addLabel(k) {
    if (EX.muscles[k].tier < 1) return;
    const b = el('button', 'lab t' + EX.muscles[k].tier); b.type = 'button'; b.tabIndex = -1;   // the list of muscles is the way in with the keyboard
    const whole = D.muscles[k].name.split(' · ')[0], text = el('span', null, D.muscles[k].short); b.appendChild(text);
    b.addEventListener('click', () => select(k));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { state.hover = k; kick(); } });
    b.addEventListener('pointerleave', () => { if (state.hover === k) { state.hover = null; kick(); } });
    labelLayer.appendChild(b);
    const ln = document.createElementNS(SVGNS, 'line'); const dot = document.createElementNS(SVGNS, 'circle'); dot.setAttribute('r', '2.2');
    leaders.appendChild(ln); leaders.appendChild(dot);
    const at = (sd) => rig.items.findIndex((it) => it.obj === M[k][sd][0]);
    b.hidden = true; ln.style.display = dot.style.display = 'none';
    labels[k] = { k, b, text, ln, dot, whole, w: 0, show: false, on: false, x: EX.muscles[k], info: D.muscles[k], item: { '-1': at(-1), 1: at(1) },
      sd: 0, col: 0, want: false, away: 0, turned: false,  rank: 0, mx: 0, my: 0, px: new Float32Array(VIA), py: new Float32Array(VIA), ty: 0, ly: NaN, lx: NaN, nx: NaN, ny: NaN, nl: NaN };
  }
  document.fonts && document.fonts.ready && document.fonts.ready.then(() => { labelList.forEach((lb) => { lb.w = 0; lb.nx = NaN; }); planned = false; stale = true; kick(); });

  /* The poses the plan looks at: VIA of them once they are solved, until then the current one. Writes the anchor of item i at pose j. */
  const pv = new THREE.Vector3(), nv = new THREE.Vector3(), mean = new THREE.Vector3();
  const viaSample = (j) => rig.track.samples[Math.round(j * rig.track.N / (VIA - 1))];
  function anchorAt(i, j) {
    const S = viaReady && viaSample(j);
    if (S) { const A = S.anchors, o = i * 6; pv.set(A[o], A[o + 1], A[o + 2]); nv.set(A[o + 3], A[o + 4], A[o + 5]); }
    else { const a = rig.items[i].obj; pv.fromArray(a.anchor); nv.fromArray(a.normal); }
  }
  function facing(i) {   // how much the muscle looks at the camera, on average: 1 straight, 0 edge on
    let sum = 0;
    for (let j = 0; j < VIA; j++) { anchorAt(i, j); mean.copy(camera.position).sub(pv).normalize(); sum += nv.dot(mean); }
    return sum / VIA;
  }
  /* The body as rounded bars (a, b, radius), a little thinner than the real one, in each of the poses the plan looks at. A muscle behind them
     for much of the movement gets no label on that side: its dot would seem to name whatever is in front. */
  let flesh = null; const NEAR = 0.05;   // what lies this close to the muscle is its own limb
  function bars() {
    const out = [];
    for (let j = 0; j < VIA; j++) {
      const p = K.pose(0.5 - 0.5 * Math.cos(Math.PI * j / (VIA - 1)), prep), at = (v) => K.toWorld(p.fr, v), L = [[at([0.07, 0, 0]), at([0.08, 0.42, 0]), 0.085], [at([-0.07, 0, 0]), at([-0.08, 0.42, 0]), 0.085], [p.head, p.head, 0.08]];
      [1, -1].forEach((sd) => {
        const r = p.sides[sd], g = p.legs && p.legs[sd]; L.push([r.S, r.E, 0.035], [r.E, r.W, 0.028]);
        if (g) L.push([g.H, g.K, 0.06], [g.K, g.A, 0.04]);
      });
      out.push(L);
    }
    return out;
  }
  function behind(i) {
    if (!flesh) flesh = bars();
    const c = camera.position; let n = 0;
    for (let j = 0; j < VIA; j++) {
      anchorAt(i, j); const dx = pv.x - c.x, dy = pv.y - c.y, dz = pv.z - c.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz), far = 1 - NEAR / l, L = flesh[j], aa = l * l;
      for (let q = 0; q < L.length; q++) {   // closest points of the line of sight and the bar
        const a = L[q][0], b = L[q][1], r = L[q][2], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], wx = c.x - a[0], wy = c.y - a[1], wz = c.z - a[2];
        const ee = ex * ex + ey * ey + ez * ez, de = dx * ex + dy * ey + dz * ez, dw = dx * wx + dy * wy + dz * wz, ew = ex * wx + ey * wy + ez * wz, den = aa * ee - de * de;
        let v = ee ? Math.max(0, Math.min(1, den > 1e-9 ? (aa * ew - de * dw) / den : 0)) : 0, u = Math.max(0, Math.min(far, (de * v - dw) / aa));
        if (ee) v = Math.max(0, Math.min(1, (ew + de * u) / ee));
        const x = wx + dx * u - ex * v, y = wy + dy * u - ey * v, z = wz + dz * u - ez * v;
        if (u > 0 && u < far && x * x + y * y + z * z < r * r) { n++; break; }
      }
    }
    return n > 1;
  }
  function aimAt(k, out) {   // middle of a muscle over the repetition, on the side its label points to
    const lb = labels[k]; if (!lb) { out.copy(TARGET); return; }   // muscles that hardly work have no label: the figure stays the aim
    const i = lb.item[lb.sd || D.muscles[k].labelSide];
    out.set(0, 0, 0); for (let j = 0; j < VIA; j++) { anchorAt(i, j); out.add(pv); }
    out.multiplyScalar(1 / VIA); out.x *= 0.8;
  }
  /* Turns the figure just enough to show a muscle that is out of sight. */
  function reveal(k) {
    const lb = labels[k]; if (!lb || !rig || lb.x.see) return;   // activation.js takes the camera to `see`
    const fp = facing(lb.item[1]), fm = facing(lb.item[-1]); if (Math.max(fp, fm) > 0.3) return;
    let best = null, bd = 9;
    for (const sd of [1, -1]) {
      mean.set(0, 0, 0); for (let j = 0; j < VIA; j++) { anchorAt(lb.item[sd], j); mean.add(nv); }
      const d0 = Math.atan2(mean.x, mean.z) - state.yaw, d = Math.atan2(Math.sin(d0), Math.cos(d0)); if (Math.abs(d) < bd) { bd = Math.abs(d); best = d; }
    }
    state.yawTo = state.yaw + best - Math.sign(best) * Math.min(bd, 0.55); markView('');
  }

  const cols = { '-1': [], 1: [] }, byRank = (a, b) => b.rank - a.rank, byHeight = (a, b) => a.my - b.my;
  const cap = { top: 52, bottom: 40, gap: 24, pad: 12, most: 99 };
  function planLabels() {
    const small = W < 560, on = state.labels && !state.contact;
    cap.gap = small ? 22 : 24; cap.pad = small ? 8 : 12; cap.top = small ? 40 : 52; cap.bottom = small ? 12 : 44;
    cap.most = small ? 3 : Math.floor((H - cap.top - cap.bottom) / cap.gap);
    cols[-1].length = cols[1].length = 0;
    for (let i = 0; i < labelList.length; i++) {
      const lb = labelList[i], k = lb.k; let want = on && (!lb.x.quiet || k === state.selected) && !(lb.info.deep && !state.deep) && !((k === 'trapL' || k === 'trapM') && state.deep);
      if (want) {
        /* the side of the body facing the camera; when both are visible, the preferred one; the current one unless the other is clearly better */
        const pref = lb.x.labelSide || lb.info.labelSide, seen = (sd) => (behind(lb.item[sd]) ? -1 : facing(lb.item[sd]) + (lb.sd === sd ? 0.12 : 0)), fp = seen(pref), fo = seen(-pref);
        lb.sd = fp >= 0.36 || fp >= fo ? pref : -pref; lb.spare = Math.min(fp, fo) > 0.4;   // spare: the other side would do as well
        if (Math.max(fp, fo) < (lb.x.edge || (lb.want ? 0.26 : 0.24))) { want = false; lb.sd = 0; }
      }
      if (want) {
        locate(lb);
        if (lb.mx < 0 || lb.mx > W || lb.my < 16 || lb.my > H - 8) want = false;
      }
      if (want) {
        lb.rank = (k === state.selected ? 100 : 0) + lb.x.tier * 10 - i * 0.1;
        if (small && lb.x.tier < 2 && k !== state.selected) want = false;
      }
      lb.want = want; lb.turned = false;
    }
    for (let i = 0; i < labelList.length; i++) {
      const lb = labelList[i]; if (!lb.want) continue;
      if (small) for (let j = 0; j < labelList.length; j++) { const o = labelList[j]; if (o !== lb && o.want && o.whole === lb.whole && o.rank > lb.rank) { lb.want = false; break; } }   // one label per muscle, not per part
      if (lb.want) cols[lb.newCol].push(lb);
    }
    /* A limb that sweeps past the others makes leaders cross whatever the order. Such a label goes to the other side of the body, or
       waits: it comes back when the view changes, and the muscle can still be touched. */
    for (let tries = 0; tries < 10; tries++) {
      order(cols[-1], -1); order(cols[1], 1);
      const bad = tangled(cols[-1], -1) || tangled(cols[1], 1); if (!bad) break;
      const from = cols[bad.newCol]; from.splice(from.indexOf(bad), 1);
      if (bad.spare && !bad.turned) { bad.turned = true; bad.sd = -bad.sd; locate(bad); cols[bad.newCol].push(bad); } else { bad.want = false; bad.away = 1; }
    }
    settle(small);
  }
  /* Where the muscle is on the screen, in each pose and on average, and which column that belongs to: the half of the picture it is in and,
     near the middle, the half of the body. */
  function locate(lb) {
    let twin = 0; for (let j = 0; j < VIA; j++) { anchorAt(lb.item[-lb.sd], j); twin += (pv.project(camera).x * 0.5 + 0.5) * W / VIA; }
    lb.mx = lb.my = 0;
    for (let j = 0; j < VIA; j++) { anchorAt(lb.item[lb.sd], j); pv.project(camera); lb.mx += lb.px[j] = (pv.x * 0.5 + 0.5) * W; lb.my += lb.py[j] = (-pv.y * 0.5 + 0.5) * H; }
    lb.mx /= VIA; lb.my /= VIA; lb.newCol = lb.mx - W / 2 + (lb.mx - twin) / 2 + lb.col * W * 0.03 < 0 ? -1 : 1;
  }
  const columnX = (c) => (c < 0 ? cap.pad + 90 : W - cap.pad - 90);
  function tangled(arr, c) {   // the least important label whose leader crosses others too often
    let worst = null; const x = columnX(c);
    for (let i = 0; i < arr.length; i++) {
      let n = 0; const a = arr[i]; if (a.k === state.selected) continue;
      for (let j = 0; j < arr.length; j++) if (j !== i) n += crossings(x, a.ty, arr[j].ty, a, arr[j]);
      if (n > (a.away ? 0 : 1) && (!worst || n > worst.knots || (n === worst.knots && a.rank < worst.rank))) { a.knots = n; worst = a; }
    }
    return worst;
  }
  function order(arr, c) {
    arr.sort(byRank);
    while (arr.length > cap.most) arr.pop().want = false;
    arr.sort(byHeight); spread(arr);
    /* swap neighbours while that undoes more crossings than it makes */
    for (let pass = 0; pass < arr.length; pass++) {
      let better = false;
      for (let i = 0; i + 1 < arr.length; i++) {
        const a = arr[i], b = arr[i + 1], x = columnX(c);
        if (crossings(x, a.ty, b.ty, a, b) > crossings(x, b.ty, a.ty, a, b)) { arr[i] = b; arr[i + 1] = a; const y = a.ty; a.ty = b.ty; b.ty = y; better = true; }
      }
      if (!better) break; spread(arr);
    }
  }
  function settle(small) {   // puts the plan on the page
    for (let i = 0; i < labelList.length; i++) {
      const lb = labelList[i], k = lb.k, sel = k === state.selected; if (lb.want) lb.away = 0;
      const whole = small && !!lb.info.name.includes(' · ');
      if (lb.want !== lb.show) { lb.show = lb.want; lb.b.hidden = !lb.show; lb.ln.style.display = lb.dot.style.display = lb.show ? '' : 'none'; lb.ly = NaN; }
      if (lb.want && lb.newCol !== lb.col) { lb.col = lb.newCol; lb.ly = NaN; if (!CALM && planned && lb.b.animate) { lb.b.animate(FADE, 220); lb.ln.animate(FADE, 220); } }
      if (sel !== lb.on) { lb.on = sel; lb.b.classList.toggle('on', sel); lb.ln.classList.toggle('on', sel); lb.dot.classList.toggle('on', sel); }
      if (whole !== !!lb.asWhole) { lb.asWhole = whole; lb.text.textContent = whole ? lb.whole : lb.info.short; lb.w = 0; }
    }
    planned = true;
  }
  const FADE = [{ opacity: 0 }, { opacity: 1 }];
  /* Heights as close as possible to the muscles, keeping the order and the gap: labels that push each other form a block that sits at
     the mean of what its members want. */
  const blockAt = new Float32Array(32), blockN = new Int16Array(32);
  function spread(arr) {
    const g = cap.gap; let n = 0;
    for (let i = 0; i < arr.length; i++) {
      blockAt[n] = arr[i].my - 10; blockN[n] = 1; n++;   // blockAt: height of the first label of the block
      while (n > 1 && blockAt[n - 2] + blockN[n - 2] * g > blockAt[n - 1]) {
        const a = blockN[n - 2], b = blockN[n - 1]; blockAt[n - 2] = (blockAt[n - 2] * a + (blockAt[n - 1] - a * g) * b) / (a + b); blockN[n - 2] = a + b; n--;
      }
    }
    for (let b = 0, i = 0; b < n; b++) for (let j = 0; j < blockN[b]; j++, i++) arr[i].ty = blockAt[b] + j * g;
    let y = cap.top; for (let i = 0; i < arr.length; i++) { arr[i].ty = Math.max(y, arr[i].ty); y = arr[i].ty + g; }
    y = H - cap.bottom - 20; for (let i = arr.length - 1; i >= 0; i--) { arr[i].ty = Math.round(Math.min(y, arr[i].ty)); y = arr[i].ty - g; }
  }
  const side3 = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0;
  function crossings(x, ya, yb, a, b) {
    let n = 0; ya += 10; yb += 10;
    for (let j = 0; j < VIA; j++) {
      const ax = a.px[j], ay = a.py[j], bx = b.px[j], by = b.py[j];
      if (side3(x, ya, ax, ay, x, yb) !== side3(x, ya, ax, ay, bx, by) && side3(x, yb, bx, by, x, ya) !== side3(x, yb, bx, by, ax, ay)) n++;
    }
    return n;
  }
  /* Runs with every picture: no allocation, and the page is touched only where something changed. */
  const planKey = []; let planOld = false;
  const planSee = (i, v) => { if (planKey[i] !== v) { planKey[i] = v; planOld = true; } };
  function layoutLabels() {
    planOld = !planned;
    planSee(0, state.yaw); planSee(1, state.pitch); planSee(2, state.zoom); planSee(3, W); planSee(4, H); planSee(5, state.selected); planSee(6, state.deep); planSee(7, state.labels); planSee(8, state.contact);
    planSee(10, refit); planSee(9, state.zoom < 1 ? FOCUS.x + 3 * FOCUS.y + 7 * FOCUS.z : 0);
    if (!viaReady) { let all = true; for (let j = 0; j < VIA; j++) if (!viaSample(j)) all = false; if (all) { viaReady = true; planOld = true; } }
    if (planOld) planLabels();
    const now = performance.now(), e = CALM ? 1 : 1 - Math.exp(-Math.min(100, now - lastGlide) / 90); lastGlide = now; labelsMoving = false;
    for (let i = 0; i < labelList.length; i++) {
      const lb = labelList[i]; if (!lb.show) continue;
      if (lb.ly !== lb.ly || Math.abs(lb.ty - lb.ly) < 0.4) lb.ly = lb.ty; else { lb.ly += (lb.ty - lb.ly) * e; labelsMoving = true; }
      const a = rig.items[lb.item[lb.sd]].obj.anchor; pv.set(a[0], a[1], a[2]).project(camera);
      if (!lb.w) lb.w = lb.b.offsetWidth || 90;
      const nx = Math.round((pv.x * 0.5 + 0.5) * W * 2) / 2, ny = Math.round((-pv.y * 0.5 + 0.5) * H * 2) / 2, nl = Math.round(lb.ly * 2) / 2, lx = lb.col < 0 ? cap.pad : W - cap.pad - lb.w;
      const slid = lx !== lb.lx || nl !== lb.nl; if (!slid && nx === lb.nx && ny === lb.ny) continue;
      if (slid) { lb.b.style.transform = 'translate(' + lx + 'px,' + nl + 'px)'; lb.ln.setAttribute('x1', lb.col < 0 ? lx + lb.w : lx); lb.ln.setAttribute('y1', nl + 10); }
      lb.lx = lx; lb.nl = nl;
      if (nx !== lb.nx) { lb.nx = nx; lb.ln.setAttribute('x2', nx); lb.dot.setAttribute('cx', nx); }
      if (ny !== lb.ny) { lb.ny = ny; lb.ln.setAttribute('y2', ny); lb.dot.setAttribute('cy', ny); }
    }
  }

  /* ---------- interaction ---------- */
  /* One finger or the mouse turns the figure, and it keeps turning a little when let go; two fingers or the wheel come closer; a double tap
     goes to the muscle and back. On a touch screen a vertical swipe scrolls the page (touch-action: pan-y in the style sheet). */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  /* What can be touched: not what lies under another layer, nor what is on the far side of the body (the ray does not see the skin). */
  const pickable = (it) => {
    const k = it.obj.key, a = it.obj.anchor, n = it.obj.normal, c = camera.position;
    return LOOK[k].visible && !!EX.muscles[k] && (state.deep || !D.muscles[k].deep) && (c.x - a[0]) * n[0] + (c.y - a[1]) * n[1] + (c.z - a[2]) * n[2] > -0.35 * Math.hypot(c.x - a[0], c.y - a[1], c.z - a[2]);
  };
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const i = rig.track.pick(ray.ray.origin, ray.ray.direction, pickable);
    return i < 0 ? null : rig.items[i].obj.key;
  }
  let drag = null, lastHover = 0, pinch0 = 0, zoom0 = 1, tapT = 0, tapX = 0, tapY = 0; const pointers = new Map();
  const clampPitch = (p) => Math.max(-0.5, Math.min(1.1, p));
  const grab = (x, y, moved) => { drag = { x, y, px: x, py: y, t: performance.now(), vx: 0, vy: 0, yaw: state.yaw, pitch: state.pitch, moved }; };
  const spread2 = () => { const p = [...pointers.values()]; return Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) { grab(e.clientX, e.clientY, false); state.yawTo = state.yaw; state.pitchTo = state.pitch; }
    else if (pointers.size === 2) { pinch0 = spread2(); zoom0 = state.zoom; drag = null; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2 && pinch0) { state.zoomTo = state.zoom = clampZoom(zoom0 * pinch0 / Math.max(20, spread2())); return; }
    if (drag) {
      if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6 && (e.pointerType === 'mouse' || Math.abs(e.clientX - drag.x) >= Math.abs(e.clientY - drag.y))) { drag.moved = true; drag.x = e.clientX; drag.y = e.clientY; markView(''); tell('orbit'); }
      if (drag.moved) {
        const now = performance.now(), dt = Math.max(4, now - drag.t), f = Math.min(1, dt / 50);
        drag.vx += ((e.clientX - drag.px) / dt - drag.vx) * f; drag.vy += ((e.clientY - drag.py) / dt - drag.vy) * f; drag.px = e.clientX; drag.py = e.clientY; drag.t = now;
        const k = 0.008 * Math.min(1, 0.35 + 0.65 * state.zoom);   // finer when close
        state.yawTo = drag.yaw - (e.clientX - drag.x) * k; state.pitchTo = clampPitch(drag.pitch + (e.clientY - drag.y) * k * 0.75);
      }
    } else if (e.pointerType === 'mouse') {
      const now = performance.now();
      if (now - lastHover > 70) { lastHover = now; state.hover = pick(e); canvas.style.cursor = state.hover ? 'pointer' : 'grab'; }
    }
  });
  const endPointer = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size < 2) pinch0 = 0;
    if (pointers.size === 1) { const p = pointers.values().next().value; grab(p[0], p[1], true); return; }   // one finger of the pinch stays: it goes on turning
    if (drag && e.type === 'pointerup') {
      const now = performance.now();
      if (!drag.moved) {
        const k = pick(e), twice = now - tapT < 320 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 28;
        tapT = twice ? 0 : now; tapX = e.clientX; tapY = e.clientY;
        if (!twice) { if (k) select(k); else run('select', null); }   // the same muscle again, or a tap on nothing, ends the focus
        if (twice) state.zoomTo = state.zoomTo < 0.8 ? 1 : 0.5;
      } else if (!CALM && now - drag.t < 60) {   // thrown: aims ahead, and the easing of the camera slows it down
        state.yawTo -= Math.max(-0.9, Math.min(0.9, drag.vx * 1000 * 0.008 / 7)); state.pitchTo = clampPitch(state.pitchTo + drag.vy * 1000 * 0.006 / 7);
      }
    }
    drag = null;
  };
  canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => { state.hover = null; });
  canvas.addEventListener('wheel', (e) => {
    const root = document.documentElement; if (!e.ctrlKey && root.scrollHeight > root.clientHeight + 4) return;   // the wheel belongs to the page when the page scrolls
    e.preventDefault(); state.zoomTo = clampZoom(state.zoomTo * Math.exp(e.deltaY * (e.ctrlKey ? 0.008 : 0.0012)));
  }, { passive: false });
  document.addEventListener('atlas:select', (e) => { if (e.detail.from !== 'figure') reveal(e.detail.key); });

  /* ---------- loop ---------- */
  const hudPhase = $('#hud-phase'), hudSub = $('#hud-sub'), hudVals = [$('#hud-sh'), $('#hud-el'), $('#hud-lean')], hudShown = [NaN, NaN, NaN];
  let lastPhase = '', lastT = 0, lastTick = 0, lastDraw = 0, drawnS = -1, awake = false, onScreen = true, drawn = 0, sized = false, stale = true, glow = false, jsMs = 0;
  /* Drawing is the expensive part, so it happens only when the picture changes, and never while paused and still, scrolled away or in a
     hidden tab. While the exercise plays: up to 60 pictures a second where it moves fast enough for the eye to tell (more than STEP pixels
     since the last picture), 30 where it is slower, none where it holds still. Pacer goes down to 30 when the device does not keep up.
     Texts, bars, the scrubber and changes of colour never need more than 30. */
  const F60 = 1000 / 60, F30 = 1000 / 30, STEP = 3, pacer = new E.Pacer(); let lastRead = 0;
  /* What the picture depends on besides s. Compared one by one, so that no text is built per frame. */
  const seen = [], seenSig = []; let changed = false;
  const see = (i, v) => { if (seen[i] !== v) { seen[i] = v; changed = true; } };
  function viewChanged() {
    changed = stale; stale = false;
    see(0, state.yaw); see(1, state.pitch); see(2, state.zoom); see(3, state.selected); see(4, state.hover); see(5, state.labels); see(6, state.deep); see(7, W); see(8, H); see(9, FOCUS.x); see(10, FOCUS.y); see(11, FOCUS.z); see(12, refit);
    return changed;
  }
  function modulesChanged() { let c = false; for (let i = 0; i < HOOKS.sig.length; i++) { const v = HOOKS.sig[i](); if (v !== seenSig[i]) { seenSig[i] = v; c = true; } } return c; }
  function kick() { if (!awake && onScreen) { awake = true; lastT = performance.now(); lastTick = 0; requestAnimationFrame(frameTick); } }
  function frameTick(now) {
    if (!onScreen) { awake = false; return; }
    const camMoving = !!drag || pinch0 > 0 || cameraMoving();
    if (now - lastTick < (camMoving || pacer.fast ? F60 : F30) - 3) { requestAnimationFrame(frameTick); return; }
    const t0 = performance.now();
    if (lastTick) pacer.note(now, now - lastTick, jsMs);
    lastTick = now;
    const dt = Math.max(0, Math.min(0.1, (now - lastT) / 1000)); lastT = now;
    if (state.playing) state.t = (state.t + dt * state.speed / T_TOTAL) % 1;
    if (!sized) { sized = !!window.ResizeObserver; if (W !== Math.round(frameBox.clientWidth) || H !== Math.round(frameBox.clientHeight)) resize(); }

    if (state.contact) { renderContact(); awake = false; return; }

    const tl = K.timeline(state.t, TEMPO), s = tl.s, beat = now - lastDraw >= F30 - 3, k = state.playing ? 1 - Math.exp(-dt / 0.12) : 1;
    for (let i = 0; i < exKeys.length; i++) {
      const key = exKeys[i], was = Math.round(live[key] * 100); live[key] += (intensity(EX.muscles[key].profile, tl) - live[key]) * k;
      if (Math.round(live[key] * 100) !== was) glow = true;
    }
    if (tl.phase !== lastPhase) { lastPhase = tl.phase; hudPhase.textContent = EX.phases[tl.phase][0]; hudSub.textContent = EX.phases[tl.phase][1]; stage.dataset.phase = tl.phase; }

    run('frame', dt, tl);
    moveCamera(dt);

    /* the pose has moved: draw at once if paused (scrubbing) or if it shows, otherwise with the next beat */
    const off = Math.abs(s - drawnS), moved = off > 5e-5 || (off > 0 && (s === 0 || s === 1));
    let go = viewChanged() || (moved && (beat || !state.playing || rig.track.travel(drawnS, s) * pxPerM > STEP));
    if (now - lastRead >= F30 - 3) { lastRead = now; updateReadouts(); }   // its own clock: a beat never comes while the figure moves fast
    if (beat) { if (glow) go = true; if (modulesChanged()) go = true; }
    if (go) {
      if (s !== drawnS) { applyPose(s); drawnS = s; }
      lastDraw = now; glow = false; drawn++;
      paint();
      renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
      setCamera(state.yaw, state.pitch, W / H, state.zoom);
      renderer.render(scene, camera);
      layoutLabels(); run('draw', tl);
      if (drawn === 1) warmUp();
    }
    const t1 = performance.now(); jsMs = t1 - t0;
    if (labelsMoving) { glow = true; }
    if (state.playing || camMoving) rig.track.work(s, Math.max(t0 + 5, t1 + 1.5));   // spare time: solve the poses that come next
    else if (!go && beat && !glow) { awake = false; return; }   // nothing left to draw: sleep until something happens
    requestAnimationFrame(frameTick);
  }
  /* Numbers on the page. Written only when they change. */
  function updateReadouts() {
    const at = Math.round(state.t * 1000); if (state.playing && scrub.shown !== at) { scrub.shown = at; scrub.value = at; }
    for (let i = 0; i < exKeys.length; i++) {
      const r = rows[exKeys[i]], v = Math.round(live[exKeys[i]] * 100); if (r && r.shown !== v) { r.shown = v; r.fill.style.transform = 'scaleX(' + v / 100 + ')'; }
    }
    if (rig.track.a) for (let i = 0; i < 3; i++) { const v = Math.round(rig.track.hud(i)); if (v !== hudShown[i]) { hudShown[i] = v; hudVals[i].textContent = v + '°'; } }
  }

  /* Contact sheet (#contact): 4 moments × 2 views, to review the movement at a glance. */
  function renderContact() {
    const S = [0, 0.33, 0.66, 1], Y = EX.view.contact || [Math.PI, Math.PI / 2];
    renderer.setScissorTest(true); layoutLabels();
    const cw = W / 4, ch = H / 2;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const tl = { phase: 'con', u: S[c], s: S[c] };
      exKeys.forEach((key) => { live[key] = intensity(EX.muscles[key].profile, tl); });
      applyPose(S[c]); drawnS = -1; paint();
      renderer.setViewport(c * cw, (1 - r) * ch, cw, ch); renderer.setScissor(c * cw, (1 - r) * ch, cw, ch);
      setCamera(Y[r], 0.06, cw / ch, 1);
      renderer.render(scene, camera);
    }
  }

  scene.traverse((o) => { if (o.isMesh) { o.castShadow = !o.userData.noCast; o.receiveShadow = !o.userData.noSelfShadow; } });
  const night = matchMedia('(prefers-color-scheme: dark)'); if (night.addEventListener) night.addEventListener('change', dressStage);
  new MutationObserver(dressStage).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

  let exKeys = [];   // muscles of the exercise on stage
  stageExercise = function () {
    if (rig) rig.mesh.visible = rig.machine.group.visible = false;
    rig = rigOf(exKey); rig.mesh.visible = rig.machine.group.visible = true; exKeys = Object.keys(EX.muscles);
    applyView(EX.view); buildLabels(); lastPhase = ''; drawnS = -1; stale = true; scrub.value = Math.round(state.t * 1000);
    const hud = EX.hud || HUD_DEFAULT; ['#hud-l1', '#hud-l2', '#hud-l3'].forEach((q, i) => { $(q).textContent = hud[i][0]; });
    if (EX.view.yaw != null) { state.yaw = state.yawTo = EX.view.yaw; state.pitch = state.pitchTo = EX.view.pitch || 0.12; }
    canvas.setAttribute('aria-label', EX.aria);
    run('stage', EX);
  };
  GYM.dress(stage); stageExercise();
  window.addEventListener('hashchange', () => { state.contact = /^#contact/.test(location.hash); });
  resize();
  ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'click', 'input', 'keydown'].forEach((ev) => document.addEventListener(ev, kick, { passive: true }));
  ['hashchange', 'resize', 'focus'].forEach((ev) => window.addEventListener(ev, kick));
  document.addEventListener('visibilitychange', kick);
  canvas.addEventListener('pointerleave', kick);
  if (window.IntersectionObserver) new IntersectionObserver((en) => { onScreen = en[en.length - 1].isIntersecting; kick(); }).observe(stage);
  if (window.ResizeObserver) new ResizeObserver(() => { sized = false; kick(); }).observe(frameBox);
  /* After the browser takes the GPU away and gives it back, three.js uploads everything again except the environment, which was drawn there. */
  canvas.addEventListener('webglcontextrestored', () => { buildEnvironment(); drawnS = -1; stale = true; kick(); });
  kick();
  window.ATLAS = {
    K, D, V, THREE, state, scene, camera, renderer, stage, canvas, live, select, setExercise, kick, el, $,
    muscles: M, look: LOOK, bones, bodyMesh, hands, machines, joints: MJ, boneIndex: SI, sideCtx, tendonOf: TENDON_OF, breath: LIVE.uBreath.value, pacer,
    get EX() { return EX; }, get key() { return exKey; }, get prep() { return prep; }, get size() { return [W, H]; }, get rig() { return rig; },
    redraw: () => { drawnS = -1; stale = true; kick(); },
    on: (name, fn) => { HOOKS[name].push(fn); if (name === 'stage') fn(EX); drawnS = -1; stale = true; kick(); }
  };
  Object.assign(UI, { turnTo, zoomTo: (z) => { state.zoomTo = clampZoom(z); kick(); }, resizeNow: () => {
    const was = pxPerM; resize(); setCamera(state.yaw, state.pitch, W / H, state.zoom); if (!CALM) refit *= pxPerM / was;
    stale = true; lastTick = 0; kick();
  } });
  window.__atlas = { state, K, renderer, scene, camera, select, setExercise, kick, drawn: () => drawn, objs: allObjs, bones, applyPose, exact: solvePose, bench: (n) => {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { applyPose(i / n); paint(); renderer.render(scene, camera); layoutLabels(); }
    drawnS = -1; return (performance.now() - t0) / n;
  } };
})();
