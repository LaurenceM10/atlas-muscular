/* Atlas Muscular — the hands (no rendering; runs in Node too).
   The body mesh comes with real hands, in an open resting pose. Here they are given an invisible skeleton (three bones per finger), posed
   once per grip and handed back as rest-pose vertices of the body: they keep the bone weights of the skin, so the wrist has no seam and the
   hands are drawn with the body.

   Hand space, in metres, the same numbers for both sides: x toward the thumb, y from the wrist to the knuckles, z out of the palm. Origin at
   the wrist joint. The centre of whatever is held is at BAR and runs along x. */
(function (root) {
  'use strict';
  const V = root.KIN.v, { add, sub, mul, dot, cross, len, norm, smooth, clamp01 } = V, D2R = Math.PI / 180;
  const BAR = [0, 0.068, 0.006];   // must match `wrist` in sideCtx (app.js)

  /* What each grip looks like. bar: radius of what is held. ext: how far the wrist is bent back (degrees). palm: length of the palm against
     the model's, which is long for its width. */
  const GRIPS = {
    bar: { bar: 0.0145, ext: 19, palm: 0.76, thumb: [[0.043, 0.038, 0.018], [0.036, 0.058, 0.042], [0.016, 0.077, 0.045]] },
    handle: { bar: 0.016, ext: 20, palm: 0.76, thumb: [[0.043, 0.036, 0.018], [0.036, 0.056, 0.044], [0.016, 0.076, 0.048]] },
    /* hanging at the side: each finger a little more bent than the one before. [knuckle, middle joint, end joint], degrees from the palm's plane */
    loose: { ext: -4, palm: 0.88, curl: [[14, 38, 54], [21, 49, 66], [26, 56, 74], [29, 58, 78]], thumb: [[0.043, 0.055, 0.026], [0.050, 0.083, 0.038], [0.045, 0.107, 0.048]] }
  };
  const PAD = [0.0075, 0.0062, 0.0056];   // from the middle of each finger bone to the skin that presses on the bar

  const shape = (p, k) => {   // shortens the palm between the wrist and the knuckles
    const y = p[1], a = 0.022, b = 0.118, k2 = 0.95;
    const y2 = y <= a ? y : y <= b ? a + (y - a) * k : a + (b - a) * k + (y - b) * k2, e = 1 - 0.06 * smooth((y - a) / 0.05);
    return [p[0] * e, y2, p[2] * e];
  };

  /* ---- quaternions [x, y, z, w] ---- */
  const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const qrot = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, mul(t, q[3])), cross(q, t)); };
  const qaxis = (ax, ang) => { const s = Math.sin(ang / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)]; };
  const qbasis = (x, y, z) => {   // columns → quaternion
    const tr = x[0] + y[1] + z[2]; let q;
    if (tr > 0) { const s = 2 * Math.sqrt(tr + 1); q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
    else if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    else if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    else { const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
    return q;
  };
  /* turns direction d0 with bending axis a0 into d1 with axis a1 */
  const qframe = (d0, a0, d1, a1) => {
    const f = (d, a) => { const x = norm(sub(a, mul(d, dot(a, d)))); return qbasis(x, d, cross(x, d)); }, q0 = f(d0, a0), q1 = f(d1, a1);
    return qmul(q1, [-q0[0], -q0[1], -q0[2], q0[3]]);
  };

  function make(AB) {
    const J = AB.meta.joints, seg = AB.meta.segs, un = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
    const P = un(AB.pos, Float32Array), SI = un(AB.skinIndex, Uint8Array), SW = un(AB.skinWeight, Uint8Array), IB = un(AB.idxBody, Uint16Array), IH = un(AB.idxHand, Uint16Array);
    const sides = [1, -1].map((sd) => {
      const s = sd > 0 ? 'L' : 'R', wr = J['wrist' + s], th = sub(J['f21' + s], J['f51' + s]);
      const hv = norm(sub(J['f31' + s], wr)), ht = norm(sub(th, mul(hv, dot(th, hv)))), hp = mul(cross(hv, ht), sd);
      const into = (p) => { const d = sub(p, wr); return [dot(d, ht), dot(d, hv), dot(d, hp)]; };
      const out = (h) => add(wr, add(mul(ht, h[0]), add(mul(hv, h[1]), mul(hp, h[2]))));
      const turn = (n) => add(mul(ht, n[0]), add(mul(hv, n[1]), mul(hp, n[2])));

      /* vertices of the hand, and those of the forearm close to the wrist */
      const verts = [], loc = new Map(), rest = [];
      for (let i = 0; i < P.length / 3; i++) {
        let w = 0; for (let k = 0; k < 4; k++) if (/^(hand|fore)/.test(seg[SI[i * 4 + k]] || '') && seg[SI[i * 4 + k]].endsWith(s)) w += SW[i * 4 + k];
        if (w < 200) continue;
        const h = into([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); if (h[1] < -0.05) continue;
        loc.set(i, verts.length); verts.push(i); rest.push(h);
      }
      const n = verts.length, tris = [], nb = rest.map(() => new Set());
      [IB, IH].forEach((I) => { for (let f = 0; f < I.length; f += 3) {
        const a = loc.get(I[f]), b = loc.get(I[f + 1]), c = loc.get(I[f + 2]); if (a == null && b == null && c == null) continue;
        tris.push([I[f], I[f + 1], I[f + 2]]);
        if (a != null && b != null) { nb[a].add(b); nb[b].add(a); } if (b != null && c != null) { nb[b].add(c); nb[c].add(b); } if (a != null && c != null) { nb[a].add(c); nb[c].add(a); }
      } });

      /* skeleton: bone 0 is the palm; bones 1-3 the thumb, 4-6 the index… 13-15 the little finger */
      const jt = [1, 2, 3, 4, 5].map((f) => ['1', '2', '3', 't'].map((k) => into(J['f' + f + k + s])));
      const NB = 16, W = new Float32Array(n * NB);
      const near = (p, a, b) => { const d = sub(b, a), t = clamp01(dot(sub(p, a), d) / dot(d, d)); return len(sub(p, add(a, mul(d, t)))); };
      rest.forEach((p, i) => {
        let best = 1e9, b = 0;
        jt.forEach((c, f) => {
          for (let k = 0; k < 3; k++) { const d = near(p, c[k], c[k + 1]) * (k === 0 && f ? 1.05 : 1); if (d < best) { best = d; b = 1 + f * 3 + k; } }
          if (f) { const d = near(p, [c[0][0] * 0.55, 0.0, 0], c[0]); if (d < best) { best = d; b = 0; } }
        });
        if (p[1] < 0.035) b = 0;
        W[i * NB + b] = 1;
      });
      /* spread the weights over the skin, so that joints and webs bend softly; the thumb's root, a large muscle, softer still */
      const T = new Float32Array(NB);
      for (let it = 0; it < 5; it++) {
        const S = W.slice();
        for (let i = 0; i < n; i++) {
          T.fill(0); nb[i].forEach((j) => { for (let b = 0; b < NB; b++) T[b] += S[j * NB + b]; });
          const m = nb[i].size || 1; for (let b = 0; b < NB; b++) W[i * NB + b] = 0.4 * S[i * NB + b] + 0.6 * T[b] / m;
        }
      }
      for (let it = 0; it < 14; it++) {
        const S = W.slice();
        for (let i = 0; i < n; i++) {
          const near1 = 1 - smooth((len(sub(rest[i], jt[0][0])) - 0.02) / 0.03); if (near1 <= 0) continue;
          T.fill(0); nb[i].forEach((j) => { for (let b = 0; b < NB; b++) T[b] += S[j * NB + b]; });
          const m = nb[i].size || 1; for (let b = 0; b < NB; b++) W[i * NB + b] = S[i * NB + b] + near1 * 0.6 * (T[b] / m - S[i * NB + b]);
        }
      }
      return { sd, out, turn, verts, loc, rest, tris, jt, W, NB, n, nb };
    });

    /* Target of every bone: a rotation q and where its rest joint goes. */
    function skeleton(H, G) {
      const ext = qaxis([1, 0, 0], -G.ext * D2R), palm = (p) => qrot(ext, p), Q = [ext], R = [[0, 0, 0]], P1 = [[0, 0, 0]];
      const X = [1, 0, 0], C = BAR, joints = [];
      for (let f = 0; f < 5; f++) {
        const c = H.jt[f].map((q) => shape(q, G.palm)), L = [0, 1, 2].map((k) => len(sub(c[k + 1], c[k]))), d0 = [0, 1, 2].map((k) => norm(sub(c[k + 1], c[k])));
        const ax0 = norm(cross(d0[0], d0[2])); let p = palm(c[0]); const pts = [p];
        if (f === 0) {   // the thumb goes from joint to joint of its target
          let a = [];
          for (let k = 0; k < 3; k++) { const d = norm(sub(G.thumb[k], p)); a.push(d); p = add(p, mul(d, L[k])); pts.push(p); }
          const bend = norm(cross(a[0], a[2]));
          for (let k = 0; k < 3; k++) { Q.push(qframe(d0[k], ax0, a[k], bend)); R.push(c[k]); P1.push(pts[k]); }
        } else {
          const side = palm(d0[0])[0] * (G.bar ? 0 : 0.25) + (G.bar ? [-0.05, 0, 0.08, 0.2][f - 1] : 0), ax = dot(ax0, X) < 0 ? mul(ax0, -1) : ax0;
          let phi = 0;
          for (let k = 0; k < 3; k++) {
            if (G.bar) {   // bend until the bone's pad rests on the bar
              const r = G.bar + PAD[k] * [1, 1.04, 0.98, 0.7][f - 1], dy = C[1] - p[1], dz = C[2] - p[2], d = Math.hypot(dy, dz), at = Math.atan2(dz, dy);
              let want = (at < 0 ? at + 2 * Math.PI : at) - Math.asin(Math.min(1, r / d));
              const most = [68, 100, 62][k] * D2R; phi = Math.max(phi + 0.12, Math.min(want, phi + most));
            } else phi = G.curl[f - 1][k] * D2R;
            const lean = side * (1 - k * 0.3), d = norm([lean, Math.cos(phi), Math.sin(phi)]);
            Q.push(qframe(d0[k], ax, d, X)); R.push(c[k]); P1.push(p); p = add(p, mul(d, L[k])); pts.push(p);
          }
        }
        joints.push(pts);
      }
      return { Q, R, P1, joints };
    }

    /* Dual quaternion blending keeps the volume of a finger bent past ninety degrees. */
    function bend(H, G) {
      const K = skeleton(H, G), { Q, R, P1 } = K, NB = H.NB;
      const E = Q.map((q, b) => { const t = sub(P1[b], qrot(q, R[b])), d = qmul([t[0], t[1], t[2], 0], q); return d.map((x) => x / 2); });
      const pos = H.rest.map((h, i) => {
        const p = shape(h, G.palm);
        const a = [0, 0, 0, 0], e = [0, 0, 0, 0]; let q0 = null;
        for (let b = 0; b < NB; b++) {
          let w = H.W[i * NB + b]; if (w < 1e-4) continue;
          if (!q0) q0 = Q[b]; if (q0[0] * Q[b][0] + q0[1] * Q[b][1] + q0[2] * Q[b][2] + q0[3] * Q[b][3] < 0) w = -w;
          for (let k = 0; k < 4; k++) { a[k] += w * Q[b][k]; e[k] += w * E[b][k]; }
        }
        const l = Math.hypot(a[0], a[1], a[2], a[3]), q = a.map((x) => x / l), d = e.map((x) => x / l);
        const t = qmul(d, [-q[0], -q[1], -q[2], q[3]]);   // translation / 2
        const r = add(qrot(q, p), [2 * t[0], 2 * t[1], 2 * t[2]]), k = smooth((p[1] + 0.03) / 0.045);   // the wrist bends over four centimetres
        if (k >= 1) return r;
        return qrot(qaxis([1, 0, 0], -G.ext * D2R * k), p);
      });
      /* flesh gives way: whatever would be inside the bar is moved to its surface */
      let pressed = 0, worst = 0;
      if (G.bar) for (let pass = 0; pass < 3; pass++) {
        const mv = pos.map((p) => {
          const y = p[1] - BAR[1], z = p[2] - BAR[2], d = Math.hypot(y, z) || 1e-6, in_ = G.bar + 0.0004 - d; if (in_ <= 0) return 0;
          if (!pass) { pressed++; worst = Math.max(worst, in_); } p[1] += y / d * in_; p[2] += z / d * in_; return in_;
        });
        if (pass < 2) for (let i = 0; i < pos.length; i++) if (!mv[i]) {   // and drags the skin around it a little
          let y = 0, m = 0; H.nb[i].forEach((j) => { y += mv[j]; m++; }); if (!y) continue;
          const p = pos[i], dy = p[1] - BAR[1], dz = p[2] - BAR[2], d = Math.hypot(dy, dz), k = 0.5 * y / m / d; p[1] += dy * k; p[2] += dz * k;
        }
      }
      return { pos, K, pressed, worst };
    }

    /* pose(name) → { idx, pos, nrm }: vertices of the body mesh, with their new rest positions and normals */
    const cache = {}, count = sides[0].n + sides[1].n, idx = new Uint16Array(count);
    { let o = 0; sides.forEach((H) => { idx.set(H.verts, o); o += H.n; }); }
    function pose(name) {
      if (cache[name]) return cache[name];
      const G = GRIPS[name], pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3), info = []; let o = 0;
      sides.forEach((H) => {
        const B = bend(H, G), w = B.pos.map((p) => H.out(p)), at = (v) => { const i = H.loc.get(v); return i == null ? [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]] : w[i]; };
        const N = w.map(() => [0, 0, 0]);
        H.tris.forEach((t) => {
          const a = at(t[0]), c = cross(sub(at(t[1]), a), sub(at(t[2]), a));
          for (let k = 0; k < 3; k++) { const i = H.loc.get(t[k]); if (i != null) { const q = N[i]; q[0] += c[0]; q[1] += c[1]; q[2] += c[2]; } }
        });
        w.forEach((p, i) => { const m = norm(N[i]); for (let k = 0; k < 3; k++) { pos[(o + i) * 3 + k] = p[k]; nrm[(o + i) * 3 + k] = m[k]; } });
        info.push(B); o += H.n;
      });
      return (cache[name] = { idx, pos, nrm, info });
    }
    return { pose, sides, index: IH, count };
  }
  /* The grip of an exercise: a wall means empty hands, a machine with handles has thicker ones than a bar. */
  const gripOf = (ex) => (ex.hands || (ex.machine === 'wall' ? 'loose' : ex.kin.handles ? 'handle' : 'bar'));
  root.ATLAS_HANDS = { make, gripOf, GRIPS, BAR };
})(typeof window !== 'undefined' ? window : globalThis);
