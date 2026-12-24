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
  const smoother = (x) => { x = clamp01(x); return x * x * x * (x * (6 * x - 15) + 10); };   // starts and ends without a jolt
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
  /* Like backSurf, for landmarks that must stay on the back. At the edge of the torso the surface turns forward at a right angle, and at
     neck height the outline is the neck's: both made a landmark leap from the back to the flank. Here the reach to the side fades out
     before the edge. `high` is for the upper corner, which lies beside the neck: its depth is the one of the upper back. */
  function onBack(x, y, off, high) {
    const yb = !high ? y : 0.485 - 0.03 * Math.log(1 + Math.exp((0.485 - y) / 0.03)), a = section(yb).a, from = 0.72 * a, room = 0.2 * a, ax = Math.abs(x);
    const q = surf(Math.sign(x) * (ax < from ? ax : from + room * Math.tanh((ax - from) / room)), yb, off, -1);
    return [q[0], y, q[2]];
  }
  /* abd: how far the medial border moves away from (+) or toward (−) the spine, in metres (protraction / retraction).
     The pulldown leaves it out and keeps the landmarks it was approved with. */
  function scapula(G, side, upRot, abd) {
    const c = Math.cos(upRot), s = Math.sin(upRot), out = {}, ab = abd || 0, back = abd == null ? backSurf : onBack;
    for (const key in SCAP) {
      const r = SCAP[key], slide = key === 'acromion' ? 0 : key === 'spineLat' ? ab * 0.5 : ab;
      const p = [G[0] + side * (r[0] * c - r[1] * s + slide), G[1] + r[0] * s + r[1] * c, G[2] + r[2]];
      out[key] = (key === 'acromion') ? p : (key === 'spineLat' ? pushOut(p, 0.012) : back(p[0], p[1], 0.008, key === 'supAngle'));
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
  /* Shoulder blades: they start the pull, as fast as the bar and with the arms still straight, hold while the elbows travel,
     and come together the rest of the way in the squeeze. On the way back they are the last to give. */
  const LEAD = 0.62;   // share of the retraction done at the start
  function retraction(s, s0) {
    const y = Math.min(1, s / (1.8 * LEAD * s0)), y3 = y * y * y;
    return LEAD * (1.8 * (y - 6 * y3 + 8 * y3 * y - 3 * y3 * y * y) + 10 * y3 - 15 * y3 * y + 6 * y3 * y * y) + (1 - LEAD) * smoother((s - 0.42) / 0.58);
  }
  function glenoRow(s, side, k, s0) {
    const sc = k.scap, r = retraction(s, s0);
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
  /* Through the same three directions as poleAt, along a curve, so that the elbow does not change course at half-way. */
  function poleArc(s, side, k) {
    const P = k.pole, a = (1 - s) * (1 - 2 * s), b = 4 * s * (1 - s), c = s * (2 * s - 1), at = (i) => P[0][i] * a + P[1][i] * b + P[2][i] * c;
    return [at(0) * side, at(1), at(2)];
  }
  /* Row: s = 0 arms straight (shoulder blades apart) … 1 bar at the abdomen (shoulder blades together). */
  function poseRow(s, prep) {
    const k = prep.k, L1 = BODY.upperArm, L2 = BODY.forearm;
    const lean = rad(lerp(k.leanStart, k.leanEnd, smooth(s)));
    const fr = frame(lean);
    const bar = lerp3(prep.barTop, prep.barBot, s);
    const lead = retraction(s, prep.s0);
    const upRot = rad(lerp(k.scap.upRotStart, k.scap.upRotEnd, smooth(s)));
    const abd = lerp(k.scap.abdStart, k.scap.abdEnd, lead);
    const out = { s, lean, fr, bar, sides: {}, head: toWorld(fr, BODY.headC), upRot };
    for (const side of [-1, 1]) {
      const G = glenoRow(s, side, k, prep.s0);
      const S = toWorld(fr, G);
      const W = [side * k.gripHalf, bar[1], bar[2]];
      const E = solveElbow(S, W, L1, L2, dirWorld(fr, poleArc(s, side, k)));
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
    /* The feet are not part of the lift: in the extension they hang loose and come up as the legs take the load; in the curl they stay
       pulled up. drop: how far the foot points down from square to the shin (27° = standing on flat ground). */
    const drop = rad(k.curl ? lerp(24, 13, smoother(s / 0.6)) : lerp(43, 19, smoother(s / 0.7)));
    for (const side of [-1, 1]) {
      const G = [side * BODY.shoulderHalf, BODY.shoulderY, BODY.shoulderZ || 0], S = toWorld(fr, G), W = [side * k.gripHalf, h[1], h[2]];
      const P = k.armPole, E = solveElbow(S, W, BODY.upperArm, BODY.forearm, [side * P[0], P[1], P[2]]);
      out.sides[side] = { side, G, S, E, W, sc: scapula(G, side, 0, 0) };
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), x = [side * 0.03, 0, 0];
      const K1 = add(H, mul(norm(add(prep.T, x)), BODY.thigh)), A = add(K1, mul(norm(add(d, x)), BODY.shin));
      out.legs[side] = { H, K: K1, A, foot: norm(add(mul(d, Math.sin(drop)), mul(f, Math.cos(drop)))) };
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
  /* The joints take turns: the hips go back first and the shins straighten up with them, so the knees only follow; then the shins stay
     still and the trunk, which started a little late, does the rest. Going up it is the same in reverse. */
  const ahead = (s, k) => s + k * s * (1 - s);
  function hingePose(s, k) {
    const a = rad(lerp(k.shinTop, k.shinBot, 1 - Math.pow(1 - Math.min(1, s / 0.62), 3))), b = rad(lerp(k.thighTop, k.thighBot, ahead(s, 0.08))), dx = k.ankleHalf - BODY.hipHalf;
    const ls = Math.sqrt(BODY.shin * BODY.shin - dx * dx / 4), lt = Math.sqrt(BODY.thigh * BODY.thigh - dx * dx / 4);
    const ky = BODY.ankleH + ls * Math.cos(a), kz = ls * Math.sin(a);
    const lean = rad(lerp(k.leanTop, k.leanBot, ahead(s, -0.08))), fr = frame(lean, [0, ky + lt * Math.cos(b), kz - lt * Math.sin(b)]);
    const out = { s, lean, fr, sides: {}, legs: {}, head: toWorld(fr, BODY.headC), upRot: 0 };
    for (const side of [-1, 1]) {
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = [side * k.ankleHalf, BODY.ankleH, 0];
      out.legs[side] = { H, A, K: solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * 0.12, 0, 1])), foot: footPitch(0) };
    }
    /* the bar hangs from nearly straight arms and brushes the front of the legs */
    const L = out.legs[1], G1 = [BODY.shoulderHalf, BODY.shoulderY - 0.012, BODY.shoulderZ || 0], S1 = toWorld(fr, G1);
    /* front of the leg at height y: a line along the shin and one along the thigh, rounded into each other over the kneecap */
    const front = (y) => {
      const u = (y - L.K[1]) / (L.H[1] - L.K[1]), d = (y - L.A[1]) / (L.K[1] - L.A[1]);
      const thigh = lerp(L.K[2] + 0.066, L.H[2] + 0.098 / Math.cos(b), u), shin = lerp(L.A[2] + 0.045, L.K[2] + 0.066, d);
      return lerp(shin, thigh, smoother((y - L.K[1]) / 0.14 + 0.5)) + 0.024;
    };
    const R = k.armReach * (BODY.upperArm + BODY.forearm), gx = k.gripHalf - S1[0];
    let y = S1[1] - R, z = front(y);
    for (let i = 0; i < 24; i++) { z = front(y); const dz = z - S1[2]; y = S1[1] - Math.sqrt(Math.max(0.01, R * R - gx * gx - dz * dz)); }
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
    /* On tiptoe the heel turns in and the load rolls towards the big toe. */
    const turn = k.pivot === 'ball' ? rad(5) * smoother((s - 0.25) / 0.75) : 0, ct = Math.cos(turn), st = Math.sin(turn);
    /* Lifting the toes: they pull up first and the foot follows. */
    const toePitch = k.pivot === 'heel' ? f - rad(13) * smoother(s / 0.4) * (1 - 0.4 * smoother((s - 0.5) / 0.5)) : 0, span = k.pivot === 'heel' ? BODY.ballZ - BODY.heelZ : 0;
    for (const side of [-1, 1]) {
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = [side * (k.footHalf + az * st), ay, az * ct], ft = footPitch(f);
      out.legs[side] = { H, A, K: solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * 0.1, 0, 1])), foot: [side * ft[2] * st, ft[1], ft[2] * ct], ball: [side * k.footHalf, k.stepY - span * t, span * c], pivot: [side * k.footHalf, k.stepY, 0], toePitch }   /* pivot: where the foot turns and the floor pushes, ball or heel */;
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

  /* ---------- barbell hip thrust: the upper back turns on the edge of a bench, the feet stay on the floor, the bar rides in the fold of the hips ---------- */
  /* What the body measures where things rest on it, pressed in a little: back → bench, belly and thigh → middle of the bar with its pad. */
  const REST_BACK = 0.074, FOLD = { trunk: 0.172, thigh: 0.13 };
  function thrustPose(s, k, za) {
    const lean = rad(lerp(k.leanBot, k.leanTop, s)), f0 = frame(lean, [0, 0, 0]), r = k.edge;
    /* the back is flat and rolls on the rounded edge without slipping */
    const at = k.contactY + r * (lean - rad(k.leanTop)), o = add([0, k.benchY - r, k.benchZ], add(mul(f0.F, r + REST_BACK), mul(f0.U, -at)));
    const fr = frame(lean, o), out = { s, lean, fr, sides: {}, legs: {}, head: toWorld(fr, BODY.headC), upRot: 0 }, dx = k.ankleHalf - BODY.hipHalf;
    const z = za != null ? za : o[2] + Math.sqrt(BODY.thigh * BODY.thigh + BODY.shin * BODY.shin - 2 * BODY.thigh * BODY.shin * Math.cos(rad(180 - k.kneeTop)) - dx * dx - Math.pow(o[1] - BODY.ankleH, 2));
    const t = rad(k.toeOut), ft = footPitch(0);
    for (const side of [-1, 1]) {
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = [side * k.ankleHalf, BODY.ankleH, z];
      out.legs[side] = { H, A, K: solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * k.kneeOut, 1, 0.25])), foot: [side * ft[2] * Math.sin(t), ft[1], ft[2] * Math.cos(t)] };
    }
    /* The bar touches the belly and, once the hip is bent enough, the thighs too, which push it up the belly. */
    const L = out.legs[1], th = norm([0, L.K[1] - L.H[1], L.K[2] - L.H[2]]), bend = Math.acos(Math.max(-1, Math.min(1, -dot(fr.U, th))));
    const y = (FOLD.thigh - FOLD.trunk * Math.cos(bend)) / Math.max(0.05, Math.sin(bend)), w = 0.018, by = k.barY + w * Math.log(1 + Math.exp((y - k.barY) / w));
    out.bar = toWorld(fr, [0, by, FOLD.trunk]); out.barLocal = [0, by, FOLD.trunk];
    for (const side of [-1, 1]) {
      const G = [side * BODY.shoulderHalf, BODY.shoulderY, BODY.shoulderZ || 0], S = toWorld(fr, G), W = [side * k.gripHalf, out.bar[1], out.bar[2]], P = k.armPole;
      out.sides[side] = { side, G, S, W, E: solveElbow(S, W, BODY.upperArm, BODY.forearm, dirWorld(fr, [side * P[0], P[1], P[2]])), sc: scapula(G, side, 0, 0) };
    }
    out.angles = Object.assign(armAngles(out.sides[1], fr), { knee: legAngles(L.H, L.K, L.A), hip: deg(bend), lean: deg(lean) });
    return out;
  }
  function prepareThrust(k) {
    const za = thrustPose(1, k).legs[1].A[2], a = thrustPose(0, k, za), b = thrustPose(1, k, za);
    return { k, za, travel: b.bar[1] - a.bar[1], barTop: b.bar, barBot: a.bar, s0: 0.002 };
  }

  /* ---------- triceps at the cable, standing: only the elbow moves. The arm hangs beside the trunk (pushdown) or points up beside the head (overhead) ---------- */
  /* raise: how far the arm is lifted from hanging (degrees, forward and up). The forearm goes on in the same sense as the elbow bends. */
  function prepareTriceps(k) {
    const a = rad(k.shin), b = rad(k.thigh), dx = k.ankleHalf - BODY.hipHalf, lean = rad(k.lean);
    const ls = Math.sqrt(BODY.shin * BODY.shin - dx * dx / 4), lt = Math.sqrt(BODY.thigh * BODY.thigh - dx * dx / 4);
    /* split: one foot ahead of the hips and the other behind (metres), the rear leg nearly straight. Against a pull from behind, that is what keeps the balance. */
    const far = k.split && Math.sqrt(BODY.thigh * BODY.thigh + BODY.shin * BODY.shin + 2 * BODY.thigh * BODY.shin * Math.cos(rad(k.rearKnee)) - dx * dx - k.split[1] * k.split[1]);
    const fr = frame(lean, k.split ? [0, BODY.ankleH + far, 0] : [0, BODY.ankleH + ls * Math.cos(a) + lt * Math.cos(b), ls * Math.sin(a) - lt * Math.sin(b)]), legs = {}, arms = {}, r = rad(k.raise), t = rad(k.toeOut), ft = footPitch(0);
    for (const side of [-1, 1]) {
      const H = toWorld(fr, [side * BODY.hipHalf, 0, 0]), A = [side * k.ankleHalf, BODY.ankleH, k.split ? k.split[side > 0 ? 1 : 0] : 0];
      legs[side] = { H, A, K: solveElbow(H, A, BODY.thigh, BODY.shin, norm([side * 0.12, 0, 1])), foot: [side * ft[2] * Math.sin(t), ft[1], ft[2] * Math.cos(t)] };
      const G = [side * (BODY.shoulderHalf + k.scap[0]), BODY.shoulderY + k.scap[1], (BODY.shoulderZ || 0) + k.scap[2]], out = Math.sin(rad(k.elbowOut)), c = Math.cos(rad(k.elbowOut));
      const S = toWorld(fr, G), E = add(S, mul(dirWorld(fr, [side * out, -Math.cos(r) * c, Math.sin(r) * c]), BODY.upperArm));
      arms[side] = { side, G, S, E, sc: scapula(G, side, rad(k.upRot), 0) };
    }
    const prep = { k, lean, fr, legs, arms, L0: 0, s0: 0.002 }; prep.L0 = poseTriceps(0, prep).pull;
    const p0 = poseTriceps(0, prep), p1 = poseTriceps(1, prep);
    return Object.assign(prep, { travel: p1.pull, barTop: p0.bar, barBot: p1.bar });   // travel: cable drawn out, which is what lifts the stack
  }
  function poseTriceps(s, prep) {
    const k = prep.k, fr = prep.fr, a = rad(k.raise + lerp(k.bendStart, k.bendEnd, s)), out = { s, lean: prep.lean, fr, sides: {}, legs: prep.legs, head: toWorld(fr, BODY.headC), upRot: rad(k.upRot) };
    for (const side of [-1, 1]) {
      const m = prep.arms[side], dx = k.gripHalf - Math.abs(m.E[0]), q = Math.sqrt(BODY.forearm * BODY.forearm - dx * dx), d = dirWorld(fr, [0, -Math.cos(a) * q, Math.sin(a) * q]);
      out.sides[side] = Object.assign({ W: [side * k.gripHalf, m.E[1] + d[1], m.E[2] + d[2]] }, m);
    }
    const W = out.sides[1].W, L = out.legs[1]; out.bar = [0, W[1], W[2]];
    out.pull = Math.hypot(W[1] - k.pulley[0], W[2] - k.pulley[1]) - prep.L0;
    out.angles = Object.assign(armAngles(out.sides[1], fr), { knee: legAngles(L.H, L.K, L.A), hip: 180 - deg(Math.acos(Math.max(-1, Math.min(1, dot(fr.U, norm(sub(L.K, L.H))))))), lean: deg(prep.lean) });
    return out;
  }

  const KINDS = { row: [prepareRow, poseRow], squat: [prepareSquat, poseSquat], knee: [prepareKnee, poseKnee], hinge: [prepareHinge, (s, p) => hingePose(s, p.k)], ankle: [prepareAnkle, (s, p) => anklePose(s, p.k)],
    thrust: [prepareThrust, (s, p) => thrustPose(s, p.k, p.za)], triceps: [prepareTriceps, poseTriceps] }, PULL = [preparePull, posePull];
  const prepare = (k) => (KINDS[k.type] || PULL)[0](k);
  const pose = (s, prep) => (KINDS[prep.k.type] || PULL)[1](s, prep);

  /* ---------- timing ---------- */
  /* How each stroke is spread over time, picked by `tempo.move` in data.js (no name = 'base'). Each stroke is a list of pushes
     [from, to, share]: moments in the stroke (0 = its phase starts, 1 = its phase ends) and the share of the travel that push covers
     (the shares add up to 1). A push gains and loses speed without a jolt, so overlapping pushes give any profile with position, speed
     and acceleration all continuous: a narrow early push is a quick start; a gap between two is the sticking region, where the leverage is
     worst; a chain of equal ones (steady) is a controlled, even speed. `to` may go past 1: the stroke then settles inside the pause that
     follows, which is how the squeeze and the soft turn-around are made. `from` a little over 0 is the moment of bracing against the load.
     con is always s rising: in the squats and the deadlift that is the way down, and ecc is the push. */
  const steady = (a, b, n) => { const w = 2 * (b - a) / (n + 1), out = []; for (let i = 0; i < n; i++) out.push([a + i * w / 2, a + i * w / 2 + w, 1 / n]); return out; };
  const MOVES = {
    base: { con: [[0, 0.62, 0.42], [0.22, 0.88, 0.34], [0.52, 1.12, 0.24]], ecc: steady(0, 1.06, 4) },
    /* a short first push for the shoulder blades alone; the last third is the hard part: elbows beside the trunk, lats short */
    jalon: { con: [[0, 0.42, 0.13], [0.18, 0.70, 0.43], [0.36, 0.92, 0.22], [0.56, 1.14, 0.22]], ecc: steady(0, 1.06, 5) },
    /* same, and the shoulder blades come together in the pause */
    remo: { con: [[0, 0.42, 0.13], [0.16, 0.69, 0.43], [0.36, 0.92, 0.21], [0.56, 1.16, 0.23]], ecc: steady(0, 1.06, 5) },
    /* down: brakes on the way in; up: out of the hole, slow past parallel, then away, and easy before the knees lock */
    hack: { con: [[0, 0.6, 0.38], [0.22, 0.86, 0.38], [0.5, 1.1, 0.24]], ecc: [[0.02, 0.56, 0.34], [0.24, 0.82, 0.24], [0.44, 1.14, 0.42]] },
    hackProfunda: { con: [[0, 0.56, 0.36], [0.2, 0.82, 0.38], [0.48, 1.1, 0.26]], ecc: [[0.02, 0.54, 0.32], [0.22, 0.8, 0.22], [0.42, 1.14, 0.46]] },
    /* the last degrees are the hardest: it slows down into them */
    extension: { con: [[0, 0.56, 0.38], [0.18, 0.84, 0.36], [0.48, 1.14, 0.26]], ecc: steady(0, 1.06, 5) },
    curl: { con: [[0, 0.54, 0.36], [0.18, 0.80, 0.36], [0.46, 1.14, 0.28]], ecc: steady(0, 1.06, 5) },
    /* up: heaviest at the bottom, where the trunk is flattest, so it starts slowly and the hips finish */
    rumano: { con: [[0, 0.5, 0.26], [0.2, 0.84, 0.44], [0.5, 1.08, 0.30]], ecc: [[0.02, 0.62, 0.32], [0.26, 0.92, 0.42], [0.54, 1.14, 0.26]] },
    gemelo: { con: [[0, 0.58, 0.42], [0.2, 0.84, 0.34], [0.5, 1.12, 0.24]], ecc: steady(0, 1.08, 4) },
    tibial: { con: [[0, 0.64, 0.44], [0.24, 0.92, 0.36], [0.56, 1.16, 0.20]], ecc: steady(0, 1.08, 4) },
    /* off the floor side it starts firmly; the hips finish slowly into the squeeze */
    empuje: { con: [[0, 0.56, 0.36], [0.18, 0.84, 0.38], [0.48, 1.12, 0.26]], ecc: steady(0, 1.06, 5) },
    triceps: { con: [[0, 0.56, 0.38], [0.18, 0.84, 0.36], [0.48, 1.12, 0.26]], ecc: steady(0, 1.06, 5) },
    /* overhead: easy out of the stretch */
    tricepsAlto: { con: [[0, 0.62, 0.36], [0.22, 0.88, 0.38], [0.52, 1.12, 0.26]], ecc: steady(0, 1.08, 5) }
  };
  const moveOf = (tempo) => MOVES[tempo.move] || MOVES.base;
  function covered(stroke, u) {   // share of the stroke done at u
    let s = 0; for (let i = 0; i < stroke.length; i++) { const q = stroke[i]; s += q[2] * smoother((u - q[0]) / (q[1] - q[0])); } return s;
  }
  function pace(stroke, u) {      // its derivative
    let v = 0; for (let i = 0; i < stroke.length; i++) { const q = stroke[i], w = q[1] - q[0], x = (u - q[0]) / w; if (x > 0 && x < 1) v += q[2] * 30 * x * x * (1 - x) * (1 - x) / w; } return v;
  }

  /* Time (0..1 of the cycle) → phase, u (0..1 within the phase), s, and v, its speed (units of s per second at normal speed). */
  function timeline(t, tempo) {
    const con = tempo.con, hold = con + tempo.hold, ecc = hold + tempo.ecc, T = ecc + tempo.stretch, x = (((t % 1) + 1) % 1) * T, M = moveOf(tempo);
    /* the way back of the previous rep may still be settling when this one begins */
    let s = covered(M.con, x / con) - covered(M.ecc, (x - hold) / tempo.ecc) + 1 - covered(M.ecc, (x + T - hold) / tempo.ecc);
    s = s < 1e-9 ? 0 : s > 1 - 1e-9 ? 1 : s;
    const v = pace(M.con, x / con) / con - (pace(M.ecc, (x - hold) / tempo.ecc) + pace(M.ecc, (x + T - hold) / tempo.ecc)) / tempo.ecc;
    if (x < con) return { phase: 'con', u: x / con, s, v };
    if (x < hold) return { phase: 'hold', u: (x - con) / tempo.hold, s, v };
    if (x < ecc) return { phase: 'ecc', u: (x - hold) / tempo.ecc, s, v };
    return { phase: 'stretch', u: (x - ecc) / tempo.stretch, s, v };
  }

  root.KIN = {
    BODY, section, torsoRadius, pushOut, backSurf, frontSurf, frame, toWorld, dirWorld, toLocal,
    solveElbow, gleno, depression, retraction, scapula, prepare, pose, timeline, MOVES,
    v: { add, sub, mul, dot, cross, len, norm, lerp, lerp3, clamp01, smooth, smoother, deg, rad }
  };
})(typeof window !== 'undefined' ? window : globalThis);
