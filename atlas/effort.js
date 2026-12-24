/* Atlas Muscular — effort model: how hard each muscle is asked to work through the rep. Pure (Node too), no rendering.

   It is an estimate from statics, not measured activation (EMG), and it never becomes one:

     effort(muscle, t) = share × load of its joint at s × speed factor

   1. LOAD. For each sampled s, K.pose gives the joints. External forces (cable, bar, sled, machine torque, weight of the body segments)
      give the moment the muscles of each joint must hold. Quasi-static: no inertia. What it assumes about each machine is in ASSUME.
   2. SPEED FACTOR. The same load is harder to lift than to hold, and easier to lower than to hold (force-velocity relation). It follows the
      speed of the movement, which is zero wherever two phases meet, so nothing jumps.
   3. SHARE. Muscles of a joint follow the same curve; the share (in data.js, `profile: 'joint:share'`) only ranks them by role:
      1 prime mover, 0.7 synergist, 0.4 support, 0.25 bracing against the other side. They are ranks, not measured percentages.

   Each joint is scaled so that its hardest moment of the loop is 1: curves say WHEN a muscle works hardest, not how two joints compare.
   Left out on purpose: how muscle strength changes with length, inertia, fatigue.

   Joints by exercise type
     pull, row   shoulder (arm down / back) · elbow (flexors) · scapDown · scapBack · spine · grip
     squat       knee · hip · ankle · spine (the sled's push along the back)
     knee        knee
     hinge       hip · spine · shoulder (keeps the bar close) · scapBack · grip
     ankle       ankle
     thrust      hip · knee · spine (between the bench and the hips) · grip
     triceps     elbow (extensors) · shoulderDown (holds the arm down or forward) · shoulderUp (holds it up) · abs · spine · grip */
