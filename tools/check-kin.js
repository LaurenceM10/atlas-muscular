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
    if (K.depression(s, prep.s0) <= 0.7 && Math.abs(K.pose(s, prep).angles.elbow - e0) > 6) bad('elbow bends before the scapula at ' + s.toFixed(3));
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
  const a = K.pose(0, prep), b = K.pose(1, prep);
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
    const y = L.A[1] - BODY.ankleH * Math.cos(f) + off * Math.sin(f), z = L.A[2] - BODY.ankleH * Math.sin(f) - off * Math.cos(f);
    if (Math.abs(y - k.stepY) > 1e-6 || Math.abs(z) > 1e-6) bad('foot slips at ' + i / 20);
    if (p.angles.knee > 12) bad('knees bend at ' + i / 20);
  }
  const a = K.pose(0, prep), b = K.pose(1, prep);
  console.log('  ankle ' + a.angles.ankle.toFixed(0) + '° → ' + b.angles.ankle.toFixed(0) + '°, knee ' + a.angles.knee.toFixed(0) + '°, body rises ' + (b.fr.o[1] - a.fr.o[1]).toFixed(3) + ' m');
  if (k.pivot === 'ball' ? b.angles.ankle < 20 || a.angles.ankle > -15 : b.angles.ankle > -8) bad('ankle range too small');
}

Object.keys(D.exercises).forEach((key) => {
  const ex = D.exercises[key], prep = K.prepare(ex.kin), before = fails;
  console.log(key + ': travel ' + prep.travel.toFixed(3) + ' m');
  common(key, ex, prep);
  (ex.kin.type === 'row' ? row : ex.kin.type === 'squat' ? squat : ex.kin.type === 'knee' ? knee : ex.kin.type === 'hinge' ? hinge : ex.kin.type === 'ankle' ? ankle : pulldown)(ex, prep);
  console.log(fails === before ? '  OK' : '  ' + (fails - before) + ' FAILS');
});
console.log(fails ? fails + ' FAILS IN TOTAL' : 'ALL OK');
process.exitCode = fails ? 1 : 0;
