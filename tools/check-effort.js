// Checks of the effort model (atlas/effort.js) and of the texts that go with it. Usage: node tools/check-effort.js <atlas folder> [--print]
const path = process.argv[2], print = process.argv.includes('--print');
for (const f of ['body', 'kin', 'data', 'effort']) require(path + '/' + f + '.js');
const K = globalThis.KIN, D = globalThis.ATLAS_DATA, E = globalThis.EFFORT, STEPS = 2000;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL', m); } };

/* What mechanics says about where each joint is loaded most: [exercise, joint, test on { s, phase } of the peak and the curve over s, why]. */
const at = (lo, hi) => (k) => k.s >= lo && k.s <= hi;
const rises = (k) => k.load(1) > k.load(0) && k.lifting;
const KNOWN = [
  ['jalon-abierto', 'shoulder', (k) => k.min / k.max > 0.7 && k.lifting, 'a vertical cable and a fixed grip keep the lever on the shoulder nearly constant'],
  ['jalon-abierto', 'scapBack', at(0.7, 1), 'leaning back gives the vertical cable a forward pull on the shoulder blades, at the end'],
  ['jalon-abierto', 'elbow', at(0.25, 0.75), 'the forearm is most oblique to the pull, elbow outside the hand, half-way down'],
  ['remo-abierto', 'scapBack', (k) => k.min / k.max > 0.9 && k.lifting, 'the cable pulls the shoulder blades forward with the same force all the way'],
  ['remo-abierto', 'elbow', at(0.25, 0.75), 'the elbow is farthest from the line of the cable half-way'],
  ['sentadilla-hack', 'knee', (k) => at(0.6, 1)(k) && rises(k) && k.load(1) > 0.97 * k.max, 'the deeper, the farther the knee is from the line of the push; level at the end, where the hip takes over'],
  ['sentadilla-hack', 'hip', (k) => at(0.8, 1)(k) && rises(k) && k.monotone, 'same for the hip'],
  ['sentadilla-hack-profunda', 'knee', (k) => at(0.55, 1)(k) && rises(k), 'hardest deep, not near the top'],
  ['sentadilla-hack-profunda', 'hip', (k) => at(0.8, 1)(k) && rises(k) && k.monotone, 'the hip takes over at the bottom'],
  ['extension-rodilla', 'knee', (k) => rises(k) && at(0.5, 1)(k) && k.min / k.max > 0.7, 'round cam: constant torque, plus the weight of the shin, largest when it is horizontal'],
  ['curl-femoral-sentado', 'knee', (k) => rises(k) && at(0.5, 1)(k) && k.min / k.max > 0.65, 'round cam: constant torque, minus the weight of the shin, which helps while it is horizontal'],
  ['peso-muerto-rumano', 'hip', (k) => at(0.8, 1)(k) && rises(k) && k.monotone && k.min / k.max < 0.5, 'bar and trunk are farthest from the hip at the bottom'],
  ['peso-muerto-rumano', 'spine', (k) => at(0.8, 1)(k) && k.monotone, 'the back holds more the more it leans'],
  ['elevacion-talones', 'ankle', (k) => at(0, 0.4)(k) && k.load(1) < 0.6 * k.load(0), 'the ankle is farthest behind the ball of the foot with the heel low'],
  ['elevacion-puntas', 'ankle', (k) => at(0.05, 0.4)(k) && k.load(1) < k.load(0.2) && k.load(1) > 0.25, 'the lever over the heel shortens as the toes come up; the floor carries them at rest'],
  ['hip-thrust', 'hip', (k) => at(0, 0.4)(k) && k.load(1) < 0.8 * k.load(0) && k.load(1) > 0.3, 'measured: largest just after turning, smaller towards the top but never zero (Brazil 2021, Otsuka 2021)'],
  ['hip-thrust', 'knee', (k) => k.min > 0.1, 'measured: the knee extensors work all the way (Otsuka 2021)'],
  ['hip-thrust', 'spine', (k) => k.load(1) < k.load(0), 'measured: the low back is loaded most just after turning (Brazil 2021, Otsuka 2021)'],
  ['triceps-polea', 'elbow', (k) => at(0.1, 0.5)(k) && k.load(1) < 0.65 * k.max, 'the forearm crosses the line of the cable near a right angle and lines up with it at the end'],
  ['triceps-sobre-cabeza', 'elbow', (k) => at(0.15, 0.6)(k) && k.load(0) > 0.6 * k.max, 'the cable from low and behind still loads the elbow when it is fully bent']
];

