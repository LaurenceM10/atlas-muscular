/* Writes atlas/skin.js: what the skin material knows about each vertex of the body, worked out once here so that the page does not have to.
   node tools/bake-skin.mjs      (about half a minute; run it again after changing the grips in atlas/hands.js)
   A  4 bytes per vertex: light that reaches it past the nearby skin (creases, between the toes, behind the ears) · blood (joints, palms,
      ears, nose) · 128 + relief (hollow < 128 < ridge) · fingernails and toenails
   N  3 signed bytes per vertex: what to add to the normal so that the muscles under the skin read better
   H  per grip, 1 byte per vertex of the hands (order of ATLAS_HANDS.pose().idx): light, with the hand closed and the bar in it */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), require = createRequire(import.meta.url);
globalThis.window = globalThis; ['body', 'kin', 'hands'].forEach((f) => require(path.join(root, 'atlas', f + '.js')));
const AB = globalThis.ATLAS_BODY, V = globalThis.KIN.v, J = AB.meta.joints, G = globalThis.ATLAS_HANDS, { sub, add, mul, dot, cross, len, norm, smooth } = V;
const un = (s, T) => new T(new Uint8Array(Buffer.from(s, 'base64')).buffer);
const P = un(AB.pos, Float32Array), IB = un(AB.idxBody, Uint16Array), IH = un(AB.idxHand, Uint16Array), IE = un(AB.idxEyes, Uint16Array), N = P.length / 3;
const skinIdx = [...IB, ...IH], allIdx = [...skinIdx, ...IE], at = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];

function normals(A, idx) {
  const n = new Float64Array(N * 3);
  for (let f = 0; f < idx.length; f += 3) { const a = at(A, idx[f]), c = cross(sub(at(A, idx[f + 1]), a), sub(at(A, idx[f + 2]), a)); for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) n[idx[f + k] * 3 + q] += c[q]; }
  for (let i = 0; i < N; i++) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; for (let q = 0; q < 3; q++) n[i * 3 + q] /= l; } return n;
}
/* ---- rays ---- */
function bvh(A, idx) {
  const T = []; for (let f = 0; f < idx.length; f += 3) { const a = at(A, idx[f]), b = at(A, idx[f + 1]), c = at(A, idx[f + 2]); T.push({ a, e1: sub(b, a), e2: sub(c, a), m: [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), lo: [0, 1, 2].map((k) => Math.min(a[k], b[k], c[k])), hi: [0, 1, 2].map((k) => Math.max(a[k], b[k], c[k])) }); }
  const build = (L) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of L) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], t.lo[k]); hi[k] = Math.max(hi[k], t.hi[k]); }
    if (L.length <= 6) return { lo, hi, L };
    const s = sub(hi, lo), k = s[0] > s[1] && s[0] > s[2] ? 0 : s[1] > s[2] ? 1 : 2; L.sort((x, y) => x.m[k] - y.m[k]); const h = L.length >> 1; return { lo, hi, l: build(L.slice(0, h)), r: build(L.slice(h)) };
  };
  return build(T);
}
function hit(node, o, d, inv, max) {   // nearest distance below max, or max
  let t0 = 0, t1 = max; for (let k = 0; k < 3; k++) { let a = (node.lo[k] - o[k]) * inv[k], b = (node.hi[k] - o[k]) * inv[k]; if (a > b) { const c = a; a = b; b = c; } if (a > t0) t0 = a; if (b < t1) t1 = b; } if (t0 > t1) return max;
  if (!node.L) return hit(node.r, o, d, inv, hit(node.l, o, d, inv, max));
  for (const t of node.L) { const p = cross(d, t.e2), det = dot(t.e1, p); if (Math.abs(det) < 1e-14) continue; const s = sub(o, t.a), u = dot(s, p) / det; if (u < 0 || u > 1) continue; const q = cross(s, t.e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue; const x = dot(t.e2, q) / det; if (x > 1e-5 && x < max) max = x; }
  return max;
}
const RAYS = []; for (let i = 0; i < 160; i++) { const u = (i + 0.5) / 160, r = Math.sqrt(u), a = i * 2.399963; RAYS.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]); }
function light(tree, p, n, R, extra) {
  const t = norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), b = cross(n, t), o = add(p, mul(n, 0.0012)); let s = 0;
  for (const r of RAYS) { const d = add(add(mul(t, r[0]), mul(b, r[1])), mul(n, r[2])), inv = d.map((x) => 1 / (x || 1e-12)); let h = hit(tree, o, d, inv, R); if (extra) h = Math.min(h, extra(o, d, R)); const k = 1 - h / R; s += k * k; }
  return 1 - s / RAYS.length;
}
/* ---- neighbours ---- */
const nb = Array.from({ length: N }, () => new Set()); for (let f = 0; f < skinIdx.length; f += 3) for (let k = 0; k < 3; k++) { nb[skinIdx[f + k]].add(skinIdx[f + (k + 1) % 3]); nb[skinIdx[f + k]].add(skinIdx[f + (k + 2) % 3]); }
const NB = nb.map((s) => [...s]);
function blur(A, w, times) { let X = Float64Array.from(A); for (let it = 0; it < times; it++) { const Y = X.slice(); for (let i = 0; i < N; i++) { const L = NB[i]; if (!L.length) continue; for (let k = 0; k < w; k++) { let s = 0; for (const j of L) s += X[j * w + k]; Y[i * w + k] = 0.35 * X[i * w + k] + 0.65 * s / L.length; } } X = Y; } return X; }

