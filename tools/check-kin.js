// Numeric pose checks for every exercise. Usage: node check-kin.js <atlas folder>
const path = process.argv[2];
require(path + '/body.js'); require(path + '/kin.js'); require(path + '/data.js');
const K = globalThis.KIN, D = globalThis.ATLAS_DATA, { BODY, v } = K;
let fails = 0;
const bad = (m) => { fails++; console.log('  FAIL', m); };

function common(key, ex, prep) {
  let fPrev = null, maxSwing = 0;
  for (let i = 0; i <= 40; i++) {
    const s = i / 40, p = K.pose(s, prep), r = p.sides[1];
    if (Math.abs(v.len(v.sub(r.E, r.S)) - BODY.upperArm) > 1e-4) bad('upper arm length at ' + s);
    if (Math.abs(v.len(v.sub(r.W, r.E)) - BODY.forearm) > 1e-4) bad('forearm length at ' + s + ' (hand cannot reach the bar)');
    if (Math.abs(r.W[1] - p.bar[1]) > 1e-9 || Math.abs(r.W[0] - ex.kin.gripHalf) > 1e-9) bad('wrist off the bar at ' + s);
    if (K.torsoRadius(K.toLocal(p.fr, r.E)) < 1.2) bad('elbow inside the torso at ' + s);
    // the elbow's flexion plane must not spin suddenly around the humerus (it would twist the arm skin)
    const u = v.norm(v.sub(r.E, r.S)), w = v.norm(v.sub(r.W, r.E));
    const f = v.norm(v.sub(w, v.mul(u, v.dot(w, u))));
    if (fPrev) { const a = v.deg(Math.acos(Math.max(-1, Math.min(1, v.dot(f, fPrev))))); if (a > maxSwing) maxSwing = a; }
    fPrev = f;
  }
  console.log('  max swing of the elbow plane between phases: ' + maxSwing.toFixed(1) + '°');
  if (maxSwing > 15) bad('elbow flexion plane swings ' + maxSwing.toFixed(1) + '° between adjacent phases');
  // scapula first: the elbow barely bends while the shoulder does most of its travel
  const e0 = K.pose(0, prep).angles.elbow;
  for (let i = 0; i <= 12; i++) {
    const s = i * prep.s0 / 8;
    if ((ex.kin.type === 'row' ? K.retraction(s, prep.s0) <= 0.4 : K.depression(s, prep.s0) <= 0.7) && Math.abs(K.pose(s, prep).angles.elbow - e0) > 6) bad('elbow bends before the scapula at ' + s.toFixed(3));
  }
}

function pulldown(ex, prep) {
  let prevEy = 9;
  for (let i = 0; i <= 20; i++) {
    const s = i / 20, p = K.pose(s, prep), r = p.sides[1];
    if (r.E[1] > prevEy + 1e-6) bad('elbow not descending at ' + s); prevEy = r.E[1];
    const dy = p.bar[1] - p.head[1];
    if (Math.abs(dy) < BODY.headR[1] + 0.02) { const c = p.bar[2] - (p.head[2] + BODY.headR[2]); if (c < 0.015) bad('bar hits the face at ' + s + ' (' + c.toFixed(3) + ')'); }
  }
  const b = K.pose(1, prep), rb = b.sides[1], El = K.toLocal(b.fr, rb.E), Wl = K.toLocal(b.fr, [0, b.bar[1], b.bar[2]]);
  const fa = v.norm(v.sub(rb.W, rb.E)), tilt = v.deg(Math.acos(fa[1]));
  console.log('  bottom: forearm tilt ' + tilt.toFixed(1) + '°, elbow x ' + rb.E[0].toFixed(3) + ', hand x ' + rb.W[0].toFixed(3) + ', bar local y ' + Wl[1].toFixed(3));
  if (tilt > 30) bad('forearm too far from vertical at the bottom');
  if (rb.W[0] - rb.E[0] > 0.12) bad('elbow tucked too far inside the hand');
  if (El[2] < -0.16) bad('elbow behind the torso');
  if (Wl[1] < 0.40 || Wl[1] > 0.53) bad('bar not at the upper chest');
  if (K.torsoRadius(Wl) < 1.0) bad('bar inside the chest');
}