/* Standing with a cable, the body must not tip over: where the floor pushes has to fall between the heels and the balls of the feet. */
function balance(ex) {
  const k = ex.kin, prep = K.prepare(k), V = K.v, M = E.ASSUME.body, kg = k.raise > 90 ? E.ASSUME.triceps.over : E.ASSUME.triceps.cable; let lo = 9, hi = -9, from = 9, to = -9;
  for (let i = 0; i <= 20; i++) {
    const p = K.pose(i / 20, prep), d = V.norm(V.sub([0, k.pulley[0], k.pulley[1]], p.bar)); let mz = 0; const add = (q, w) => { mz += q[2] * w; };
    E.trunkParts(p).forEach((q) => add(q[0], q[1]));
    for (const sd of [1, -1]) {
      const L = p.legs[sd]; E.armParts(p.sides[sd]).forEach((q) => add(q[0], q[1])); from = Math.min(from, L.A[2] - 0.04); to = Math.max(to, L.A[2] + 0.14);
      add(V.lerp3(L.K, L.A, E.SEG.shank[1]), E.SEG.shank[0] * M); add(V.lerp3(L.H, L.K, E.SEG.thigh[1]), E.SEG.thigh[0] * M); add([0, 0, L.A[2] + 0.05], E.SEG.foot * M);
    }
    const at = (mz - kg * (p.bar[2] * d[1] - p.bar[1] * d[2])) / (M - kg * d[1]); lo = Math.min(lo, at); hi = Math.max(hi, at);
  }
  console.log('  balance: floor pushes at z ' + lo.toFixed(3) + ' to ' + hi.toFixed(3) + ', feet ' + from.toFixed(2) + ' to ' + to.toFixed(2)); ok(lo > from && hi < to, 'the figure would tip over');
}