const n0 = normals(P, skinIdx), tree = bvh(P, allIdx); console.log('light…');
const isEye = new Uint8Array(N); IE.forEach((i) => { isEye[i] = 1; });
const ao = new Float64Array(N); for (let i = 0; i < N; i++) ao[i] = isEye[i] ? 1 : light(tree, at(P, i), at(n0, i), 0.1);
/* relief: how far the skin stands out from its smoothed self, along the normal */
const relief = new Float64Array(N); [[3, 700], [10, 260]].forEach(([times, k]) => { const S = blur(P, 3, times); for (let i = 0; i < N; i++) relief[i] += k * dot(sub(at(P, i), at(S, i)), at(n0, i)); });
const nS = blur(n0, 3, 9), sharp = new Float64Array(N * 3);
for (let i = 0; i < N; i++) { const y = P[i * 3 + 1], x = Math.abs(P[i * 3]), face = smooth((y - 0.58) / 0.05), k = 1.0 * (1 - 0.75 * face); for (let q = 0; q < 3; q++) sharp[i * 3 + q] = k * (n0[i * 3 + q] - nS[i * 3 + q]); }

/* ---- blood ---- */
const blood = new Float64Array(N), nail = new Float64Array(N), spot = (p, c, r) => Math.exp(-Math.pow(len(sub(p, c)) / r, 2)), hand = new Set(IH);
const handW = (() => { const SI = un(AB.skinIndex, Uint8Array), SW = un(AB.skinWeight, Uint8Array), S = AB.meta.segs; return (i, name) => { let w = 0; for (let k = 0; k < 4; k++) if (S[SI[i * 4 + k]].startsWith(name)) w += SW[i * 4 + k] / 255; return w; }; })();
for (let i = 0; i < N; i++) {
  const p = at(P, i), n = at(n0, i), s = p[0] >= 0 ? 'L' : 'R', sd = p[0] >= 0 ? 1 : -1, j = (k) => J[k + s]; let b = 0;
  if (hand.has(i)) {
    const wr = j('wrist'), hv = norm(sub(j('f31'), wr)), th = sub(j('f21'), j('f51')), ht = norm(sub(th, mul(hv, dot(th, hv)))), hp = mul(cross(hv, ht), sd), palm = dot(n, hp);
    b = 0.10 + 0.20 * smooth((palm - 0.1) / 0.6);
    for (let f = 1; f <= 5; f++) {
      b += (palm < 0 ? 0.55 : 0.12) * Math.max(f > 1 ? spot(p, j('f' + f + '1'), 0.0135) : 0, spot(p, j('f' + f + '2'), 0.0125), 0.8 * spot(p, j('f' + f + '3'), 0.0105)) + 0.4 * spot(p, j('f' + f + 't'), 0.013);
      const a = j('f' + f + '3'), t = j('f' + f + 't'), d = norm(sub(t, a)), q = sub(p, t), al = dot(q, d);
      /* the back of the fingertip: away from the side it bends to */
      const bend = f === 1 ? norm(cross(sub(j('f12'), j('f11')), sub(t, j('f12')))) : ht, back = norm(cross(bend, d)), bk = dot(back, hp) > 0 && f > 1 ? mul(back, -1) : f === 1 ? mul(back, dot(back, hp) > 0 ? -1 : 1) : back;
      if (len(q) < 0.022) nail[i] = Math.max(nail[i], smooth((dot(n, bk) - 0.55) / 0.25) * smooth((al + 0.014) / 0.003) * smooth((0.0075 - al) / 0.003));
    }
  } else {
    const fore = handW(i, 'fore') + handW(i, 'arm');
    b += 0.75 * spot(p, add(j('elbow'), [0, -0.012, -0.034]), 0.036) * fore;
    b += 0.55 * spot(p, add(j('knee'), [0, 0.004, 0.055]), 0.045);
    if (handW(i, 'foot') > 0.3) {
      const q = sub(p, j('ankle')); b += 0.14 + 0.28 * smooth((q[2] - 0.115) / 0.05) + 0.42 * smooth((-q[2] - 0.02) / 0.03) + 0.35 * smooth((-n[1] - 0.3) / 0.5) + 0.2 * spot(p, add(j('ankle'), [0.03 * sd, 0, 0]), 0.02);
    }
    if (p[1] > 0.6) {
      const ear = smooth((Math.abs(p[0]) - 0.076) / 0.008) * smooth((0.79 - p[1]) / 0.01); b += 0.65 * ear;
    }
  }
  blood[i] = b;
}
const B2 = blur(blood, 1, 2), nail2 = nail, sat = (x) => Math.max(0, Math.min(255, Math.round(x)));
const A = new Uint8Array(N * 4), D = new Int8Array(N * 3), aoS = blur(ao, 1, 1);
for (let i = 0; i < N; i++) {
  A[i * 4] = sat(255 * (isEye[i] ? 1 : 0.5 * ao[i] + 0.5 * aoS[i])); A[i * 4 + 1] = sat(255 * B2[i]); A[i * 4 + 2] = sat(128 + 127 * Math.tanh(relief[i])); A[i * 4 + 3] = sat(255 * nail2[i]);
  for (let q = 0; q < 3; q++) D[i * 3 + q] = Math.max(-127, Math.min(127, Math.round(127 * sharp[i * 3 + q] * (1 - handW(i, 'hand')))));   // none on the hands: hands.js turns the fingers
}
/* ---- the closed hands ---- */
const H = G.make(AB), out = {};
for (const name of Object.keys(G.GRIPS)) {
  const p = H.pose(name), Q = Float32Array.from(P), bar = G.GRIPS[name].bar; p.idx.forEach((v, i) => { for (let k = 0; k < 3; k++) Q[v * 3 + k] = p.pos[i * 3 + k]; });
  const t = bvh(Q, allIdx), L = new Uint8Array(p.idx.length); let o = 0;
  H.sides.forEach((S) => {
    const c = S.out(G.BAR), ax = S.turn([1, 0, 0]);
    const rod = bar && ((r, d, R) => { const w = sub(r, c), a = sub(d, mul(ax, dot(d, ax))), b = sub(w, mul(ax, dot(w, ax))), A2 = dot(a, a), B1 = dot(a, b), C = dot(b, b) - bar * bar, q = B1 * B1 - A2 * C; if (C < 0) return 0; if (q < 0 || A2 < 1e-9) return R; const x = (-B1 - Math.sqrt(q)) / A2; return x > 0 ? Math.min(x, R) : R; });
    for (let i = 0; i < S.n; i++) L[o + i] = sat(255 * light(t, at(p.pos, o + i), at(p.nrm, o + i), 0.06, rod)); o += S.n;
  });
  out[name] = Buffer.from(L.buffer).toString('base64'); console.log(name);
}
const f = path.join(root, 'atlas', 'skin.js');
fs.writeFileSync(f, '/* Per-vertex skin data for atlas/figure.js. Generated by tools/bake-skin.mjs; do not edit by hand. */\nwindow.ATLAS_SKIN = ' + JSON.stringify({ A: Buffer.from(A.buffer).toString('base64'), N: Buffer.from(D.buffer).toString('base64'), H: out }) + ';\n');
console.log(f, fs.statSync(f).size);