function row(ex, prep) {
  const L = ex.kin.legs, thigh = v.norm(L.thigh), hipToKnee = 0.452;   // the model's thigh length
  const kneeTop = [0, BODY.hipY + thigh[1] * hipToKnee + 0.075, thigh[2] * hipToKnee];
  let prevEz = 9;
  for (let i = 0; i <= 20; i++) {
    const s = i / 20, p = K.pose(s, prep), r = p.sides[1];
    if (r.E[2] > prevEz + 1e-6) bad('elbow not travelling back at ' + s); prevEz = r.E[2];
    if (Math.abs(p.bar[2] - kneeTop[2]) < 0.12 && p.bar[1] - kneeTop[1] < 0.04) bad('bar hits the knees at ' + s);
    if (Math.abs(p.angles.lean) > 12) bad('torso leans too much at ' + s);
  }
  const b = K.pose(1, prep), rb = b.sides[1], El = K.toLocal(b.fr, rb.E), Wl = K.toLocal(b.fr, [0, b.bar[1], b.bar[2]]);
  const pulley = [0, ex.kin.lowPulley[0], ex.kin.lowPulley[1]];
  const cable = v.norm(v.sub(pulley, [0, b.bar[1], b.bar[2]])), fa = v.norm(v.sub(rb.W, rb.E));
  const off = v.deg(Math.acos(Math.max(-1, Math.min(1, v.dot(fa, cable)))));
  console.log('  finish: forearm ' + off.toFixed(1) + '° off the cable line, elbow local z ' + El[2].toFixed(3) + ', elbow y ' + rb.E[1].toFixed(3) + ' vs shoulder ' + rb.S[1].toFixed(3) + ', bar local y ' + Wl[1].toFixed(3));
  if (off > 25) bad('forearm not in line with the cable at the finish');
  if (El[2] > -0.08) bad('elbow does not end behind the torso');
  if (rb.E[1] > rb.S[1] - 0.03) bad('elbow not below the shoulder at the finish');
  if (K.torsoRadius(Wl) < 1.0) bad('bar inside the abdomen');
  if (Wl[1] < 0.22 || Wl[1] > 0.36) bad('bar not at the lower chest / upper abdomen');
  const a = K.pose(0, prep);
  console.log('  start: elbow flexion ' + a.angles.elbow.toFixed(1) + '°, lean ' + a.angles.lean.toFixed(1) + '°, scapula border ' + a.sides[1].sc.spineRoot[0].toFixed(3) + ' → ' + rb.sc.spineRoot[0].toFixed(3) + ' m from the spine');
  if (a.sides[1].sc.spineRoot[0] - rb.sc.spineRoot[0] < 0.03) bad('shoulder blades barely move toward the spine');
}