(function (root) {
  'use strict';
  const K = root.KIN, V = K.v, B = K.BODY, G = 9.81, N = 96;

  const ASSUME = {
    body: 75,                       // kg
    pull: { cable: 50 },            // kg on the stack; an ideal pulley: the pull is the same all the way, along the cable
    row: { cable: 50 },
    squat: { sled: 100 },           // kg on the rails, without friction; the feet push at mid-foot
    knee: { torque: 45 },           // N·m per leg from a ROUND cam: the same at every angle (real machines vary; many use a shaped cam)
    hinge: { bar: 80 }, ankle: { pads: 80 }, thrust: { bar: 100, knee: 20 },
    triceps: { cable: 20, over: 13 },   // kg on the stack; overhead people use about a third less (Maeo 2023)
    brace: 40,                      // N·m the trunk muscles hold on both sides to keep the spine still, on top of what the load asks
    toesOff: 0.2                    // tibialis raise: the floor stops carrying the toes over this first part of the way
  };
  /* Rough strength of each joint, N·m per side. Only their ratio is used, to split work between two joints (leastEffort). */
  const STRENGTH = { shoulder: 100, elbow: 70, hip: 220, knee: 250 };
  const SPEED = { lift: 1, hold: 0.8, lower: 0.6 };
  const TONE = 0.08;                // a working muscle never reads as switched off
  /* Body segments: share of body mass, and centre of mass from the near joint (adult men, de Leva 1996). */
  const SEG = { head: 0.0694, trunk: 0.4346, arm: [0.0271, 0.577], fore: [0.0162, 0.457], hand: 0.0061, thigh: [0.1416, 0.41], shank: [0.0433, 0.446], foot: 0.0137 };

  const moment = (at, about, f) => V.cross(V.sub(at, about), f);
  const weight = (kg) => [0, -kg * G, 0];
  const M = ASSUME.body;
  const armParts = (r) => [[V.lerp3(r.S, r.E, SEG.arm[1]), SEG.arm[0] * M], [V.lerp3(r.E, r.W, SEG.fore[1]), SEG.fore[0] * M], [r.W, SEG.hand * M]];
  const trunkParts = (p) => [[K.toWorld(p.fr, [0, 0.28, 0]), SEG.trunk * M], [p.head, SEG.head * M]];

  /* Hands on a bar and feet on a plate can also push sideways without moving the load, so the forces alone do not say how two joints
     split the work. Usual answer in biomechanics: the sideways force that costs least, the smallest sum of (moment / strength)². */
  function leastEffort(a0, a1, sa, b0, b1, sb) {
    const wa = 1 / (sa * sa), wb = 1 / (sb * sb);
    return -(wa * V.dot(a0, a1) + wb * V.dot(b0, b1)) / (wa * V.dot(a1, a1) + wb * V.dot(b1, b1));
  }

  /* Hack squat. The rails take everything across them, so along them the feet carry the sled and the body. Also gives where and how the
     platform pushes on the foot, which the movement guide draws. */
  function platform(p, k) {
    const L = p.legs[1], U = p.fr.U, F = p.fr.F, push = (ASSUME.squat.sled + M) * G * Math.cos(p.lean) / 2;
    const a = Math.atan2(k.footDir[1], k.footDir[2]) + V.rad(26.6), along = [0, Math.sin(a), Math.cos(a)], up = [0, Math.cos(a), -Math.sin(a)];
    const sole = V.add(L.A, V.add(V.mul(up, -B.ankleH), V.mul(along, 0.05)));     // mid-foot
    const shin = [V.lerp3(L.K, L.A, SEG.shank[1]), weight(SEG.shank[0] * M)], thigh = [V.lerp3(L.H, L.K, SEG.thigh[1]), weight(SEG.thigh[0] * M)], foot = [sole, weight(SEG.foot * M)];
    const f0 = V.mul(U, push), sum = (P, l) => l.reduce((m, q) => m + moment(q[0], P, q[1])[0], 0);
    const h0 = -sum(L.H, [[sole, f0], foot, shin, thigh]), h1 = -moment(sole, L.H, F)[0], k0 = sum(L.K, [[sole, f0], foot, shin]), k1 = moment(sole, L.K, F)[0];
    const q = leastEffort([h0, 0, 0], [h1, 0, 0], STRENGTH.hip, [k0, 0, 0], [k1, 0, 0], STRENGTH.knee);
    const force = V.add(f0, V.mul(F, q));
    return { at: sole, force, demand: { hip: Math.max(0, h0 + q * h1), knee: Math.max(0, k0 + q * k1), ankle: Math.max(0, -moment(sole, L.A, force)[0]), spine: push } };
  }

  /* Hip thrust. The bench holds the upper back and the floor the feet. The upward push on the feet follows from balancing bar and body about the
     edge of the bench; how much they also push forwards or backwards is the split between hip and knee that costs least. */
  function thrust(p) {
    const L = p.legs[1], k = ASSUME.thrust, X = 0, C = K.toWorld(p.fr, [0, 0.36, -0.074]), sole = [L.A[0], 0, L.A[2] + 0.05], g = (P, l) => l.reduce((m, q) => m + moment(q[0], P, q[1])[X], 0);
    const shin = [V.lerp3(L.K, L.A, SEG.shank[1]), weight(SEG.shank[0] * M)], thigh = [V.lerp3(L.H, L.K, SEG.thigh[1]), weight(SEG.thigh[0] * M)], foot = [sole, weight(SEG.foot * M)], leg = [foot, shin, thigh];
    const arms = armParts(p.sides[1]).map((q) => [q[0], weight(q[1])]), upper = trunkParts(p).map((q) => [q[0], weight(q[1] / 2)]).concat(arms), bar = [p.bar, weight(k.bar / 2)];   // one side of the body
    const lift = moment(sole, C, [0, 1, 0])[X], f0 = [0, g(C, leg.concat(upper, [bar])) / -lift, 0], F = [0, -moment(sole, C, [0, 0, 1])[X] / lift, 1];   // F: a push forwards, with the lift that keeps the balance about the bench
    const h0 = -g(L.H, [[sole, f0]].concat(leg)), h1 = -moment(sole, L.H, F)[X], k0 = g(L.K, [[sole, f0], foot, shin]), k1 = moment(sole, L.K, F)[X];
    const q = leastEffort([h0, 0, 0], [h1, 0, 0], STRENGTH.hip, [k0, 0, 0], [k1, 0, 0], STRENGTH.knee), least = (ASSUME.thrust.knee - k0) / k1, held = k1 > 0 ? Math.max(q, least) : Math.min(q, least), force = V.add(f0, V.mul(F, held));
    /* the low back carries what the legs' side does not: moments of the feet, the legs and the bar about it */
    const low = K.toWorld(p.fr, [0, 0.10, -0.03]), spine = -2 * g(low, [[sole, force], bar].concat(leg));
    return { at: sole, force, demand: { hip: Math.max(0, h0 + held * h1), knee: Math.max(0, k0 + held * k1), spine: Math.max(0, spine), grip: 1 } };
  }

  /* Each returns the demand on every joint of one side at pose p. Signs: positive = the muscles listed for that joint must work. */
  const LOADS = {
    arms: function (p, k, kg, pulley, hook) {
      const r = p.sides[1], T = kg * G / 2, dir = V.norm(V.sub(pulley, V.add(p.bar, hook))), F = V.mul(dir, T), X = [1, 0, 0];
      const hum = V.norm(V.sub(r.E, r.S)), fore = V.norm(V.sub(r.W, r.E)), parts = armParts(r);
      const flex = V.norm(V.cross(hum, fore));                                      // axis: + bends the elbow
      const noTwist = (m) => V.sub(m, V.mul(hum, V.dot(m, hum)));                  // turning about the humerus is left to the rotator cuff
      let ms = moment(r.W, r.S, F), me = moment(r.W, r.E, F);
      parts.forEach((q, i) => { const w = weight(q[1]); ms = V.add(ms, moment(q[0], r.S, w)); if (i) me = V.add(me, moment(q[0], r.E, w)); });
      const s0 = noTwist(ms), s1 = noTwist(moment(r.W, r.S, X)), e0 = [-V.dot(me, flex), 0, 0], e1 = [-V.dot(moment(r.W, r.E, X), flex), 0, 0];
      const side = leastEffort(s0, s1, STRENGTH.shoulder, e0, e1, STRENGTH.elbow);
      let trunk = 2 * moment(r.W, p.fr.o, F)[0];
      trunkParts(p).forEach((q) => { trunk += moment(q[0], p.fr.o, weight(q[1]))[0]; });
      return {
        shoulder: V.len(V.add(s0, V.mul(s1, side))), elbow: Math.max(0, e0[0] + side * e1[0]),
        scapDown: Math.max(0, V.dot(F, p.fr.U)), scapBack: Math.max(0, V.dot(F, p.fr.F)), spine: Math.hypot(trunk, ASSUME.brace), grip: T
      };
    },
    pull: (p, k) => LOADS.arms(p, k, ASSUME.pull.cable, [0, 2.12, k.pulleyZ], [0, 0.06, 0]),
    row: (p, k) => LOADS.arms(p, k, ASSUME.row.cable, [0, k.lowPulley[0] - 0.043, k.lowPulley[1] - 0.025], [0, 0, 0.06]),

    thrust: (p) => thrust(p).demand,
    /* Only the elbow moves; the rest holds still against the cable. Moments about the axis across the body: + tips things forwards. */
    triceps: function (p, k) {
      const over = k.raise > 90, r = p.sides[1], T = (over ? ASSUME.triceps.over : ASSUME.triceps.cable) * G / 2, F = V.mul(V.norm(V.sub([0, k.pulley[0], k.pulley[1]], p.bar)), T), parts = armParts(r);
      const flex = V.norm(V.cross(V.sub(r.E, r.S), V.sub(r.W, r.E))), low = K.toWorld(p.fr, [0, 0.10, -0.03]);
      let ms = moment(r.W, r.S, F), me = moment(r.W, r.E, F), trunk = 2 * moment(r.W, low, F)[0];
      parts.forEach((q, i) => { const w = weight(q[1]); ms = V.add(ms, moment(q[0], r.S, w)); if (i) me = V.add(me, moment(q[0], r.E, w)); trunk += 2 * moment(q[0], low, w)[0]; });
      trunkParts(p).forEach((q) => { trunk += moment(q[0], low, weight(q[1]))[0]; });
      /* lifting the arm forward and up turns it the other way (−x) */
      return { elbow: Math.max(0, V.dot(me, flex)), shoulderDown: Math.max(0, -ms[0]), shoulderUp: Math.max(0, ms[0]), abs: Math.hypot(Math.max(0, -trunk), ASSUME.brace), spine: Math.hypot(Math.max(0, trunk), ASSUME.brace), grip: T };
    },

    squat: function (p, k) { return platform(p, k).demand; },

    /* The roller pushes at a right angle to the shin with a constant torque; the weight of the shin and foot adds to it or takes from it. */
    knee: function (p, k) {
      const L = p.legs[1], shin = moment(V.lerp3(L.K, L.A, SEG.shank[1]), L.K, weight(SEG.shank[0] * M))[0] + moment(L.A, L.K, weight(SEG.foot * M))[0];
      return { knee: ASSUME.knee.torque + (k.curl ? -shin : shin) };
    },

    hinge: function (p) {
      const r = p.sides[1], bar = weight(ASSUME.hinge.bar), low = K.toWorld(p.fr, [0, 0.10, -0.03]), hip = p.fr.o;
      const about = (P) => { let m = moment(p.bar, P, bar)[0]; trunkParts(p).forEach((q) => { m += moment(q[0], P, weight(q[1]))[0]; }); armParts(r).forEach((q) => { m += 2 * moment(q[0], P, weight(q[1]))[0]; }); return m; };
      const hang = ASSUME.hinge.bar * G;
      return { hip: Math.max(0, about(hip)), spine: Math.max(0, about(low)), shoulder: Math.max(0, hang * (r.S[2] - p.bar[2])), scapBack: Math.max(0, hang * Math.sin(-p.lean)), grip: hang };
    },

    ankle: function (p, k, s) {
      const A = p.legs[1].A, at = p.legs[1].pivot;                                  // where the foot turns and the floor pushes
      if (k.pivot === 'ball') return { ankle: (ASSUME.ankle.pads + M) * G * Math.abs(A[2] - at[2]) };
      /* Leaning on a wall: the feet carry the body and stop it from sliding, and both forces pull the toes down. */
      const slide = Math.abs(p.fr.o[2] - at[2]) / p.fr.o[1];
      return { ankle: M * G * (Math.max(0, A[2] - at[2]) + slide * (A[1] - at[1])) * V.smooth(s / ASSUME.toesOff) };
    }
  };

  /* Speed factor at a moment of the timeline. A smooth rise and fall over each stroke, zero at both ends. lifts: +1 if s rises when lifting. */
  function speed(lifts, tl) {
    if (tl.phase !== 'con' && tl.phase !== 'ecc') return SPEED.hold;
    const v = Math.sin(Math.PI * V.clamp01(tl.u)), up = (tl.phase === 'con') === (lifts > 0);
    return SPEED.hold + ((up ? SPEED.lift : SPEED.lower) - SPEED.hold) * v;
  }
  /* The hand's grip and the trunk hold without changing length, so for them the speed of the lift makes no difference. */
  const HOLDS = { grip: true, spine: true, abs: true, shoulderDown: true, shoulderUp: true }, pace = (joint, lifts, tl) => (HOLDS[joint] ? SPEED.hold : speed(lifts, tl));
  function sample(curve, s) {
    const x = V.clamp01(s) * N, i = Math.min(N - 1, Math.floor(x)); return curve[i] + (curve[i + 1] - curve[i]) * (x - i);
  }

  /* Everything that does not change during the rep. ex: an entry of ATLAS_DATA.exercises; prep: K.prepare(ex.kin). */
  function model(ex, prep) {
    const k = ex.kin, f = LOADS[k.type || 'pull'], lifts = ex.effortFlip ? -1 : 1, joints = {};
    for (let i = 0; i <= N; i++) { const d = f(K.pose(i / N, prep), k, i / N); for (const j in d) (joints[j] = joints[j] || new Float32Array(N + 1))[i] = d[j]; }
    for (const j in joints) {
      let top = 1e-6;
      for (let i = 0; i < 6 * N; i++) { const tl = K.timeline(i / (6 * N), ex.tempo); top = Math.max(top, sample(joints[j], tl.s) * pace(j, lifts, tl)); }   // with the exercise's own timing
      for (let i = 0; i <= N; i++) joints[j][i] /= top;
    }
    /* The joints of the prime movers: what the lifter feels as "the effort" of the rep. */
    const main = Object.keys(ex.muscles).filter((m) => ex.muscles[m].tier === 3).map((m) => ex.muscles[m].profile).filter((q, i, a) => a.indexOf(q) === i);
    return { lifts, joints, main, parsed: {} };
  }
  /* 'hip:0.7' → { curve, share }. Read once per model, so that nothing is allocated per frame. */
  function parse(m, profile) {
    const p = String(profile).split(':'), curve = m.joints[p[0]] || null;
    return (m.parsed[profile] = { curve, joint: p[0], share: curve ? (p[1] == null ? 1 : +p[1]) : 0 });
  }

  /* Effort 0..1 of a muscle with this profile. tl: { phase, u, s } as K.timeline gives it. */
  function intensity(m, profile, tl) {
    const q = m.parsed[profile] || parse(m, profile);
    return q.curve ? q.share * Math.min(1, TONE + (1 - TONE) * sample(q.curve, tl.s) * pace(q.joint, m.lifts, tl)) : 0;
  }
  /* Effort 0..1 of the rep as a whole: the hardest working prime mover. */
  function drive(m, tl) {
    let top = 0; for (let i = 0; i < m.main.length; i++) top = Math.max(top, intensity(m, m.main[i], tl)); return top;
  }

  root.EFFORT = { model, intensity, drive, speed, ASSUME, SPEED, LOADS, platform, thrust, armParts, trunkParts, SEG };
})(typeof window !== 'undefined' ? window : globalThis);
