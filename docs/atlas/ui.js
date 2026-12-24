/* Atlas Muscular — interface: index of exercises, chart of the repetition, tabs, phone layout, keyboard.

   Loaded after app.js. It talks to it through window.ATLAS_UI (always there) and window.ATLAS (only with 3D), and to the page through the
   ids in atlas-muscular.html. Nothing here runs per frame except tick(), which writes to the page only what changed. */
(function () {
  'use strict';
  const UI = window.ATLAS_UI, A = window.ATLAS; if (!UI) return;
  const { D, state, el, $, CALM } = UI, KEYS = Object.keys(D.exercises), on = (t, ev, fn, o) => t.addEventListener(ev, fn, o);
  const main = $('#main'), app = $('#app'), stage = $('#stage'), phone = matchMedia('(max-width: 900px), (max-width: 1000px) and (max-height: 500px)'), mouse = matchMedia('(hover: hover)').matches;
  const secs = (x) => x.toFixed(1).replace('.', ',');
  const whole = (k) => D.muscles[k].name.split(' · ')[0].replace(/ \(.*\)/, '');   // 'Dorsal ancho · fibras lumbares' → 'Dorsal ancho'
  const kick = () => A && A.kick();

  /* ---------- index of exercises ---------- */
  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const index = $('#index'), query = $('#ix-q'), list = $('#ix-list'), rowsOf = () => [...list.querySelectorAll('.ix-row')];
  const uniq = (ex, tier) => [...new Set(Object.keys(ex.muscles).filter((m) => ex.muscles[m].tier === tier).map(whole))];
  /* Every word must be found in the name, variant or area, or in a muscle that works in the exercise. */
  function match(ex, words) {
    const text = plain([ex.name, ex.variant, ex.area].join(' ')), hits = [];
    const all = words.every((w) => {
      const m = Object.keys(ex.muscles).filter((k) => ex.muscles[k].tier > 0 && plain(D.muscles[k].name + ' ' + D.muscles[k].latin).includes(w)); m.forEach((k) => hits.push(k));
      return m.length || text.includes(w);
    });
    return all && { best: Math.max(0, ...hits.map((k) => ex.muscles[k].tier)), hits };
  }
  function fillIndex() {
    const words = plain(query.value).split(/\s+/).filter(Boolean), areas = new Map(); list.textContent = '';
    KEYS.forEach((k) => { const ex = D.exercises[k], m = match(ex, words); if (m) { if (!areas.has(ex.area)) areas.set(ex.area, []); areas.get(ex.area).push([k, ex, m]); } });
    areas.forEach((items, area) => {
      const box = el('section', 'ix-area'), h = el('h2', null, area); h.appendChild(el('span', null, items.length)); box.appendChild(h);
      if (words.length) items.sort((a, b) => b[2].best - a[2].best);
      items.forEach(([k, ex, m]) => {
        const b = el('button', 'ix-row'), t = el('b', null, ex.name); b.type = 'button'; t.appendChild(el('span', null, ex.variant)); b.appendChild(t);
        const mus = el('span', 'ix-mus'), seen = {};
        const show = m.hits.length ? m.hits.map((x) => [whole(x), ex.muscles[x].tier]).sort((a, c) => c[1] - a[1]) : uniq(ex, 3).map((n) => [n, 3]);
        show.forEach(([n, tier]) => { if (seen[n]) return; seen[n] = true; const s = el('span'); s.appendChild(el('i', 'swatch t' + tier)); s.appendChild(document.createTextNode(n + (m.hits.length ? ', ' + D.tiers[tier].label.toLowerCase() : ''))); mus.appendChild(s); });
        b.appendChild(mus); if (k === UI.key) b.setAttribute('aria-current', 'true');
        on(b, 'click', () => { index.close(); go(k); });
        box.appendChild(b);
      });
      list.appendChild(box);
    });
    if (!areas.size) list.appendChild(el('p', 'ix-none', 'Ningún ejercicio coincide. Prueba con el nombre de un músculo, por ejemplo «glúteo».'));
  }
  function openIndex() {
    if (index.open) return; query.value = ''; fillIndex(); closeOpts(); index.showModal();
    const cur = list.querySelector('[aria-current]'); if (cur) cur.scrollIntoView({ block: 'nearest' });
    (phone.matches && cur ? cur : query).focus({ preventScroll: true });   // on a phone the keyboard would cover the list
  }
  on($('#ex-open'), 'click', openIndex); on($('#ix-close'), 'click', () => index.close());
  on(index, 'click', (e) => { if (e.target === index) index.close(); });
  on(query, 'input', fillIndex);
  on(index, 'keydown', (e) => {
    const r = rowsOf(), i = r.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); (r[i + 1] || r[0] || query).focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? r[i - 1] : query).focus(); }
    else if (e.key === 'Enter' && document.activeElement === query && r[0]) { e.preventDefault(); r[0].click(); }
    e.stopPropagation();
  });

  function go(key) { if (key !== UI.key) UI.setExercise(key); }
  const step = (n) => go(KEYS[(KEYS.indexOf(UI.key) + n + KEYS.length) % KEYS.length]);
  ['#ex-prev', '#dk-prev'].forEach((q) => on($(q), 'click', () => step(-1)));
  ['#ex-next', '#dk-next'].forEach((q) => on($(q), 'click', () => step(1)));

  /* ---------- chart of the repetition ---------- */
  /* The effort of the main muscles over one repetition, one lane each, on the same time axis as the phases. It is read once per exercise
     from the model app.js uses to colour the figure (UI.effortAt), with the same smoothing. When there are more muscles than lanes, those
     whose curves coincide share one. */
  const plot = $('#plot'), curves = $('#curves'), lanesBox = $('#lanes'), head = $('#playhead'), N = 180, SVG = 'http://www.w3.org/2000/svg';
  const segs = UI.PHASES.map((p) => $('#seg-' + p)), bands = [...$('#bands').children], mbands = [...$('#mbands').children], miniName = $('#mini-name');
  let effort = {}, groups = [], lanes = [], plotW = 0, plotH = 0, miniW = 0;
  function sample() {
    const T = UI.period, a = 1 - Math.exp(-(T / N) / 0.12); effort = {};
    Object.keys(UI.EX.muscles).forEach((k) => {
      if (!UI.EX.muscles[k].tier) return;
      const raw = [], y = new Float32Array(N + 1); for (let i = 0; i < N; i++) raw.push(UI.effortAt(k, i / N));
      let v = raw[N - 1]; for (let i = 0; i < 2 * N; i++) { v += (raw[i % N] - v) * a; y[i % N] = v; } y[N] = y[0];
      effort[k] = y;
    });
    const order = Object.keys(effort).sort((p, q) => UI.EX.muscles[q].tier - UI.EX.muscles[p].tier), most = phone.matches ? 4 : 5;
    const strong = order.filter((k) => UI.EX.muscles[k].tier > 1), few = strong.length <= most;
    const alike = (p, q) => { for (let i = 0; i <= N; i++) if (Math.abs(p[i] - q[i]) > 0.035) return false; return true; };
    groups = [];
    order.forEach((k) => {
      const tier = UI.EX.muscles[k].tier, g = groups.find((x) => x.tier === tier && (!(few && tier > 1) || whole(x.keys[0]) === whole(k)) && alike(effort[x.keys[0]], effort[k]));
      if (g) g.keys.push(k); else groups.push({ tier, keys: [k] });
    });
    const main2 = groups.filter((g) => g.tier > 1).length; groups.most = Math.max(Math.min(main2, most), Math.min(3, groups.length));
  }
  function drawLanes() {
    const shown = groups.slice(0, groups.most), sel = groups.find((g) => g.keys.includes(state.selected));
    if (sel && !shown.includes(sel)) shown[shown.length - 1] = sel;   // the chosen muscle always has a lane
    const held = [...lanesBox.children].indexOf(document.activeElement);
    lanesBox.textContent = ''; curves.textContent = ''; head.textContent = '';
    lanes = shown.map((g) => {
      const isSel = g === sel, key = isSel ? state.selected : g.keys[0], y = effort[key], names = [...new Set([key].concat(g.keys).map(whole))], cls = ' t' + g.tier + (isSel ? ' on' : '');
      const b = el('button', 'lane' + cls); b.type = 'button'; b.appendChild(el('span', null, phone.matches && names[0].length > 16 ? D.muscles[key].short : names[0])); if (names.length > 1) b.appendChild(el('em', null, '+' + (names.length - 1)));
      b.title = names.join(', '); b.setAttribute('aria-label', names.join(', ')); b.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      on(b, 'click', () => UI.select(isSel ? g.keys[(g.keys.indexOf(key) + 1) % g.keys.length] : key, 'chart'));   // again: the next muscle that shares the lane
      if (mouse) { on(b, 'pointerenter', () => { state.hover = key; kick(); }); on(b, 'pointerleave', () => { state.hover = null; kick(); }); }
      lanesBox.appendChild(b);
      const svg = document.createElementNS(SVG, 'svg'), area = document.createElementNS(SVG, 'path'), line = document.createElementNS(SVG, 'path');
      svg.setAttribute('viewBox', '0 0 ' + N + ' 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', cls.trim());
      let d = ''; for (let i = 0; i <= N; i++) d += (i ? 'L' : 'M') + i + ' ' + (100 - 88 * y[i]).toFixed(1);
      line.setAttribute('d', d); line.setAttribute('class', 'line'); area.setAttribute('d', d + 'L' + N + ' 100L0 100Z'); area.setAttribute('class', 'area');
      svg.append(area, line); curves.appendChild(svg);
      const dot = el('i', 't' + g.tier); head.appendChild(dot);
      return { y, dot, at: NaN };
    });
    if (held >= 0 && lanesBox.children[held]) lanesBox.children[held].focus();
    shownX = shownMini = NaN;
  }
  function drawPhases() {
    const T = UI.tempo;
    UI.PHASES.forEach((p, i) => {
      const s = segs[i]; s.textContent = ''; s.appendChild(el('b', null, UI.EX.segs[i])); s.appendChild(el('i', null, secs(T[p]) + ' s'));
      s.setAttribute('aria-label', UI.EX.segs[i] + ', ' + secs(T[p]) + ' segundos'); s.title = UI.EX.phases[p][0] + ': ' + UI.EX.phases[p][1];
      s.style.flexGrow = bands[i].style.flexGrow = mbands[i].style.flexGrow = T[p];
    });
    $('#period').textContent = secs(UI.period);
  }
  function measure() {
    const r = plot.getBoundingClientRect(); plotW = r.width; plotH = r.height; miniW = $('#mini').clientWidth; shownX = shownMini = NaN;
    segs.forEach((s) => { s.className = ''; }); const need = segs.map((s) => [s.clientWidth, s.children[0].offsetWidth + 8, s.children[1].offsetWidth + 7]);
    segs.forEach((s, i) => { const [w, a, b] = need[i]; s.className = w < a ? 'tiny' : w < a + b ? 'tight' : ''; });
    seen = -1; kick();
  }
  UI.PHASES.forEach((p, i) => on(segs[i], 'click', () => {
    let t = 0; for (let j = 0; j < i; j++) t += UI.tempo[UI.PHASES[j]];
    UI.seekTo((t + 0.02) / UI.period); say(); kick();
  }));

  /* The playhead. Runs with every tick of the loop, also while the picture holds still. */
  const clock = $('#clock'), miniAt = $('#mini-at'), near = $('#btn-near'); let shownX = NaN, shownMini = NaN, shownS = -1, phase = '', seen = -1, isNear = null;
  function tick(dt, tl) {
    if (tl && tl.phase !== phase) { phase = tl.phase; main.dataset.phase = phase; miniName.textContent = UI.EX.segs[UI.PHASES.indexOf(phase)]; }
    const close = state.zoomTo < 0.8; if (close !== isNear) { isNear = close; near.setAttribute('aria-pressed', close ? 'true' : 'false'); $('#near-text').textContent = close ? 'Alejar' : 'Acercar'; }
    if (state.t === seen) return; seen = state.t;
    const s = Math.floor(seen * UI.period * 10); if (s !== shownS) { shownS = s; clock.textContent = secs(s / 10); }
    if (miniW) { const m = Math.round(seen * miniW); if (m !== shownMini) { shownMini = m; miniAt.style.transform = 'translateX(' + m + 'px)'; } }
    const x = Math.round(seen * plotW); if (x === shownX) return; shownX = x;
    head.style.transform = 'translateX(' + x + 'px)';
    const f = seen * N, i = Math.min(N - 1, Math.floor(f)), h = plotH / lanes.length;
    for (let j = 0; j < lanes.length; j++) {
      const L = lanes[j], v = L.y[i] + (L.y[i + 1] - L.y[i]) * (f - i), y = Math.round(h * (j + 1 - 0.88 * v));
      if (y !== L.at) { L.at = y; L.dot.style.transform = 'translateY(' + y + 'px)'; }
    }
  }
  function scrubOn(box, scrolls) {
    let id = null, x0 = 0, y0 = 0, held = false; const to = (e) => { const r = box.getBoundingClientRect(); UI.seekTo((e.clientX - r.left) / r.width); kick(); };
    on(box, 'pointerdown', (e) => { if (e.button) return; id = e.pointerId; box.setPointerCapture(id); x0 = e.clientX; y0 = e.clientY; held = !(scrolls && e.pointerType === 'touch'); if (held) to(e); });
    on(box, 'pointermove', (e) => {
      if (e.pointerId !== id) return;
      if (!held) { const dx = Math.abs(e.clientX - x0); held = dx > 6 && dx > Math.abs(e.clientY - y0); }   // a vertical swipe is for the page
      if (held) to(e);
    });
    on(box, 'pointerup', (e) => { if (e.pointerId !== id) return; if (!held && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) to(e); id = null; say(); });
    on(box, 'pointercancel', (e) => { if (e.pointerId === id) id = null; });
  }
  scrubOn(plot, true); scrubOn($('#mini'));
  const scrub = $('#scrub');
  function say() { const t = state.t, p = UI.K.timeline(t, UI.tempo).phase; scrub.setAttribute('aria-valuetext', UI.EX.segs[UI.PHASES.indexOf(p)] + ', ' + secs(t * UI.period) + ' segundos de ' + secs(UI.period)); }

  on(scrub, 'input', say); on(document, 'atlas:playing', say); on(document, 'atlas:exercise', say); say();

  /* ---------- card ---------- */
  const tabs = [...document.querySelectorAll('#tabs [role=tab]')], panel = $('#panel');
  function openTab(t, focus) {
    if (t.getAttribute('aria-selected') === 'true') return;
    tabs.forEach((x) => { const me = x === t; x.setAttribute('aria-selected', me ? 'true' : 'false'); x.tabIndex = me ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !me; });
    if (focus) t.focus({ preventScroll: true });
    /* start reading at the top of the new page of the card, if the previous one was already scrolled */
    const top = $('.exhead').offsetHeight;
    if (!phone.matches) { if (panel.scrollTop > top) panel.scrollTop = top; }
    else { const y = panel.getBoundingClientRect().top + scrollY + top - stickTop() - smallH(); if (scrollY > y) scrollTo(0, y); }
  }
  tabs.forEach((t, i) => { on(t, 'click', () => openTab(t)); on(t, 'keydown', (e) => { const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (n && !e.shiftKey) { e.stopPropagation(); e.preventDefault(); openTab(tabs[(i + n + tabs.length) % tabs.length], true); kick(); } }); });
  function showRow() {   // brings the chosen muscle into view inside the card, without moving the page
    const b = $('#row-' + state.selected); if (!b || phone.matches) return;
    const p = panel.getBoundingClientRect(), r = b.getBoundingClientRect(), d = $('#detail').getBoundingClientRect(), top = p.top + 44;
    if (r.top < top || d.bottom > p.bottom) panel.scrollTo({ top: panel.scrollTop + Math.min(r.top - top - 34, Math.max(0, d.bottom - p.bottom + 16)), behavior: CALM ? 'auto' : 'smooth' });
  }
  if (mouse) on($('#muscle-list'), 'pointerover', (e) => { const r = e.target.closest('.mrow'), k = r ? r.dataset.key : null; if (state.hover !== k) { state.hover = k; kick(); } });
  if (mouse) on($('#muscle-list'), 'pointerleave', () => { state.hover = null; kick(); });
  on(document, 'atlas:select', (e) => {
    if (Object.keys(effort).length) drawLanes(); seen = -1;
    if (e.detail.from !== 'list') { openTab(tabs[0]); showRow(); }
  });
  on(document, 'atlas:orbit', () => $('#hint').classList.add('done'), { once: true });
  on(near, 'click', () => { UI.zoomTo && UI.zoomTo(state.zoomTo < 0.8 ? 1 : 0.5); });

  /* ---------- phone: options, sticky stage ---------- */
  const opts = $('#opts'), optsBtn = $('#dk-opts');
  function closeOpts() { opts.classList.remove('open'); optsBtn.setAttribute('aria-expanded', 'false'); }
  on(optsBtn, 'click', () => optsBtn.setAttribute('aria-expanded', opts.classList.toggle('open') ? 'true' : 'false'));
  on(document, 'pointerdown', (e) => { if (opts.classList.contains('open') && !e.target.closest('#opts, .dock')) closeOpts(); });

  /* The stage sticks under the header. As the card slides over its lower part the figure rises to stay centred in what is left; when only
     the small size is left, the stage takes that size, once, and the camera eases to the new framing. */
  const box = $('#stagebox'), layers = $('#layers'); let compact = false, lift = 0, sticks = false;
  const stickTop = () => $('.picker').offsetHeight, px = (v) => { const p = el('div'); p.style.cssText = 'position:absolute;visibility:hidden;height:var(' + v + ')'; app.appendChild(p); const h = p.offsetHeight; p.remove(); return h; };
  let small = 0, full = 0, start = 0, under = 0;   // under: height of the caption, below the picture
  const smallH = () => small;
  function sizes() {
    sticks = getComputedStyle(box).position === 'sticky'; small = sticks ? px('--small') : 0; full = box.offsetHeight; start = main.getBoundingClientRect().top + scrollY - stickTop();
    if (!compact) under = stage.clientHeight - layers.clientHeight; follow(); measure();
  }
  function follow() {
    const d = sticks ? Math.max(0, scrollY - start) : 0, want = sticks && d >= full - small - (compact ? 6 : 0);
    if (want !== compact) { compact = want; app.classList.toggle('compact', want); if (UI.resizeNow) { setLift(want ? 0 : Math.max(0, d - under)); UI.resizeNow(); } }
    setLift(compact ? 0 : Math.max(0, Math.min(d, full - small) - under));
  }
  function setLift(d) { const y = -Math.round(d / 2); if (y !== lift) { lift = y; layers.style.transform = y ? 'translateY(' + y + 'px)' : ''; } }
  on(window, 'scroll', follow, { passive: true });

  /* ---------- keyboard ---------- */
  const VIEW_KEYS = ['back', 'q', 'side', 'front'];
  on(document, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || index.open) return;
    const t = e.target, typing = t.matches && t.matches('input:not(#scrub), textarea, select, [contenteditable]'), n = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (typing) return;
    if (n) {
      e.preventDefault();
      if (e.shiftKey || (t.closest && t.closest('.picker'))) step(n); else { UI.seekTo((state.t + n / 60 + 1) % 1); say(); }
    } else if (e.key === ' ') { if (t.matches && t.matches('button, a, summary')) return; e.preventDefault(); UI.setPlaying(!state.playing); }
    else if (e.key === '/') { e.preventDefault(); openIndex(); }
    else if (e.key === '+' || e.key === '=') UI.zoomTo && UI.zoomTo(state.zoomTo / 1.25);
    else if (e.key === '-') UI.zoomTo && UI.zoomTo(state.zoomTo * 1.25);
    else if (e.key === '0') UI.zoomTo && UI.zoomTo(1);
    else if (VIEW_KEYS[+e.key - 1]) UI.setView(VIEW_KEYS[+e.key - 1]);
    else if (e.key === 'Escape') closeOpts();
  });

  /* ---------- an exercise arrives ---------- */
  function arrive() {
    const ex = UI.EX;
    $('#pk-area').textContent = ex.area; $('#pk-name').textContent = ex.name; $('#pk-var').textContent = ex.variant;
    $('#pk-count').textContent = (KEYS.indexOf(UI.key) + 1) + '/' + KEYS.length; document.title = ex.name + ' · Atlas Muscular';
    phase = ''; sample(); drawPhases(); drawLanes(); measure();
  }
  on(document, 'atlas:exercise', () => {
    arrive(); $('.panel').scrollTop = 0;
    if (phone.matches && compact) scrollTo(0, 0);
  });
  arrive(); sizes();
  if (window.ResizeObserver) new ResizeObserver(sizes).observe(plot);
  on(window, 'resize', sizes);
  on(phone, 'change', () => { closeOpts(); arrive(); sizes(); });
  document.fonts && document.fonts.ready && document.fonts.ready.then(sizes);

  if (!A) { main.classList.add('nogl'); return; }
  let first = true;
  A.on('stage', () => {
    if (first) { first = false; return; }
    /* the camera settles on the new exercise instead of cutting to it */
    state.zoomTo = 1; UI.setView('q'); state.pitch = state.pitchTo;
    if (CALM) { state.yaw = state.yawTo; return; }
    state.yaw = state.yawTo + 0.3; state.zoom = 1; layers.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 340, easing: 'ease-out' });
  });
  A.on('frame', tick);
})();