function squat(ex, prep) {
  const top = K.pose(0, prep), bot = K.pose(1, prep);
  for (let i = 0; i <= 20; i++) {
    const p = K.pose(i / 20, prep);
    for (const sd of [-1, 1]) {
      const L = p.legs[sd];
      if (Math.abs(v.len(v.sub(L.K, L.H)) - BODY.thigh) > 1e-4) bad('thigh length at ' + i / 20);
      if (Math.abs(v.len(v.sub(L.A, L.K)) - BODY.shin) > 1e-4) bad('shin length at ' + i / 20 + ' (feet cannot stay on the platform)');
      if ((L.K[0] - L.A[0]) * sd < -0.02) bad('knee caves inward at ' + i / 20);
    }
  }
  console.log('  top: knee flexion ' + top.angles.knee.toFixed(0) + '°, hip flexion ' + top.angles.hip.toFixed(0) + '°; bottom: knee ' + bot.angles.knee.toFixed(0) + '°, hip ' + bot.angles.hip.toFixed(0) + '°; rail travel ' + prep.travel.toFixed(3) + ' m');
  if (top.angles.knee > 25) bad('legs not nearly straight at the top');
  const [lo, hi] = ex.kin.deep ? [132, 148] : [100, 130];
  if (bot.angles.knee < lo || bot.angles.knee > hi) bad('bottom knee flexion out of the ' + lo + '–' + hi + '° range');
  const L = bot.legs[1], seat = K.toWorld(bot.fr, [BODY.hipHalf, -0.09, -0.06]);
  if (ex.kin.deep && L.K[1] - L.H[1] < 0.28) bad('hips not clearly below the knees');
  if (seat[1] < 0.12) bad('hips too close to the floor');
  const shin = v.norm(v.sub(L.K, L.A)), sole = Math.atan2(ex.kin.footDir[1], ex.kin.footDir[2]) + 26.6 * Math.PI / 180;
  const dorsi = v.deg(Math.atan2(shin[2], shin[1]) + sole);
  console.log('  ankle dorsiflexion at the bottom ' + dorsi.toFixed(0) + '°');
  if (dorsi > 42) bad('ankle bends too far');
  if (bot.angles.hip < 60) bad('hips barely flex at the bottom');
}

function knee(ex, prep) {
  const k = ex.kin, a = K.pose(0, prep), b = K.pose(1, prep), foot0 = Math.min(a.legs[1].A[1], b.legs[1].A[1]);
  for (let i = 0; i <= 20; i++) {
    const p = K.pose(i / 20, prep), L = p.legs[1];
    if (Math.abs(v.len(v.sub(L.K, L.H)) - BODY.thigh) > 1e-4 || Math.abs(v.len(v.sub(L.A, L.K)) - BODY.shin) > 1e-4) bad('leg length at ' + i / 20);
    if (v.len(v.sub(L.K, a.legs[1].K)) > 1e-6) bad('knee drifts off the machine axis at ' + i / 20);
    const inner = 180 - v.deg(Math.acos(v.dot(v.norm(v.sub(L.H, L.K)), v.norm(v.sub(L.A, L.K)))));
    if (Math.abs(inner - p.angles.knee) > 4) bad('knee angle does not match the legs at ' + i / 20);
    let low = 9; for (let j = 0; j <= 20; j++) low = Math.min(low, K.pose(j / 20, prep).legs[1].A[1]);
    if (low < 0.12) bad('feet hit the floor');
  }
  console.log('  knee ' + a.angles.knee + '° → ' + b.angles.knee + '°, hip flexion ' + a.angles.hip.toFixed(0) + '°, elbow ' + a.angles.elbow.toFixed(0) + '°, ankle height ' + foot0.toFixed(2) + ' m');
  if (k.curl ? !(b.angles.knee > a.angles.knee) : !(b.angles.knee < a.angles.knee)) bad('knee moves the wrong way');
}

