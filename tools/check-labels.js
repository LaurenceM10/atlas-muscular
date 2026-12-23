/* Checks the labels of the exercise on stage over a repetition, from several sides. Runs in the page:
   node tools/shoot.mjs --ex all [--mobile] --eval "$(cat tools/check-labels.js)"
   Per view: labels shown, pairs that overlap, crossings of leaders (mean per pose), labels that changed side, and pixels the labels moved
   while the figure did the repetition. */
(async () => {
  const A = window.__atlas, st = A.state, out = {}, next = () => new Promise((r) => requestAnimationFrame(r));
  const read = () => {
    const L = [...document.querySelectorAll('#labels > *')], N = [...document.querySelectorAll('#leaders line')], v = [];
    L.forEach((b, i) => { if (b.hidden) return; const m = b.style.transform.match(/-?[\d.]+/g).map(Number), g = (a) => +N[i].getAttribute(a); v.push({ n: b.textContent, x: m[0], y: m[1], w: b.offsetWidth, l: [g('x1'), g('y1'), g('x2'), g('y2')] }); });
    return v;
  };
  const cw = (a, b, c, d, e, f) => (c - a) * (f - b) - (d - b) * (e - a) > 0;
  const cross = (p, q) => cw(...p, q[0], q[1]) !== cw(...p, q[2], q[3]) && cw(...q, p[0], p[1]) !== cw(...q, p[2], p[3]);
  st.playing = false;
  for (const yaw of [st.yawTo, Math.PI, Math.PI / 2, 0, -2]) {
    st.yaw = st.yawTo = yaw; let over = 0, x = 0, sides = 0, moved = 0, was = null, n = 0; const T = 12;
    for (let w = 0; w < 50; w++) { st.t = (w % 12) / 12; A.kick(); await next(); }   // lets every pose be solved and the labels settle
    for (let t = 0; t < T; t++) {
      st.t = t / T; A.kick(); await next(); await next(); await next();
      const v = read(); n = v.length;
      for (let i = 0; i < v.length; i++) for (let j = 0; j < i; j++) { const a = v[i], b = v[j]; if (Math.abs(a.y - b.y) < 20 && a.x < b.x + b.w && b.x < a.x + a.w) over++; if (cross(a.l, b.l)) x++; }
      if (was) v.forEach((a) => { const b = was.find((q) => q.n === a.n); if (!b) sides++; else { if (Math.abs(a.x - b.x) > 40) sides++; moved = Math.max(moved, Math.abs(a.y - b.y)); } });
      was = v;
    }
    out[yaw.toFixed(1)] = [n, 'over ' + over, 'cross ' + (x / T).toFixed(1), 'sides ' + sides, 'moved ' + moved.toFixed(0)].join(', ');
  }
  return out;
})()
