/* Atlas Muscular — pure kinematics (no rendering).
   Units: metres. World: x = the figure's left, y = up, z = the direction the figure faces.
   Torso frame: origin between the hips, y along the spine. */
(function (root) {
  'use strict';

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.sqrt(dot(a, a));
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const deg = (r) => (r * 180) / Math.PI;
  const rad = (d) => (d * Math.PI) / 180;

  /* Proportions of a seated adult of about 1.78 m. */
  const BODY = {
    hipY: 0.55, hipHalf: 0.09,
    upperArm: 0.32,          // shoulder → elbow
    forearm: 0.33,           // elbow → centre of the grip
    shoulderHalf: 0.19, shoulderY: 0.49,
    chestZ: 0.12,
    headC: [0, 0.745, 0.02], headR: [0.078, 0.108, 0.096],
    n: 2.6,                  // superellipse exponent of the torso
    // [y, half-width a, half-depth b, centre z]
    profile: [
      [-0.10, 0.150, 0.108, -0.005],
      [0.00, 0.168, 0.116, -0.004],
      [0.09, 0.152, 0.102, 0.002],
      [0.17, 0.140, 0.095, 0.008],
      [0.27, 0.152, 0.104, 0.012],
      [0.37, 0.166, 0.114, 0.012],
      [0.44, 0.166, 0.112, 0.006],
      [0.49, 0.150, 0.096, 0.000],
      [0.53, 0.092, 0.078, -0.004],
      [0.57, 0.058, 0.062, 0.000],
      [0.63, 0.050, 0.056, 0.006],
      [0.69, 0.036, 0.042, 0.012]
    ]
  };

  /* When the real body (body.js) is loaded, its measurements replace the ones above. */
  if (root.ATLAS_BODY && root.ATLAS_BODY.meta && root.ATLAS_BODY.meta.kin) {
    const k = root.ATLAS_BODY.meta.kin;
    for (const key in k) BODY[key] = k[key];
    const J = root.ATLAS_BODY.meta.joints, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    BODY.thigh = d(J.hipL, J.kneeL); BODY.shin = d(J.kneeL, J.ankleL);
    BODY.ankleH = J.ankleL[1] - root.ATLAS_BODY.meta.floor; BODY.ankleZ = J.ankleL[2];   // ankle height over the sole, and its place along the foot
  }
  if (!BODY.thigh) { BODY.thigh = 0.43; BODY.shin = 0.44; BODY.hipHalf = BODY.hipHalf || 0.1; BODY.ankleH = 0.076; BODY.ankleZ = 0.024; }
  BODY.ballZ = 0.165; BODY.heelZ = -0.02;   // where the foot turns when the heel or the toes lift (rest pose, along the foot)

  function section(y) {
    const P = BODY.profile, n = P.length;
    if (y <= P[0][0]) return { a: P[0][1], b: P[0][2], zc: P[0][3] };
    if (y >= P[n - 1][0]) return { a: P[n - 1][1], b: P[n - 1][2], zc: P[n - 1][3] };
    let i = 0;
    while (y > P[i + 1][0]) i++;
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)];
    const t = (y - p1[0]) / (p2[0] - p1[0]);
    const cr = (k) => {
      const m1 = (p2[k] - p0[k]) / (p2[0] - p0[0] || 1) * (p2[0] - p1[0]);
      const m2 = (p3[k] - p1[k]) / (p3[0] - p1[0] || 1) * (p2[0] - p1[0]);
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2;
    };
    return { a: cr(1), b: cr(2), zc: cr(3) };
  }

  /* Radius normalised to the torso surface (1 = on the skin). */
  function torsoRadius(p) {
    const s = section(p[1]), n = BODY.n;
    return Math.pow(Math.pow(Math.abs(p[0]) / s.a, n) + Math.pow(Math.abs(p[2] - s.zc) / s.b, n), 1 / n);
  }

  /* Pushes a point (torso frame) out until it sits `off` metres outside the torso. */
  function pushOut(p, off) {
    const s = section(p[1]), n = BODY.n;
    const dx = p[0], dz = p[2] - s.zc;
    const r = Math.pow(Math.pow(Math.abs(dx) / s.a, n) + Math.pow(Math.abs(dz) / s.b, n), 1 / n);
    const target = 1 + off / ((s.a + s.b) / 2);
    if (r >= target) return p;
    if (r < 1e-4) return [0, p[1], s.zc - s.b * target];
    const k = target / r;
    return [dx * k, p[1], s.zc + dz * k];
  }

  function surf(x, y, off, sign) {
    const s = section(y), n = BODY.n;
    const q = Math.min(1, Math.abs(x) / s.a);
    const dz = s.b * Math.pow(Math.max(0, 1 - Math.pow(q, n)), 1 / n);
    const xx = Math.sign(x) * Math.min(Math.abs(x), s.a);
    return pushOut([xx, y, s.zc + sign * dz], off || 0);
  }
  const backSurf = (x, y, off) => surf(x, y, off, -1);
  const frontSurf = (x, y, off) => surf(x, y, off, 1);

  /* o: where the hip midpoint is in the world. Seated exercises keep the default. */
  function frame(lean, o) {
    const c = Math.cos(lean), s = Math.sin(lean);
    return { o: o || [0, BODY.hipY, 0], R: [1, 0, 0], U: [0, c, -s], F: [0, s, c] };
  }
  const toWorld = (fr, p) => add(fr.o, add(mul(fr.R, p[0]), add(mul(fr.U, p[1]), mul(fr.F, p[2]))));
  const dirWorld = (fr, p) => add(mul(fr.R, p[0]), add(mul(fr.U, p[1]), mul(fr.F, p[2])));
  const toLocal = (fr, w) => { const d = sub(w, fr.o); return [dot(d, fr.R), dot(d, fr.U), dot(d, fr.F)]; };

  /* Two-bone IK: the elbow lands on the S–W circle at the point closest to the `pole` direction. */
  function solveElbow(S, W, L1, L2, pole) {
    const d = sub(W, S), c = Math.min(len(d), L1 + L2 - 1e-5), nrm = norm(d);
    const a = (L1 * L1 - L2 * L2 + c * c) / (2 * c);
    const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const p = norm(sub(pole, mul(nrm, dot(pole, nrm))));
    return add(add(S, mul(nrm, a)), mul(p, h));
  }

  /* Centre of the glenohumeral joint in the torso frame. */
  /* Scapular depression: at first the shoulder drops as fast as the bar, so the arm stays straight;
     the elbow starts to bend once the shoulder has nearly finished dropping. */
  function depression(s, s0) {
    const d = s / s0;
    if (d <= 0.7) return d;
    const x = Math.min(1, (d - 0.7) / 0.6);
    return 0.7 + 0.6 * (x - x * x / 2);
  }
  function gleno(s, side, k, s0) {
    const sc = k.scap;
    const dep = depression(s, s0);
    const ret = smooth((s - 0.15) / 0.85);    // retraction comes at the end
    return [
      side * (BODY.shoulderHalf - sc.medialTop * (1 - dep)),
      BODY.shoulderY + lerp(sc.elevTop, -sc.deprBot, dep),
      (BODY.shoulderZ || 0) + lerp(sc.protTop, -sc.retrBot, ret)
    ];
  }

  /* Scapula landmarks (torso frame). It rotates upward about the glenoid. */
  const SCAP = {
    acromion: [0.022, 0.042, -0.012],
    spineLat: [-0.030, 0.030, -0.050],
    spineRoot: [-0.105, 0.012, -0.070],
    supAngle: [-0.095, 0.055, -0.060],
    infAngle: [-0.085, -0.125, -0.070],
    fossa: [-0.060, -0.050, -0.070]
  };
  /* abd: how far the medial border moves away from (+) or toward (−) the spine, in metres (protraction / retraction). */
  function scapula(G, side, upRot, abd) {
    const c = Math.cos(upRot), s = Math.sin(upRot), out = {}, ab = abd || 0;
    for (const key in SCAP) {
      const r = SCAP[key], slide = key === 'acromion' ? 0 : key === 'spineLat' ? ab * 0.5 : ab;
      const p = [G[0] + side * (r[0] * c - r[1] * s + slide), G[1] + r[0] * s + r[1] * c, G[2] + r[2]];
      out[key] = (key === 'acromion') ? p : (key === 'spineLat' ? pushOut(p, 0.012) : backSurf(p[0], p[1], 0.008));
    }
    return out;
  }

  function preparePull(k) {
    const L1 = BODY.upperArm, L2 = BODY.forearm;
    /* The bar finishes in front of the chest at the requested height: the torso is measured right there. */
    const sec = section(k.barBotY);
    const barBot = toWorld(frame(rad(k.leanBot)), [0, k.barBotY, sec.zc + sec.b + k.barClear]);
    const S0 = toWorld(frame(rad(k.leanTop)), gleno(0, 1, k, 1));
    const reach = k.reachTop * (L1 + L2);
    const dx = k.gripHalf - S0[0], dz = k.pulleyZ - S0[2];
    const barTop = [0, S0[1] + Math.sqrt(reach * reach - dx * dx - dz * dz), k.pulleyZ];
    const travel = barTop[1] - barBot[1];
    return { k, barTop, barBot, travel, s0: (k.scap.elevTop + k.scap.deprBot) / travel };
  }

  function poleAt(s, side, k) {
    const P = k.pole;
    const p = s < 0.5 ? lerp3(P[0], P[1], s / 0.5) : lerp3(P[1], P[2], (s - 0.5) / 0.5);
    return [p[0] * side, p[1], p[2]];
  }

  /* Pulldown: s = 0 at the top (lats stretched) … 1 at the bottom (bar at the chest). */
  function posePull(s, prep) {
    const k = prep.k, L1 = BODY.upperArm, L2 = BODY.forearm;
    const lean = rad(lerp(k.leanTop, k.leanBot, smooth(s)));
    const fr = frame(lean);
    /* The bar descends at a steady rate; it moves toward the chest late, once the torso has leaned back. */
    const bar = [0, lerp(prep.barTop[1], prep.barBot[1], s), lerp(prep.barTop[2], prep.barBot[2], smooth(s))];
    const upRot = rad(lerp(k.scap.upRotTop, k.scap.upRotBot, smooth(s / 0.85)));
    const out = { s, lean, fr, bar, sides: {}, head: toWorld(fr, BODY.headC), upRot };
    for (const side of [-1, 1]) {
      const G = gleno(s, side, k, prep.s0);
      const S = toWorld(fr, G);
      const W = [side * k.gripHalf, bar[1], bar[2]];
      const E = solveElbow(S, W, L1, L2, dirWorld(fr, poleAt(s, side, k)));
      out.sides[side] = { side, G, S, E, W, sc: scapula(G, side, upRot) };
    }
    const r = out.sides[1];
    const down = mul(fr.U, -1);
    const hum = norm(sub(r.E, r.S));
    out.angles = {
      shoulder: deg(Math.acos(Math.max(-1, Math.min(1, dot(hum, down))))),
      elbow: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(r.S, r.E)), norm(sub(r.W, r.E))))))),
      lean: deg(lean)
    };
    return out;
  }

  /* ---------- seated row: the bar travels almost horizontally toward the abdomen ---------- */
  function glenoRow(s, side, k, s0) {
    const sc = k.scap, r = depression(s, s0);     // scapular retraction leads the elbow
    return [
      side * (BODY.shoulderHalf + lerp(sc.start[0], sc.end[0], r)),
      BODY.shoulderY + lerp(sc.start[1], sc.end[1], r),
      (BODY.shoulderZ || 0) + lerp(sc.start[2], sc.end[2], r)
    ];
  }
  function prepareRow(k) {
    const L1 = BODY.upperArm, L2 = BODY.forearm, sec = section(k.barEndY);
    const barEnd = toWorld(frame(rad(k.leanEnd)), [0, k.barEndY, sec.zc + sec.b + k.barClear]);
    const S0 = toWorld(frame(rad(k.leanStart)), glenoRow(0, 1, k, 1));
    const reach = k.reachStart * (L1 + L2), y0 = barEnd[1] + (k.barRise || 0);
    const dx = k.gripHalf - S0[0], dy = y0 - S0[1];
    const barStart = [0, y0, S0[2] + Math.sqrt(reach * reach - dx * dx - dy * dy)];
    const travel = len(sub(barStart, barEnd));
    return { k, barTop: barStart, barBot: barEnd, travel, s0: Math.abs(k.scap.start[2] - k.scap.end[2]) / travel };
  }
  /* Row: s = 0 arms straight (shoulder blades apart) … 1 bar at the abdomen (shoulder blades together). */
  function poseRow(s, prep) {
    const k = prep.k, L1 = BODY.upperArm, L2 = BODY.forearm;
    const lean = rad(lerp(k.leanStart, k.leanEnd, smooth(s)));
    const fr = frame(lean);
    const bar = lerp3(prep.barTop, prep.barBot, s);
    const lead = depression(s, prep.s0);
    const upRot = rad(lerp(k.scap.upRotStart, k.scap.upRotEnd, smooth(s)));
    const abd = lerp(k.scap.abdStart, k.scap.abdEnd, lead);
    const out = { s, lean, fr, bar, sides: {}, head: toWorld(fr, BODY.headC), upRot };
    for (const side of [-1, 1]) {
      const G = glenoRow(s, side, k, prep.s0);
      const S = toWorld(fr, G);
      const W = [side * k.gripHalf, bar[1], bar[2]];
      const E = solveElbow(S, W, L1, L2, dirWorld(fr, poleAt(s, side, k)));
      out.sides[side] = { side, G, S, E, W, sc: scapula(G, side, upRot, abd) };
    }
    const r = out.sides[1], down = mul(fr.U, -1), hum = norm(sub(r.E, r.S));
    out.angles = {
      shoulder: deg(Math.acos(Math.max(-1, Math.min(1, dot(hum, down))))),
      elbow: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(r.S, r.E)), norm(sub(r.W, r.E))))))),
      lean: deg(lean)
    };
    return out;
  }

  /* ---------- hack squat: the back rests on a pad that slides along an inclined rail; the feet stay on the platform ---------- */
  const legAngles = (H, K, A) => 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(H, K)), norm(sub(A, K)))))));
  function prepareSquat(k) {
    const lean = rad(k.lean), U = frame(lean).U, down = mul(U, -1);
    const hip0 = [0, k.hipY0, 0], Lt = BODY.thigh, Ls = BODY.shin, ankles = {};
    for (const side of [-1, 1]) {
      const H = [side * BODY.hipHalf, hip0[1], 0], dx = side * k.ankleHalf - H[0];
      const reach = k.reachTop * (Lt + Ls), b = Math.sin(rad(k.footFwd)), c = Math.cos(rad(k.footFwd));
      const t = Math.sqrt(Math.max(0, reach * reach - dx * dx));
      ankles[side] = [side * k.ankleHalf, H[1] - t * c, H[2] + t * b];
    }
    /* rail travel so the knee closes to the requested interior angle at the bottom */
    const a1 = ankles[1], want = Math.sqrt(Lt * Lt + Ls * Ls - 2 * Lt * Ls * Math.cos(rad(k.kneeBottom)));
    let lo = 0, hi = 0.8;
    for (let i = 0; i < 60; i++) {
      const D = (lo + hi) / 2, H = add([BODY.hipHalf, hip0[1], 0], mul(down, D));
      if (len(sub(H, a1)) > want) lo = D; else hi = D;
    }
    const travel = (lo + hi) / 2;
    return { k, lean, U, down, hip0, ankles, travel, barTop: hip0, barBot: add(hip0, mul(down, travel)), s0: 0.002 };
  }
  /* Squat: s = 0 standing at the top … 1 at the bottom of the descent. */
  function poseSquat(s, prep) {
    const k = prep.k;
    const o = add(prep.hip0, mul(prep.down, prep.travel * s));
    const fr = frame(prep.lean, o);
    const out = { s, lean: prep.lean, fr, sides: {}, legs: {}, head: toWorld(fr, BODY.headC), upRot: 0 };
    const hl = k.handles;
    out.bar = toWorld(fr, [0, hl[1], hl[2]]);
    for (const side of [-1, 1]) {
      const G = [side * BODY.shoulderHalf, BODY.shoulderY, BODY.shoulderZ || 0];
      const S = toWorld(fr, G), W = toWorld(fr, [side * k.gripHalf, hl[1], hl[2]]);
      const P = k.armPole, E = solveElbow(S, W, BODY.upperArm, BODY.forearm, dirWorld(fr, [side * P[0], P[1], P[2]]));
      out.sides[side] = { side, G, S, E, W, sc: scapula(G, side, 0, 0) };
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = prep.ankles[side];
      const KP = k.kneePole, K = solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * KP[0], KP[1], KP[2]]));
      const ff = k.footDir;
      out.legs[side] = { H, K, A, foot: norm([side * ff[0], ff[1], ff[2]]) };
    }
    const r = out.sides[1], L = out.legs[1], down = mul(fr.U, -1), hum = norm(sub(r.E, r.S));
    out.angles = {
      shoulder: deg(Math.acos(Math.max(-1, Math.min(1, dot(hum, down))))),
      elbow: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(r.S, r.E)), norm(sub(r.W, r.E))))))),
      knee: legAngles(L.H, L.K, L.A),
      hip: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(fr.U, norm(sub(L.K, L.H))))))),   // hip flexion
      lean: deg(prep.lean)
    };
    return out;
  }

  /* ---------- seated knee machines (leg extension, leg curl): only the knee moves; torso, thighs and hands stay put ---------- */
  function prepareKnee(k) {
    const lean = rad(k.lean), o = [0, k.hipY, 0], fr = frame(lean, o), th = rad(k.thighUp || 0);
    const T = [0, Math.sin(th), Math.cos(th)], N = [0, Math.cos(th), -Math.sin(th)];   // along the thigh, and up out of the kneecap
    const travel = rad(Math.abs(k.kneeEnd - k.kneeStart)) * 0.2;   // cable pulled by the cam
    return { k, lean, o, fr, T, N, travel, barTop: o, barBot: o, s0: 0.002 };
  }
  /* s = 0 at the start of the rep … 1 at full contraction. */
  function poseKnee(s, prep) {
    const k = prep.k, fr = prep.fr, flex = lerp(k.kneeStart, k.kneeEnd, s), a = rad(flex), h = k.handles;
    const d = add(mul(prep.T, Math.cos(a)), mul(prep.N, -Math.sin(a)));   // along the shin
    const f = add(mul(prep.N, Math.cos(a)), mul(prep.T, Math.sin(a)));    // out of the front of the shin
    const out = { s, lean: prep.lean, fr, sides: {}, legs: {}, head: toWorld(fr, BODY.headC), upRot: 0, bar: [0, h[1], h[2]], shinDir: d, shinFront: f };
    for (const side of [-1, 1]) {
      const G = [side * BODY.shoulderHalf, BODY.shoulderY, BODY.shoulderZ || 0], S = toWorld(fr, G), W = [side * k.gripHalf, h[1], h[2]];
      const P = k.armPole, E = solveElbow(S, W, BODY.upperArm, BODY.forearm, [side * P[0], P[1], P[2]]);
      out.sides[side] = { side, G, S, E, W, sc: scapula(G, side, 0, 0) };
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), x = [side * 0.03, 0, 0];
      const K1 = add(H, mul(norm(add(prep.T, x)), BODY.thigh)), A = add(K1, mul(norm(add(d, x)), BODY.shin));
      out.legs[side] = { H, K: K1, A, foot: norm(add(mul(d, 0.36), mul(f, 0.93))) };
    }
    const r = out.sides[1], hum = norm(sub(r.E, r.S));
    out.angles = {
      shoulder: deg(Math.acos(Math.max(-1, Math.min(1, -dot(hum, fr.U))))),
      elbow: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(r.S, r.E)), norm(sub(r.W, r.E))))))),
      knee: flex, hip: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(fr.U, prep.T))))), lean: k.lean
    };
    return out;
  }

  /* Direction of the foot bone when the sole is pitched by `a` radians (positive = toes down, heel up). */
  const footPitch = (a) => { const y = -0.447, z = 0.894, c = Math.cos(a), t = Math.sin(a); return [0, y * c - z * t, y * t + z * c]; };
  function armAngles(r, fr) {
    const hum = norm(sub(r.E, r.S)), cl = (x) => Math.max(-1, Math.min(1, x));
    return { shoulder: deg(Math.acos(cl(-dot(hum, fr.U)))), elbow: 180 - deg(Math.acos(cl(dot(norm(sub(r.S, r.E)), norm(sub(r.W, r.E)))))) };
  }

  /* ---------- Romanian deadlift: feet planted, hips travel back, trunk tips forward, the bar slides down the legs ---------- */
  function hingePose(s, k) {
    const a = rad(lerp(k.shinTop, k.shinBot, s)), b = rad(lerp(k.thighTop, k.thighBot, s)), dx = k.ankleHalf - BODY.hipHalf;
    const ls = Math.sqrt(BODY.shin * BODY.shin - dx * dx / 4), lt = Math.sqrt(BODY.thigh * BODY.thigh - dx * dx / 4);
    const ky = BODY.ankleH + ls * Math.cos(a), kz = ls * Math.sin(a);
    const lean = rad(lerp(k.leanTop, k.leanBot, s)), fr = frame(lean, [0, ky + lt * Math.cos(b), kz - lt * Math.sin(b)]);
    const out = { s, lean, fr, sides: {}, legs: {}, head: toWorld(fr, BODY.headC), upRot: 0 };
    for (const side of [-1, 1]) {
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = [side * k.ankleHalf, BODY.ankleH, 0];
      out.legs[side] = { H, A, K: solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * 0.12, 0, 1])), foot: footPitch(0) };
    }
    /* the bar hangs from nearly straight arms and brushes the front of the legs */
    const L = out.legs[1], G1 = [BODY.shoulderHalf, BODY.shoulderY - 0.012, BODY.shoulderZ || 0], S1 = toWorld(fr, G1);
    const front = (y) => {
      const up = y >= L.K[1], t = clamp01(up ? (y - L.K[1]) / (L.H[1] - L.K[1]) : (y - L.A[1]) / (L.K[1] - L.A[1]));
      return (up ? lerp(L.K[2], L.H[2], t) + lerp(0.066, 0.098, t) / Math.cos(b) : lerp(L.A[2], L.K[2], t) + lerp(0.045, 0.066, t)) + 0.024;
    };
    const R = k.armReach * (BODY.upperArm + BODY.forearm), gx = k.gripHalf - S1[0];
    let y = S1[1] - R, z = front(y);
    for (let i = 0; i < 12; i++) { z = front(y); const dz = z - S1[2]; y = S1[1] - Math.sqrt(Math.max(0.01, R * R - gx * gx - dz * dz)); }
    out.bar = [0, y, z]; out.legFront = front(y) - 0.024;
    for (const side of [-1, 1]) {
      const G = [side * G1[0], G1[1], G1[2]], S = toWorld(fr, G), W = [side * k.gripHalf, y, z];
      out.sides[side] = { side, G, S, W, E: solveElbow(S, W, BODY.upperArm, BODY.forearm, norm([side * 0.5, 0, -1])), sc: scapula(G, side, 0, 0.004) };
    }
    out.angles = Object.assign(armAngles(out.sides[1], fr), { knee: legAngles(L.H, L.K, L.A), hip: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(fr.U, norm(sub(L.K, L.H))))))), lean: deg(lean) });
    return out;
  }
  function prepareHinge(k) {
    const a = hingePose(0, k), b = hingePose(1, k);
    return { k, travel: a.bar[1] - b.bar[1], barTop: a.bar, barBot: b.bar, s0: 0.002 };
  }

  /* ---------- ankle exercises: the foot turns about the ball (calf raise) or the heel (tibialis raise); knees and trunk stay long ---------- */
  function anklePose(s, k) {
    const f = rad(lerp(k.pitchStart, k.pitchEnd, s)), c = Math.cos(f), t = Math.sin(f), dz = BODY.ankleZ - (k.pivot === 'ball' ? BODY.ballZ : BODY.heelZ);
    const ay = k.stepY + BODY.ankleH * c - dz * t, az = BODY.ankleH * t + dz * c, dx = k.footHalf - BODY.hipHalf;
    const R = 0.999 * (BODY.thigh + BODY.shin), hy = ay + Math.sqrt(R * R - dx * dx - (k.hipZ - az) * (k.hipZ - az));
    const lean = rad(k.lean), fr = frame(lean, [0, hy, k.hipZ]);
    const out = { s, lean, fr, sides: {}, legs: {}, head: toWorld(fr, BODY.headC), upRot: 0, toesFlat: k.pivot === 'ball', stepY: k.stepY };
    for (const side of [-1, 1]) {
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = [side * k.footHalf, ay, az];
      out.legs[side] = { H, A, K: solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * 0.1, 0, 1])), foot: footPitch(f), ball: [side * k.footHalf, k.stepY, 0] };
      const G = [side * BODY.shoulderHalf, BODY.shoulderY - (k.handles ? 0 : 0.01), BODY.shoulderZ || 0], S = toWorld(fr, G), P = k.armPole;
      const W = k.handles ? toWorld(fr, [side * k.gripHalf, k.handles[1], k.handles[2]])
        : add(S, [side * 0.07, -0.985 * Math.sqrt(Math.pow(BODY.upperArm + BODY.forearm, 2) - 0.0074), 0.05]);
      out.sides[side] = { side, G, S, W, E: solveElbow(S, W, BODY.upperArm, BODY.forearm, dirWorld(fr, [side * P[0], P[1], P[2]])), sc: scapula(G, side, 0, 0), hx: k.handles ? null : [0, 0, 1] };
    }
    const L = out.legs[1], sh = sub(L.K, L.A);
    out.bar = [0, out.sides[1].W[1], out.sides[1].W[2]];
    out.angles = Object.assign(armAngles(out.sides[1], fr), { knee: legAngles(L.H, L.K, L.A), hip: 0, lean: k.lean, ankle: deg(f) - deg(Math.atan2(sh[2], sh[1])) });   // ankle: + plantarflexed, − dorsiflexed
    return out;
  }
  function prepareAnkle(k) {
    const a = anklePose(0, k), b = anklePose(1, k);
    return { k, travel: Math.abs(b.fr.o[1] - a.fr.o[1]), barTop: a.bar, barBot: b.bar, s0: 0.002 };
  }

  const KINDS = { row: [prepareRow, poseRow], squat: [prepareSquat, poseSquat], knee: [prepareKnee, poseKnee], hinge: [prepareHinge, (s, p) => hingePose(s, p.k)], ankle: [prepareAnkle, (s, p) => anklePose(s, p.k)] }, PULL = [preparePull, posePull];
  const prepare = (k) => (KINDS[k.type] || PULL)[0](k);
  const pose = (s, prep) => (KINDS[prep.k.type] || PULL)[1](s, prep);

  /* Time (0..1 of the cycle) → phase and s. */
  function timeline(t, tempo) {
    const T = tempo.con + tempo.hold + tempo.ecc + tempo.stretch;
    let x = (((t % 1) + 1) % 1) * T;
    const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u));
    if (x < tempo.con) return { phase: 'con', u: x / tempo.con, s: ease(x / tempo.con) };
    x -= tempo.con;
    if (x < tempo.hold) return { phase: 'hold', u: x / tempo.hold, s: 1 };
    x -= tempo.hold;
    if (x < tempo.ecc) return { phase: 'ecc', u: x / tempo.ecc, s: 1 - ease(x / tempo.ecc) };
    x -= tempo.ecc;
    return { phase: 'stretch', u: x / tempo.stretch, s: 0 };
  }

  root.KIN = {
    BODY, section, torsoRadius, pushOut, backSurf, frontSurf, frame, toWorld, dirWorld, toLocal,
    solveElbow, gleno, depression, scapula, prepare, pose, timeline,
    v: { add, sub, mul, dot, cross, len, norm, lerp, lerp3, clamp01, smooth, deg, rad }
  };
})(typeof window !== 'undefined' ? window : globalThis);