function hinge(ex, prep) {
  let zPrev = 9;
  for (let i = 0; i <= 20; i++) {
    const p = K.pose(i / 20, prep), L = p.legs[1];
    if (Math.abs(v.len(v.sub(L.K, L.H)) - BODY.thigh) > 1e-4 || Math.abs(v.len(v.sub(L.A, L.K)) - BODY.shin) > 1e-4) bad('leg length at ' + i / 20);
    if (p.fr.o[2] > zPrev + 1e-6) bad('hips not travelling back at ' + i / 20); zPrev = p.fr.o[2];
    const gap = p.bar[2] - p.legFront; if (gap < 0.014 || gap > 0.05) bad('bar off the legs at ' + i / 20 + ' (' + gap.toFixed(3) + ')');
    if (p.angles.elbow > 15) bad('arms bend at ' + i / 20);
    if (Math.abs(p.sides[1].S[2] - p.bar[2]) > 0.2) bad('shoulders too far from over the bar at ' + i / 20);
  }
  /* order: the hips have done more of their way than the knees until the middle, and the bar stays near a vertical line over the foot */
  const a = K.pose(0, prep), b = K.pose(1, prep), part = (s, g) => (g(K.pose(s, prep)) - g(a)) / (g(b) - g(a)); let z0 = 9, z1 = -9;
  for (const s of [0.1, 0.2, 0.3, 0.4]) if (part(s, (p) => p.angles.hip) <= part(s, (p) => p.angles.knee)) bad('knees ahead of the hips at ' + s);
  for (let i = 0; i <= 20; i++) { const z = K.pose(i / 20, prep).bar[2]; z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  if (z1 - z0 > 0.085 || z0 < 0.03) bad('bar path wanders ' + (z1 - z0).toFixed(3) + ' m');
  console.log('  hip ' + a.angles.hip.toFixed(0) + '° → ' + b.angles.hip.toFixed(0) + '°, knee ' + a.angles.knee.toFixed(0) + '° → ' + b.angles.knee.toFixed(0) + '°, hips back ' + (a.fr.o[2] - b.fr.o[2]).toFixed(2) + ' m, bar ' + a.bar[1].toFixed(2) + ' → ' + b.bar[1].toFixed(2) + ' m, shoulder ahead of bar ' + (b.sides[1].S[2] - b.bar[2]).toFixed(2) + ' m');
  if (b.angles.hip < 80 || b.angles.hip > 105) bad('hip flexion at the bottom out of range');
  if (b.angles.knee > 35) bad('knees bend too much for a hinge');
  if (b.bar[1] < 0.24) bad('plates hit the floor');
}

function ankle(ex, prep) {
  const k = ex.kin, off = BODY.ankleZ - (k.pivot === 'ball' ? BODY.ballZ : BODY.heelZ);
  for (let i = 0; i <= 20; i++) {
    const p = K.pose(i / 20, prep), L = p.legs[1], f = v.rad(v.lerp(k.pitchStart, k.pitchEnd, i / 20));
    if (Math.abs(v.len(v.sub(L.K, L.H)) - BODY.thigh) > 1e-4 || Math.abs(v.len(v.sub(L.A, L.K)) - BODY.shin) > 1e-4) bad('leg length at ' + i / 20);
    /* go back from the ankle to the pivot: it must not move */
    const y = L.A[1] - BODY.ankleH * Math.cos(f) + off * Math.sin(f), z = Math.sign(L.A[2]) * Math.hypot(L.A[2], L.A[0] - k.footHalf) - BODY.ankleH * Math.sin(f) - off * Math.cos(f);   // the heel may turn in
    if (Math.abs(y - k.stepY) > 1e-6 || Math.abs(z) > 1e-6 || Math.abs(L.A[0] - k.footHalf) > 0.015) bad('foot slips at ' + i / 20);
    if (p.angles.knee > 12) bad('knees bend at ' + i / 20);
  }
  const a = K.pose(0, prep), b = K.pose(1, prep);
  console.log('  ankle ' + a.angles.ankle.toFixed(0) + '° → ' + b.angles.ankle.toFixed(0) + '°, knee ' + a.angles.knee.toFixed(0) + '°, body rises ' + (b.fr.o[1] - a.fr.o[1]).toFixed(3) + ' m');
  if (k.pivot === 'ball' ? b.angles.ankle < 20 || a.angles.ankle > -15 : b.angles.ankle > -8) bad('ankle range too small');
}

/* The solved pose must change little by little with s: a landmark that leaps shows as a twitch. The pulldown's poses are locked, leaps included. */
function smoothPoses(key, prep) {
  if (key === 'jalon-abierto') return;
  const N = 1500, at = (i) => {
    const p = K.pose(0.5 - 0.5 * Math.cos(Math.PI * i / N), prep), r = p.sides[1], L = p.legs && p.legs[1];
    return Object.assign({ hips: p.fr.o, shoulder: r.S, elbow: r.E, bar: p.bar, head: p.head }, r.sc, L ? { hip: L.H, knee: L.K, ankle: L.A, foot: L.foot } : {});
  };
  let a = at(0), b = at(1), worst = [0, '', 0];
  for (let i = 2; i <= N; i++) { const c = at(i); for (const k in c) { const d = v.len(v.add(v.sub(c[k], v.mul(b[k], 2)), a[k])) * 1000; if (d > worst[0]) worst = [d, k, i / N]; } a = b; b = c; }
  for (let i = 0; i <= 10; i++) { const c = K.pose(i / 10, prep).sides[1].sc; for (const k of ['spineRoot', 'infAngle']) if (K.torsoRadius(c[k]) > 1.12) bad(k + ' stands off the back at ' + i / 10); }
  if (worst[0] > 0.3) bad(worst[1] + ' leaps ' + worst[0].toFixed(1) + ' mm at u ' + worst[2].toFixed(3));
}

/* The loop in time: s stays in 0..1, each stroke only goes one way, the phases mean what they say, and position, speed and acceleration
   are continuous all round, the seam included. */
function timing(key, ex, prep) {
  const T = ex.tempo, total = T.con + T.hold + T.ecc + T.stretch, N = 4000, dt = total / N, tl = [];
  if (T.move && !K.MOVES[T.move]) bad('unknown tempo.move ' + T.move);
  const M = K.MOVES[T.move] || K.MOVES.base;
  ['con', 'ecc'].forEach((k) => { if (Math.abs(M[k].reduce((a, q) => a + q[2], 0) - 1) > 1e-9) bad(k + ' does not cover the whole travel'); });
  for (let i = 0; i <= N; i++) tl.push(K.timeline(i / N, T));
  const start = {}, peak = { con: 0, ecc: 0 }, rest = { hold: 0, stretch: 0 }; let jv = 0, ja = 0, aMax = 0, vv = 0;
  for (let i = 0; i < N; i++) {
    const a = tl[i], b = tl[i + 1], c = tl[(i + 2) % N], z = tl[(i + N - 1) % N];
    if (!(a.phase in start)) start[a.phase] = i;
    if (a.s < 0 || a.s > 1) bad('s out of range at ' + i / N);
    if (a.phase in peak) peak[a.phase] = Math.max(peak[a.phase], Math.abs(a.v));
    if (a.phase in rest && a.v === 0 && a.s === (a.phase === 'hold' ? 1 : 0)) rest[a.phase] += dt;
    if (i > N * 0.02 && a.phase === 'con' && a.v < -1e-9 || a.phase === 'ecc' && a.v > 1e-9) bad('goes the wrong way at ' + (i / N).toFixed(3));
    vv = Math.max(vv, Math.abs((b.s - z.s) / (2 * dt) - a.v));
    const acc = (b.v - a.v) / dt; aMax = Math.max(aMax, Math.abs(acc)); jv = Math.max(jv, Math.abs(b.v - a.v)); ja = Math.max(ja, Math.abs((c.v - 2 * b.v + a.v) / dt));
  }
  if (vv > 0.01) bad('v is not the speed of s (' + vv.toFixed(3) + ')');
  if (jv > 0.03) bad('speed jumps by ' + jv.toFixed(3));
  if (ja > 0.25) bad('acceleration jumps by ' + ja.toFixed(2));
  let t = 0; for (const k of ['con', 'hold', 'ecc', 'stretch']) { if (Math.abs(start[k] / N * total - t) > 2 * dt) bad('phase ' + k + ' starts at the wrong time'); t += T[k]; }
  const atEnd = tl[start.hold].s, atTurn = tl[start.stretch].s;
  if (atEnd < 0.965) bad('the first stroke is not nearly done when the pause starts (' + atEnd.toFixed(3) + ')');
  if (atTurn > 0.035) bad('the way back is not nearly done when its phase ends (' + atTurn.toFixed(3) + ')');
  if (rest.hold < 0.08 || rest.stretch < 0.1) bad('no pause left between strokes');
  const dip = sticking(ex);
  console.log('  timing: peak ' + (peak.con * prep.travel).toFixed(2) + ' / ' + (peak.ecc * prep.travel).toFixed(2) + ' m/s, slowest part of the effort at s ' + dip[0].toFixed(2) + ' (' + Math.round(dip[1] * 100) + '% of its peak), largest acceleration ' + (aMax * prep.travel).toFixed(1) + ' m/s²');
}
/* Distance from a point to the surface of the head, roughly: 1 is on it. */
const headR = (p, q) => { const l = K.toLocal(p.fr, q), c = BODY.headC, r = BODY.headR; return Math.hypot((l[0] - c[0]) / r[0], (l[1] - c[1]) / r[1], (l[2] - c[2]) / r[2]); };
const segDist = (p, a, b) => { const d = v.sub(b, a), t = Math.max(0, Math.min(1, v.dot(v.sub(p, a), d) / v.dot(d, d))); return v.len(v.sub(p, v.add(a, v.mul(d, t)))); };
function legLengths(p, s) { for (const sd of [-1, 1]) { const L = p.legs[sd]; if (Math.abs(v.len(v.sub(L.K, L.H)) - BODY.thigh) > 1e-4 || Math.abs(v.len(v.sub(L.A, L.K)) - BODY.shin) > 1e-4) bad('leg length at ' + s); } }

function thrust(ex, prep) {
  const k = ex.kin; let y = -9, foot = null, gap = 9;
  for (let i = 0; i <= 20; i++) {
    const s = i / 20, p = K.pose(s, prep), L = p.legs[1], r = p.sides[1]; legLengths(p, s);
    if (p.fr.o[1] < y) bad('hips not rising at ' + s); y = p.fr.o[1];
    if (foot && v.len(v.sub(L.A, foot)) > 1e-9) bad('the feet slide at ' + s); foot = L.A;
    if (p.bar[1] < 0.225) bad('the plates go through the floor at ' + s);
    if (p.fr.o[1] - 0.10 < 0.03) bad('the hips rest on the floor at ' + s);
    gap = Math.min(gap, segDist(p.bar, [0, L.H[1], L.H[2]], [0, L.K[1], L.K[2]]));
    for (const q of [r.E, v.lerp3(r.E, r.W, 0.3)]) if (q[2] < k.benchZ + k.edge + 0.03 && q[1] < k.benchY + 0.03) bad('elbow in the bench at ' + s);
  }
  const b = K.pose(1, prep), L = b.legs[1], tib = v.deg(Math.atan2(L.K[2] - L.A[2], L.K[1] - L.A[1]));
  console.log('  top: shin ' + tib.toFixed(1) + '° from vertical, hip ' + b.angles.hip.toFixed(1) + '°, knee ' + b.angles.knee.toFixed(1) + '°; bar to the thigh bone ' + gap.toFixed(3) + ' at least; bottom: hip ' + K.pose(0, prep).angles.hip.toFixed(1) + '°, bar at ' + K.pose(0, prep).bar[1].toFixed(3));
  if (Math.abs(tib) > 3) bad('shins not vertical at the top'); if (b.angles.hip > 8) bad('hips not extended at the top');
  if (gap < 0.12) bad('the bar sinks into the thighs');
}

function triceps(ex, prep) {
  const k = ex.kin, a = K.pose(0, prep), over = k.raise > 90; let bend = 999, head = 9, body = 9, thigh = 9, roll = 0, cable = 9, f0 = null;
  for (let i = 0; i <= 40; i++) {
    const s = i / 40, p = K.pose(s, prep), r = p.sides[1], L = p.legs[1]; legLengths(p, s);
    if (v.len(v.sub(r.E, a.sides[1].E)) > 1e-9 || v.len(v.sub(r.S, a.sides[1].S)) > 1e-9) bad('the arm moves at ' + s);
    if (p.angles.elbow > bend + 1e-6) bad('elbow not extending at ' + s); bend = p.angles.elbow;
    for (let j = 0; j <= 10; j++) { const t = j / 10; head = Math.min(head, headR(p, v.lerp3(r.E, r.W, t)), headR(p, v.lerp3([0, p.bar[1], p.bar[2]], [0.26, p.bar[1], p.bar[2]], t))); }
    const u = v.norm(v.sub(r.E, r.S)), w = v.sub(r.W, r.E), f = v.norm(v.sub(w, v.mul(u, v.dot(w, u)))); f0 = f0 || f;
    roll = Math.max(roll, v.deg(Math.acos(Math.max(-1, Math.min(1, v.dot(f, f0))))));   // the arm must not turn about itself: it would take the three heads with it
    for (let j = 0; j <= 40; j++) cable = Math.min(cable, headR(p, v.lerp3(p.bar, [0, k.pulley[0], k.pulley[1]], j / 40)));
    if (!over) { body = Math.min(body, K.torsoRadius(K.toLocal(p.fr, p.bar))); thigh = Math.min(thigh, segDist([L.H[0], p.bar[1], p.bar[2]], L.H, L.K)); }
  }
  console.log('  elbow ' + a.angles.elbow.toFixed(0) + '° → ' + bend.toFixed(1) + '°, head ' + head.toFixed(2) + ' radii away, cable ' + cable.toFixed(2) + ', the arm turns ' + roll.toFixed(0) + '°' + (over ? '' : ', trunk ' + body.toFixed(2) + ', thigh bone ' + thigh.toFixed(3) + ' m'));
  if (bend < 4) bad('elbow locked: the forearm loses its plane'); if (bend > 20) bad('elbow does not extend');
  if (roll > 20) bad('the arm turns about itself'); if (cable < 1.35) bad('the cable brushes the head');
  if (head < 1.12) bad('bar or forearm in the head'); if (!over && body < 1.1) bad('bar in the trunk'); if (!over && thigh < 0.10) bad('bar in the thighs');
}

/* Slowest moment of the working stroke after its first peak and before the last stretch of it. */
function sticking(ex) {
  const T = ex.tempo, total = T.con + T.hold + T.ecc + T.stretch, up = ex.effortFlip, a = up ? T.con + T.hold : 0, d = up ? T.ecc : T.con; let top = 0, best = [NaN, 1], low = 9;
  for (let i = 0; i <= 200; i++) { const q = K.timeline((a + d * i / 200) / total, T), sp = Math.abs(q.v); if (i < 90 && sp > top) { top = sp; low = 9; } if (i <= 160 && i > 60 && sp < low) { low = sp; best = [q.s, sp / top]; } }
  return best;
}

Object.keys(D.exercises).forEach((key) => {
  const ex = D.exercises[key], prep = K.prepare(ex.kin), before = fails;
  console.log(key + ': travel ' + prep.travel.toFixed(3) + ' m');
  common(key, ex, prep); smoothPoses(key, prep); timing(key, ex, prep);
  (ex.kin.type === 'row' ? row : ex.kin.type === 'squat' ? squat : ex.kin.type === 'knee' ? knee : ex.kin.type === 'hinge' ? hinge : ex.kin.type === 'ankle' ? ankle : ex.kin.type === 'thrust' ? thrust : ex.kin.type === 'triceps' ? triceps : pulldown)(ex, prep);
  console.log(fails === before ? '  OK' : '  ' + (fails - before) + ' FAILS');
});
console.log(fails ? fails + ' FAILS IN TOTAL' : 'ALL OK');
process.exitCode = fails ? 1 : 0;