Object.keys(D.exercises).forEach((key) => {
  const ex = D.exercises[key], m = E.model(ex, K.prepare(ex.kin)), T = ex.tempo.con + ex.tempo.hold + ex.tempo.ecc + ex.tempo.stretch, before = fails;
  const muscles = Object.keys(ex.muscles), peak = {}, whole = { 3: 1, 2: 0.7, 1: 0.4 };
  console.log(key);
  muscles.concat('·rep').forEach((mu) => {
    const x = ex.muscles[mu], f = x ? (tl) => E.intensity(m, x.profile, tl) : (tl) => E.drive(m, tl);
    let top = 0, jump = 0, prev = f(K.timeline(1 - 1 / STEPS, ex.tempo));
    for (let i = 0; i <= STEPS; i++) {
      const v = f(K.timeline(i / STEPS, ex.tempo)); if (!(v >= 0 && v <= 1)) { ok(false, mu + ' out of 0..1: ' + v); break; }
      jump = Math.max(jump, Math.abs(v - prev)); prev = v; top = Math.max(top, v);
    }
    /* no steps: at 60 pictures a second nothing may change more than 15% of the scale between two of them */
    ok(jump * STEPS / T / 60 < 0.15, mu + ' jumps: ' + (jump * STEPS / T / 60).toFixed(3) + ' per picture');
    peak[mu] = top;
    if (!x) return;
    const [joint, share] = x.profile.split(':');
    if (x.tier === 0) ok(x.profile === 'none' && top === 0, mu + ' barely takes part but has effort');
    else { ok(m.joints[joint], mu + ': no joint "' + joint + '" in this exercise'); ok(top > 0.98 * share, mu + ' never reaches its share'); ok(+share <= whole[x.tier] + 1e-9, mu + ': share above its role'); }
  });
  const lowest = (t) => Math.min(...muscles.filter((q) => ex.muscles[q].tier === t).map((q) => peak[q])), highest = (t) => Math.max(0, ...muscles.filter((q) => ex.muscles[q].tier === t).map((q) => peak[q]));
  ok(lowest(3) > highest(2) && lowest(3) > highest(1) && (highest(2) === 0 || lowest(2) > highest(1)), 'roles out of order at their peaks');
  KNOWN.filter((q) => q[0] === key).forEach(([, joint, test, why]) => {
    const c = m.joints[joint], k = { s: 0, load: (s) => c[Math.round(s * (c.length - 1))], min: Math.min(...c), max: Math.max(...c), monotone: true };
    let top = 0; for (let i = 0; i < STEPS; i++) { const tl = K.timeline(i / STEPS, ex.tempo), v = E.intensity(m, joint + ':1', tl); if (v > top) { top = v; k.s = tl.s; k.lifting = tl.phase === (ex.effortFlip ? 'ecc' : 'con'); } }
    for (let i = 10; i < c.length; i++) if (c[i] < c[i - 1] - 0.02) k.monotone = false;   // from s 0.1; the Romanian deadlift's bar slips 8 mm at s 0.94
    ok(test(k), joint + ': ' + why); console.log('  ' + joint.padEnd(9) + 'peak at s ' + k.s.toFixed(2) + (k.lifting ? ' lifting' : ' not lifting') + ', load ' + k.load(0).toFixed(2) + ' → ' + k.load(1).toFixed(2) + ' (' + why + ')');
  });
  if (print) for (const j in m.joints) console.log('  ' + j.padEnd(9), Array.from({ length: 26 }, (_, i) => String(Math.round(99 * E.intensity(m, j + ':1', K.timeline(i / 26, ex.tempo)))).padStart(3)).join(''));

  if (ex.kin.type === 'triceps') balance(ex);
  if (ex.kin.type === 'thrust') for (let i = 0; i <= 10; i++) {   // moments of everything about the edge of the bench, one side: they must cancel
    const V = K.v, p = K.pose(i / 10, K.prepare(ex.kin)), L = p.legs[1], C = K.toWorld(p.fr, [0, 0.36, -0.074]), M = E.ASSUME.body, f = E.thrust(p), g = (q, w) => -(q[2] - C[2]) * -w * 9.81;
    let sum = V.cross(V.sub(f.at, C), f.force)[0] + g(p.bar, E.ASSUME.thrust.bar / 2); E.trunkParts(p).forEach((q) => { sum += g(q[0], q[1] / 2); }); E.armParts(p.sides[1]).forEach((q) => { sum += g(q[0], q[1]); });
    sum += g(V.lerp3(L.K, L.A, E.SEG.shank[1]), E.SEG.shank[0] * M) + g(V.lerp3(L.H, L.K, E.SEG.thigh[1]), E.SEG.thigh[0] * M) + g(f.at, E.SEG.foot * M); ok(Math.abs(sum) < 0.5, 'hip thrust out of balance by ' + sum.toFixed(1) + ' N·m at ' + i / 10);
  }

  /* texts */
  const ids = []; ex.findings.forEach((f) => { ids.push(...(f.src || [])); ok(D.levels[f.level], 'unknown level ' + f.level); ok(f.level === 'hipotesis' || f.src.length, 'no source: ' + f.title); if (f.level === 'moderada') ok(f.src.length > 1, 'moderate with one source: ' + f.title); });
  muscles.forEach((q) => ids.push(...(ex.muscles[q].src || [])));
  ids.forEach((id) => ok(D.sources[id], 'unknown source ' + id));
  ok(ex.errors && ex.errors.length >= 3 && ex.errors.every((e) => e.length === 2 && e[0] && e[1]), 'errors missing'); ok(typeof ex.feel === 'string' && ex.feel, 'feel missing');
  /* every "Name year" in a muscle note must be among its sources */
  muscles.forEach((q) => { const x = ex.muscles[q]; (x.note || '').replace(/([A-ZÀ-Ý][a-zà-ÿ]+)(?: Neto)?(?: y cols\.,)? (\d{4})/g, (all, n, y) => {
    const id = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() + y; ok((x.src || []).includes(id), q + ' cites ' + all + ' without linking it'); }); });
  console.log(fails === before ? '  OK' : '  ' + (fails - before) + ' FAILS');
});
const all = JSON.stringify([D.exercises, D.muscles, D.tiers]);
ok(!/—/.test(all), 'em dash in a text');
Object.keys(D.sources).forEach((id) => ok(all.includes('"' + id + '"'), 'source never used: ' + id));
console.log(fails ? fails + ' FAILS IN TOTAL' : 'ALL OK');
process.exitCode = fails ? 1 : 0;
