/* Atlas Muscular — machines: one function per kind of equipment, written with the parts of gym.js.
   Loaded after gym.js and before app.js, which calls ATLAS_MACHINES({ gym, THREE, KIN, legPose, sole }) and gets BUILD.

   BUILD[name](ex) returns { group, update(p, lift), foot }.
   - update() places the moving pieces for pose p. It is sampled, not run per frame, and may depend on p and lift only.
   - Every place where the body touches a machine is worked out from K.pose / K.prepare plus the thickness of the body there (the numbers
     in REST, measured on the skin), so that a change in the kinematics moves the pads along.
   - Pieces are fused by E.fuse. Three looks are available, and each one used costs a draw call: solid; fade (see-through when the
     camera looks through it, see VIEW.tower in setCamera); ghost(rule) (see-through by a rule of its own).
   - foot: outlines of what stands on the floor, for its soft shadow. */
(function (root) {
  'use strict';
  root.ATLAS_MACHINES = function (o) {
    const G = o.gym, T = o.THREE, K = o.KIN, V = K.v, { add, sub, mul, norm } = V, F = G.FINISH, PI = Math.PI;
    const SIDES = [-1, 1], v3 = (a) => new T.Vector3(a[0], a[1], a[2]);
    const BUILD = {};

    /* How far the skin is from the skeleton where it rests on something (metres). Pads go a few millimetres further in: foam gives. */
    const REST = {
      back: 0.079,        // from the line of the hips to the shoulder blades, along the back
      head: 0.043,        // the same at the back of the head
      sit: 0.085,         // hip joint → sit bones, seated on a flat seat
      shoulder: 0.574,    // height of the trapezius beside the neck, trunk frame
      shinFront: 0.031, calfBack: 0.052   // axis of the leg → skin near the ankle
    };

    /* ---------- shared assemblies ---------- */
    function framed(g, fr) {   // a group that lives in the trunk's frame
      const c = new T.Group(); c.matrixAutoUpdate = false; g.add(c);
      c.userData.follow = (f) => { c.matrix.makeBasis(v3(f.R), v3(f.U), v3(f.F)); c.matrix.setPosition(f.o[0], f.o[1], f.o[2]); c.matrixWorldNeedsUpdate = true; };
      if (fr) c.userData.follow(fr); return c;
    }
    /* Weight tower: two posts, guide rods and a stack of plates; the top ones rise with the load. face: +1 or −1, the side (z) one reads it from. */
    function tower(g, z, H, face, look, cross) {
      const k = G.kit(g, look), up = new T.Group(); g.add(up); const m = G.kit(up, look), PX = 0.172, PITCH = 0.0375, PH = 0.0345, Y0 = 0.118, N = 17, MOVE = 7, top = Y0 + N * PITCH;
      k.floorTube([-(cross || 0.32), z], [cross || 0.32, z], 0.075, 0.05);
      SIDES.forEach((sd) => {
        k.post(F.frame, sd * PX, z, 0.062, H, 0.045, 0.08);
        k.gusset(F.frame, [sd * (PX + 0.0225), 0.062, z], [sd, 0, 0], [0, 1, 0], 0.06, 0.1, 0.008);
        k.lathe(F.chrome, [sd * 0.075, 0.085, z], [0, 1, 0], [[0.0095, 0], [0.0095, H - 0.11]], 14);
        k.lathe(F.steel, [sd * 0.075, 0.096, z], [0, 1, 0], [[0.017, 0], [0.017, 0.012], [0.0095, 0.014]], 16);
        k.lathe(F.rubber, [sd * 0.075, 0.106, z], [0, 1, 0], [[0.019, 0], [0.021, 0.004], [0.019, 0.010], [0.0095, 0.011]], 16);
        k.lathe(F.steel, [sd * 0.075, H - 0.055, z], [0, 1, 0], [[0.0095, 0], [0.018, 0.002], [0.018, 0.022]], 16);
        SIDES.forEach((f) => { k.bolt([sd * PX, H - 0.012, z + f * 0.0405], [0, 0, f], 0.008); k.bolt([sd * PX, 0.088, z + f * 0.0405], [0, 0, f], 0.007); });
      });
      k.sweep(F.frame, [[-PX - 0.022, H, z], [PX + 0.022, H, z]], { w: 0.08, h: 0.065 });
      k.box(F.frame, [0, 0.083, z], 0.30, 0.026, 0.10);
      for (let i = 0; i < N; i++) {
        const q = i < N - MOVE ? k : m, y = Y0 + PH / 2 + i * PITCH, lbl = String((N - i) * 5);
        q.box(F.iron, [0, y, z], 0.232, PH, 0.104, { round: 0.012, bevel: 0.0035 });
        q.mark(lbl, [face * -0.078, y, z + face * 0.0526], [face, 0, 0], [0, 1, 0], 0.046, 0.026);
        q.lathe(F.shell, [0, y, z + face * 0.0515], [0, 0, face], [[0.0085, 0], [0.0085, 0.0012], [0, 0.0012]], 12);
      }
      const yp = Y0 + PH / 2 + (N - MOVE) * PITCH;   // selector pin, under the last plate that rises
      m.lathe(F.chrome, [0, yp, z + face * 0.05], [0, 0, face], [[0.0055, 0], [0.0055, 0.026], [0, 0.026]], 10);
      m.lathe(F.adjust, [0, yp, z + face * 0.072], [0, 0, face], [[0, 0], [0.011, 0], [0.0165, 0.005], [0.0165, 0.013], [0.011, 0.019], [0, 0.020]], 18, 0.5);
      m.box(F.silver, [0, top + 0.015, z], 0.20, 0.028, 0.085, { round: 0.02 });
      SIDES.forEach((sd) => m.lathe(F.steel, [sd * 0.075, top + 0.029, z], [0, 1, 0], [[0.016, 0], [0.016, 0.012], [0.0095, 0.014]], 16));
      m.lathe(F.steel, [0, top + 0.029, z], [0, 1, 0], [[0.015, 0], [0.015, 0.012], [0.009, 0.016], [0.009, 0.045], [0.0042, 0.052]], 14);
      m.done();
      return { k, hook: top + 0.078, rise: (y) => { up.position.y = y; } };
    }
    /* Padded seat whose top goes through (z0, y0) and (z1, y1), with its steel pan. */
    function seat(k, w, z0, y0, z1, y1, from, to, opt) {
      const a = Math.atan2(y1 - y0, z1 - z0), c = (from + to) / 2, f = { o: [0, y0 + (c - z0) * Math.tan(a), c], X: [1, 0, 0], Y: [0, Math.cos(a), -Math.sin(a)] };
      k.pad(f, w, (to - from) / Math.cos(a), Object.assign({ t: 0.062, r: 0.06 }, opt)); return f;
    }
    /* Shoulder pads with their handles, in the trunk's frame: both sit on the same curved arms. x: distance from the neck; back: how far
       behind the trunk the arms are fixed. */
    function yoke(k, kin, x, back, backY) {
      const h = kin.handles, r = 0.047, y = REST.shoulder + r - 0.004;
      SIDES.forEach((sd) => {
        k.roller([sd * x, y, 0.115], [sd * x, y, -0.105], r);
        k.sweep(F.silver, [[sd * x, y, 0.10], [sd * x, y, 0.165], [sd * (kin.gripHalf - 0.092), h[1] + 0.09, h[2] + 0.006], [sd * (kin.gripHalf - 0.092), h[1], h[2]], [sd * (kin.gripHalf + 0.068), h[1], h[2]]], { r: 0.0125, bend: 0.04 });
        k.grip([sd * (kin.gripHalf - 0.062), h[1], h[2]], [sd * (kin.gripHalf + 0.072), h[1], h[2]], 0.0155);
        if (back) k.sweep(F.silver, [[sd * x, y, -0.09], [sd * x, y, back], [sd * x, backY, back]], { r: 0.017, bend: 0.05 });
      });
      return y;
    }

    /* Tower with an arm at the top that brings the cable forward: it comes down from the wheel C1, runs back to C2 and down to the stack. */
    function highCable(g, TZ, H, pz, C1, C2, R) {
      const PY = C1[1], t = tower(g, TZ, H, -1, G.faded), b = t.k;
      b.sweep(F.frame, [[0, H, TZ + 0.03], [0, H, pz - 0.03]], { w: 0.05, h: 0.085 });
      SIDES.forEach((sd) => { b.gusset(F.frame, [sd * 0.025, H, TZ - 0.04], [sd, 0, 0], [0, 0, -1], 0.10, 0.14, 0.01); });
      b.pulley(C1, R, [0, H - 0.03, C1[2]]); b.pulley(C2, R, [0, H - 0.03, C2[2]]);
      b.wrap(C1, R, PI * 1.04, PI / 2); b.wrap(C2, R, PI / 2, 0); b.cable([0, PY + R, C1[2]], [0, PY + R, C2[2]]);
      b.done(); return t;
    }

    /* ---------- lat pulldown ---------- */
    BUILD.pulldown = function (ex) {
      const kin = ex.kin, g = new T.Group(), k = G.kit(g), hip = K.BODY.hipY, TZ = 0.80, H = 2.16, R = 0.05, PY = H - 0.115, C1 = [0, PY, kin.pulleyZ + R], C2 = [0, PY, TZ - R];
      const t = highCable(g, TZ, H, kin.pulleyZ, C1, C2, R), b = t.k;
      /* seat on its telescopic post, and the thigh rollers on a bent arm between the knees */
      seat(k, 0.42, 0, hip - REST.sit + 0.006, 0.26, hip - 0.066, -0.13, 0.25);
      k.floorTube([0, -0.20], [0, TZ - 0.03], 0.07, 0.05, [0]); k.floorTube([-0.27, -0.10], [0.27, -0.10], 0.07, 0.05);
      k.post(F.frame, 0, 0.06, 0.062, 0.27, 0.07, 0.07); k.sweep(F.silver, [[0, 0.2, 0.06], [0, hip - 0.175, 0.06]], { w: 0.055, h: 0.055, up: [0, 0, 1] });
      k.box(F.frame, [0, hip - 0.168, 0.06], 0.22, 0.014, 0.24); k.knob([0.035, 0.235, 0.06], [1, 0, 0]);
      k.gusset(F.frame, [0, 0.062, 0.095], [0, 0, 1], [0, 1, 0], 0.09, 0.12);
      const ry = hip + 0.146, rz = 0.292;
      k.sweep(F.frame, [[0, 0.062, 0.585], [0, ry, 0.585], [0, ry, rz - 0.03]], { w: 0.045, h: 0.045, bend: 0.10, up: [0, 0, 1] });
      k.sweep(F.shell, [[0, 0.36, 0.585], [0, 0.44, 0.585]], { w: 0.056, h: 0.056, up: [0, 0, 1] }); k.knob([0, 0.40, 0.613], [0, 0, 1]);
      k.sweep(F.chrome, [[-0.24, ry, rz], [0.24, ry, rz]], { r: 0.011 });
      SIDES.forEach((sd) => k.roller([sd * 0.03, ry, rz], [sd * 0.235, ry, rz], 0.052));
      const bar = latBar(g); k.done();
      const c1 = G.link(g), c2 = G.link(g, true);
      return {
        group: g, foot: k.foot.concat(b.foot),
        update: function (p, lift) {
          bar.position.set(p.bar[0], p.bar[1], p.bar[2]); const e = [0, p.bar[1] + 0.082, p.bar[2]];
          c1(e, G.onWheel(C1, R, G.touch(e, C1, R, -1)));
          t.rise(lift); c2([0, t.hook + lift, TZ], [0, PY, TZ]);
        }
      };
    };
    /* Wide bar with bent, rubber-covered ends. Its eye points toward +Y. */
    function latBar(g) {
      const bar = new T.Group(); g.add(bar); const k = G.kit(bar), P = [[-0.63, -0.075, 0], [-0.48, 0, 0], [0.48, 0, 0], [0.63, -0.075, 0]];
      k.sweep(F.chrome, P, { r: 0.0138, bend: 0.09 });
      SIDES.forEach((sd) => { k.sweep(F.knurl, [[sd * 0.30, 0, 0], [sd * 0.462, 0, 0]], { r: 0.0142 }); const e = P[sd < 0 ? 0 : 3], a = P[sd < 0 ? 1 : 2]; k.grip(V.lerp3(a, e, 0.34), V.lerp3(a, e, 1.01), 0.0185); });
      k.lathe(F.steel, [-0.03, 0, 0], [1, 0, 0], [[0.0138, 0], [0.020, 0.002], [0.020, 0.058], [0.0138, 0.060]], 18);
      k.lathe(F.steel, [0, 0.012, 0], [0, 1, 0], [[0.013, 0], [0.013, 0.012], [0.008, 0.016], [0.008, 0.026], [0.012, 0.030], [0.012, 0.050], [0.006, 0.055], [0.006, 0.074], [0, 0.075]], 14);
      k.done(); return bar;
    }

    /* ---------- seated cable row ---------- */
    BUILD.row = function (ex) {
      const kin = ex.kin, g = new T.Group(), k = G.kit(g), hip = K.BODY.hipY, TZ = 1.80, H = 1.58, R = 0.05, L = [0, kin.lowPulley[0], kin.lowPulley[1]], C = [0, H - 0.115, TZ - R];
      const t = tower(g, TZ, H, -1, G.faded), b = t.k;
      b.pulley(C, R, [0, H - 0.02, C[2]]); b.wrap(C, R, PI, 0);
      /* the cable goes under the low wheel and climbs, crossing over, to the top one */
      const dz = C[2] - L[2], dy = C[1] - L[1], psi = Math.atan2(dy, dz) - Math.acos(2 * R / Math.hypot(dz, dy));
      b.wrap(L, R, psi, -PI * 0.78); b.cable(G.onWheel(L, R, psi), G.onWheel(C, R, psi + PI)); b.pulley(L, R, [0, 0.07, L[2]]);
      b.box(F.frame, [0, 0.075, L[2]], 0.09, 0.03, 0.10); b.done();
      /* bench */
      const zs = [-0.16, 0.46], top = hip - 0.071;
      k.pad({ o: [0, top, 0.16], X: [1, 0, 0], Y: [0, 1, 0] }, 0.32, 0.86, { t: 0.065, r: 0.06, seam: 0.12 });
      k.sweep(F.frame, [[0, top - 0.105, -0.24], [0, top - 0.105, 0.56]], { w: 0.06, h: 0.05 });
      zs.forEach((z) => { k.post(F.frame, 0, z, 0.062, top - 0.12, 0.07, 0.07); });
      k.gusset(F.frame, [0, 0.062, zs[0] + 0.035], [0, 0, 1], [0, 1, 0], 0.09, 0.12); k.gusset(F.frame, [0, 0.062, zs[1] - 0.035], [0, 0, -1], [0, 1, 0], 0.09, 0.12);
      k.floorTube([0, -0.20], [0, TZ - 0.03], 0.07, 0.05, []); k.floorTube([-0.27, zs[0]], [0.27, zs[0]], 0.07, 0.05);
      /* foot plates: one under each sole, tilted like the foot, on a cross tube */
      let mid = null;
      SIDES.forEach((sd) => {
        const q = o.sole(o.legPose(kin.legs, sd)); mid = q; const f = { o: add(q.o, mul(q.Y, -0.012)), X: q.X, Y: q.Y };
        k.plate(F.tread, f, [[-0.075, -0.15], [0.075, -0.15], [0.075, 0.15], [-0.075, 0.15]], 0.022, 0.012, 0.003, (x, z) => [x, z]);
        k.box(F.frame, add(q.o, add(mul(q.Y, -0.030), mul(q.Z, 0.0))), 0.05, 0.036, 0.20, { X: q.X, Y: q.Y });
        k.box(F.shell, add(q.o, add(mul(q.Y, 0.008), mul(q.Z, -0.142))), 0.146, 0.04, 0.016, { X: q.X, Y: q.Y, round: 0.006 });   // heel stop
      });
      const c = add(mid.o, mul(mid.Y, -0.062));
      k.sweep(F.frame, [[-Math.abs(c[0]) - 0.03, c[1], c[2]], [Math.abs(c[0]) + 0.03, c[1], c[2]]], { w: 0.045, h: 0.045 });
      k.sweep(F.frame, [[0, 0.062, c[2] + 0.10], [0, c[1] - 0.08, c[2] + 0.06], [0, c[1], c[2]]], { w: 0.05, h: 0.05, bend: 0.08, up: [0, 0, 1] });
      const bar = latBar(g); bar.rotation.x = PI / 2; k.done();
      const c1 = G.link(g), c2 = G.link(g, true);
      return {
        group: g, foot: k.foot.concat(b.foot),
        update: function (p, lift) {
          bar.position.set(p.bar[0], p.bar[1], p.bar[2]); const e = [0, p.bar[1], p.bar[2] + 0.082];
          c1(e, G.onWheel(L, R, G.touch(e, L, R, 1)));
          t.rise(lift); c2([0, t.hook + lift, TZ], [0, C[1], TZ]);
        }
      };
    };

    /* ---------- hack squat ---------- */
    /* Inclined rails, a carriage (back pad, shoulder pads, handles, plates) that rides with the torso, and a fixed, tilted platform. */
    BUILD.hack = function (ex) {
      const kin = ex.kin, g = new T.Group(), k = G.kit(g), prep = K.prepare(kin), fr = K.frame(prep.lean), d = prep.down, hip0 = prep.hip0, RX = 0.165, ROD = -0.255, BEAM = -0.325;
      const at = (tau, x, back) => add(add(hip0, mul(d, tau)), add([x, 0, 0], mul(fr.F, back)));
      const t0 = -0.86, t1 = Math.min(prep.travel + 0.20, (at(0, 0, BEAM)[1] - 0.115) / -d[1]);
      const hi = at(t0, 0, BEAM), lo = at(t1, 0, BEAM), A = prep.ankles[1];
      SIDES.forEach((sd) => {
        const x = sd * RX;
        k.sweep(F.frame, [[x, 0.06, hi[2] - 0.02], [x, hi[1] - 0.02, hi[2] - 0.02], at(t0 + 0.10, x, BEAM), at(t1, x, BEAM)], { w: 0.05, h: 0.075, bend: 0.12, up: [0, 0, -1] });
        k.sweep(F.chrome, [at(t0 + 0.06, x, ROD), at(t1 - 0.01, x, ROD)], { r: 0.0165, n: 18 });
        [t0 + 0.075, t1 - 0.025].forEach((q) => k.box(F.frame, at(q, x, (ROD + BEAM) / 2 + 0.008), 0.045, 0.03, 0.10, { Y: d, X: [1, 0, 0] }));
        k.lathe(F.rubber, at(t1 - 0.045, x, ROD), mul(d, -1), [[0.018, 0], [0.028, 0.002], [0.028, 0.026], [0.018, 0.03]], 18);
        k.weld(F.frame, [x, 0.062, hi[2] - 0.02], [0, 1, 0], 0.05, 0.075);
        k.gusset(F.frame, [x, 0.062, hi[2] + 0.0175], [0, 0, 1], [0, 1, 0], 0.12, 0.16);
        k.floorTube([x, hi[2] - 0.10], [x, A[2] + 0.14], 0.06, 0.05, [1]);
        k.sweep(F.frame, [at(t1 - 0.02, x, BEAM - 0.02), [x, 0.05, at(t1, x, BEAM)[2] - 0.02]], { w: 0.05, h: 0.05, up: [0, 0, 1] });
      });
      k.sweep(F.frame, [[-RX, hi[1] - 0.10, hi[2] - 0.02], [RX, hi[1] - 0.10, hi[2] - 0.02]], { w: 0.05, h: 0.05 });
      k.floorTube([-0.36, hi[2] - 0.02], [0.36, hi[2] - 0.02], 0.07, 0.05); k.floorTube([-0.36, A[2] + 0.10], [0.36, A[2] + 0.10], 0.07, 0.05);
      /* platform: one wide plate under both soles, tilted like the feet, with a stiffening rim */
      const q = o.sole({ s: 'L', ankleW: [0, A[1], A[2]], dir: [0, kin.footDir[1], kin.footDir[2]] }), PW = 0.62, PL = 0.50, c = add(q.o, mul(q.Z, -0.015)), P = (x, y, z) => add(c, add([x, 0, 0], add(mul(q.Y, y), mul(q.Z, z))));
      k.plate(F.tread, { o: P(0, -0.012, 0), X: [1, 0, 0], Y: q.Y }, [[-PW / 2, -PL / 2], [PW / 2, -PL / 2], [PW / 2, PL / 2], [-PW / 2, PL / 2]], 0.02, 0.012, 0.003, (x, z) => [x, z]);
      SIDES.forEach((sd) => {
        k.sweep(F.frame, [P(sd * 0.25, -0.034, -PL / 2 + 0.03), P(sd * 0.25, -0.034, PL / 2 - 0.03)], { w: 0.045, h: 0.044, up: q.Y });
        [-0.17, 0.17].forEach((z) => { const a = P(sd * 0.25, -0.05, z); if (a[1] > 0.10) { k.sweep(F.frame, [[a[0], 0.010, a[2]], a], { w: 0.045, h: 0.045, up: [0, 0, 1] }); k.sweep(F.shell, [[a[0], 0, a[2]], [a[0], 0.022, a[2]]], { w: 0.05, h: 0.05, up: [0, 0, 1] }); } });
        k.floorTube([sd * 0.25, P(0, 0, -0.17)[2] - 0.04], [sd * 0.25, A[2] + 0.12], 0.045, 0.04, [0]);
      });
      k.sweep(F.frame, [P(-0.25, -0.034, 0.17), P(0.25, -0.034, 0.17)], { w: 0.04, h: 0.04, up: q.Y });
      /* carriage */
      const car = framed(g), m = G.kit(car), hw = 0.095;
      m.pad({ o: [0, 0.31, -REST.back], X: [1, 0, 0], Y: [0, 0, 1] }, 0.36, 0.66, { t: 0.07, r: 0.06, seam: -0.16 });   // the frame's third axis points up the back
      m.pad({ o: [0, 0.80, -REST.head], X: [1, 0, 0], Y: [0, 0, 1] }, 0.22, 0.15, { t: 0.06, r: 0.045 });
      m.box(F.silver, [0, 0.79, -REST.head - 0.10], 0.07, 0.10, 0.06);
      SIDES.forEach((sd) => {
        m.sweep(F.silver, [[sd * hw, -0.05, -0.19], [sd * hw, 0.80, -0.19]], { w: 0.045, h: 0.05, up: [0, 0, 1] });
        [0.02, 0.56].forEach((y) => { m.box(F.silver, [sd * RX, y, ROD], 0.066, 0.11, 0.062, { round: 0.014 }); m.sweep(F.silver, [[sd * (hw - 0.01), y, -0.205], [sd * (RX + 0.01), y, -0.225]], { w: 0.04, h: 0.05 }); [-0.03, 0.03].forEach((e) => m.bolt([sd * (RX + 0.033), y + e, ROD], [sd, 0, 0], 0.007)); });
        /* plates low and behind the rails, clear of the hips */
        m.sweep(F.silver, [[sd * hw, 0.24, -0.20], [sd * 0.232, 0.24, -0.20], [sd * 0.232, 0.24, -0.41]], { w: 0.04, h: 0.055, bend: 0.045 });
        m.lathe(F.chrome, [sd * 0.232, 0.24, -0.40], [sd, 0, 0], [[0.036, 0], [0.036, 0.022], [0.0245, 0.022], [0.0245, 0.205], [0.021, 0.208], [0, 0.208]], 22);
        m.disc([sd * 0.274, 0.24, -0.40], [sd, 0, 0], 0.20, 0.036, '20 KG'); m.disc([sd * 0.312, 0.24, -0.40], [sd, 0, 0], 0.20, 0.036, '20 KG');
        m.lathe(F.shell, [sd * 0.331, 0.24, -0.40], [sd, 0, 0], [[0.0245, 0], [0.040, 0], [0.040, 0.020], [0.0245, 0.022]], 20);
      });
      yoke(m, kin, 0.128, -0.19, 0.60); m.done(); k.done();
      return { group: g, foot: k.foot, update: (p) => car.userData.follow(p.fr) };
    };

    /* ---------- seated leg extension and seated leg curl ---------- */
    /* Both have a backrest, a short seat, a lever that turns about the knee and a stack behind. Extension: the roller sits on the front of
       the ankles. Curl: behind them, with a pad holding the thighs down, and a see-through seat, because the hamstrings are pressed on it. */
    BUILD.knee = function (ex) {
      const kin = ex.kin, g = new T.Group(), k = G.kit(g), prep = K.prepare(kin), Y = kin.hipY, curl = kin.curl, p0 = K.pose(0, prep), knee = p0.legs[1].K, TZ = -0.88, H = 1.37, R = 0.05, X = -0.285;
      const t = tower(g, TZ, H, 1, G.faded), b = t.k, C = [0, H - 0.115, TZ - R];
      b.pulley(C, R, [0, H - 0.02, C[2]]); b.wrap(C, R, 0, PI); b.cable([0, C[1], TZ - 2 * R], [0, 0.16, TZ - 2 * R]);
      b.box(F.frame, [0, 0.12, TZ - 0.09], 0.09, 0.11, 0.09); b.done();
      const under = Y - 0.185, front = knee[2] - 0.14, sk = curl ? G.kit(g, G.ghost('seat', () => 0.74)) : k;
      seat(sk, 0.42, 0, Y - REST.sit + (curl ? 0.010 : 0.005), 0.26, Y - 0.045, -0.13, front, { bare: curl });
      /* fixed frame: spine on the floor, post, a cradle under the seat and the arm that holds the knee axle, on the right side */
      k.floorTube([0, TZ + 0.03], [0, knee[2] + 0.06], 0.07, 0.05, []); k.floorTube([-0.33, knee[2] + 0.02], [0.33, knee[2] + 0.02], 0.07, 0.05);
      k.sweep(F.frame, [[0, 0.062, 0.02], [0, under - 0.02, 0.02]], { w: 0.07, h: 0.09, up: [0, 0, 1] }); k.weld(F.frame, [0, 0.062, 0.02], [0, 1, 0], 0.07, 0.09);
      k.gusset(F.frame, [0, 0.062, 0.065], [0, 0, 1], [0, 1, 0], 0.11, 0.15); k.gusset(F.frame, [0, 0.062, -0.025], [0, 0, -1], [0, 1, 0], 0.11, 0.15);
      SIDES.forEach((sd) => k.sweep(F.frame, [[sd * 0.17, under, -0.13], [sd * 0.17, under, front - 0.05]], { w: 0.035, h: 0.04 }));
      [-0.10, front - 0.09].forEach((z) => k.sweep(F.frame, [[-0.17, under, z], [0.17, under, z]], { w: 0.04, h: 0.04 }));
      k.sweep(F.frame, [[-0.15, under, 0.02], [X - 0.012, under, 0.02], [X - 0.012, under, knee[2] - 0.02], [X - 0.012, knee[1], knee[2]]], { w: 0.042, h: 0.05, bend: 0.09, up: [0, 1, 0] });
      k.sweep(F.frame, [[X - 0.012, under, 0.06], [X - 0.012, under, -0.40], [X - 0.012, under - 0.12, TZ + 0.06], [-0.18, under - 0.12, TZ]], { w: 0.042, h: 0.05, bend: 0.12 });   // carries the cable to the stack
      /* backrest */
      const back = framed(g, prep.fr), m = G.kit(back);
      m.pad({ o: [0, 0.345, -REST.back], X: [1, 0, 0], Y: [0, 0, 1] }, 0.40, 0.62, { t: 0.07, r: 0.065, seam: -0.14 });
      m.sweep(F.frame, [[0, 0.56, -0.19], [0, -0.05, -0.19], [0, -0.19, -0.10]], { w: 0.075, h: 0.05, bend: 0.14, up: [0, 0, 1] });
      [0.12, 0.48].forEach((y) => m.box(F.frame, [0, y, -0.172], 0.22, 0.05, 0.022)); m.done();
      k.knob([0.036, under - 0.05, 0.02], [1, 0, 0]);
      /* handles beside the hips */
      SIDES.forEach((sd) => {
        const h = kin.handles, x = kin.gripHalf, e = sd * (x + 0.095);
        k.sweep(F.silver, [[sd * 0.17, under, h[2]], [e, under, h[2]], [e, h[1], h[2]], [sd * (x - 0.060), h[1], h[2]]], { r: 0.0128, bend: 0.045 });
        k.grip([sd * (x - 0.062), h[1], h[2]], [sd * (x + 0.066), h[1], h[2]], 0.0155);
      });
      if (curl) {   // thigh pad, on an arm that swings from the side post
        const q = add(p0.legs[1].H, mul(prep.T, 0.315)), r = 0.052, y = q[1] + 0.093 + r - 0.003;
        k.roller([-0.235, y, q[2]], [0.235, y, q[2]], r); k.sweep(F.silver, [[0.22, y, q[2]], [X, y, q[2]], [X - 0.012, knee[1] + 0.03, knee[2] - 0.015]], { r: 0.0165, bend: 0.06 });
        k.knob([X - 0.03, knee[1] + 0.055, knee[2] - 0.02], [-1, 0, 0]);
      }
      k.lathe(F.steel, [X - 0.045, knee[1], knee[2]], [1, 0, 0], [[0, 0], [0.024, 0], [0.026, 0.003], [0.026, 0.062], [0, 0.062]], 22);
      k.done(); if (curl) sk.done();
      /* lever, in its own frame: X across, Y out of the shin, −Z along it */
      const lev = new T.Group(); lev.matrixAutoUpdate = false; g.add(lev); const l = G.kit(lev), LX = X + 0.034, d = curl ? 0.36 : 0.385, r = 0.047, off = curl ? -(REST.calfBack + r - 0.004) : REST.shinFront + r - 0.004;
      const cam = []; for (let i = 0; i < 14; i++) { const a = PI * 2 * i / 14, q = 0.066 + 0.016 * Math.cos(a - 0.6); cam.push([q * Math.cos(a), q * Math.sin(a)]); }
      l.plate(F.silver, { o: [LX - 0.012, 0, 0], X: [0, 1, 0], Y: [1, 0, 0] }, cam, 0.05, 0.012, 0.003);
      l.lathe(F.steel, [LX, 0, 0], [1, 0, 0], [[0.030, 0], [0.030, 0.010], [0.018, 0.013], [0, 0.013]], 22);
      for (let i = 0; i < 5; i++) { const a = -2.5 + i * 0.42; l.lathe(F.shell, [LX + 0.0002, 0.058 * Math.cos(a), 0.058 * Math.sin(a)], [1, 0, 0], [[0.006, 0], [0.006, 0.0008], [0, 0.0008]], 10); }
      l.sweep(F.silver, [[LX - 0.004, 0, 0.02], [LX - 0.004, 0, -0.16], [LX - 0.004, off, -d + 0.075], [LX - 0.004, off, -d - 0.02]], { w: 0.045, h: 0.03, bend: 0.12, up: [1, 0, 0] });
      l.sweep(F.shell, [[LX - 0.004, off * 0.55, -d + 0.155], [LX - 0.004, off * 0.8, -d + 0.108]], { w: 0.056, h: 0.041, up: [1, 0, 0] });
      l.sweep(F.chrome, [[LX - 0.01, off, -d], [0.262, off, -d]], { r: 0.0125 }); l.roller([-0.232, off, -d], [0.25, off, -d], r); l.done();
      const c2 = G.link(g, true), M = new T.Matrix4();
      return {
        group: g, foot: k.foot.concat(b.foot),
        update: function (p, lift) {
          M.makeBasis(v3([1, 0, 0]), v3(p.shinFront), v3(mul(p.shinDir, -1))); lev.matrix.copy(M).setPosition(0, knee[1], knee[2]); lev.matrixWorldNeedsUpdate = true;
          t.rise(lift); c2([0, t.hook + lift, TZ], [0, C[1], TZ]);
        }
      };
    };

    /* ---------- barbell ---------- */
    /* Olympic bar with iron plates; the plates turn see-through from the side, where they would cover the legs. */
    function barbell(padded) {
      const g = new T.Group(), k = G.kit(g), pk = G.kit(g, G.ghost('plates', (yaw) => 0.8 * V.smooth((Math.abs(Math.sin(yaw)) - 0.86) / 0.11)));
      k.sweep(F.chrome, [[-0.655, 0, 0], [0.655, 0, 0]], { r: 0.0137, n: 18 });
      SIDES.forEach((sd) => {
        k.sweep(F.knurl, [[sd * 0.16, 0, 0], [sd * 0.435, 0, 0]], { r: 0.0142, n: 18 }); k.sweep(F.knurl, [[sd * 0.445, 0, 0], [sd * 0.60, 0, 0]], { r: 0.0142, n: 18 });
        k.lathe(F.steel, [sd * 0.64, 0, 0], [sd, 0, 0], [[0.0137, 0], [0.030, 0.002], [0.037, 0.006], [0.037, 0.018], [0.0252, 0.022]], 26);
        k.lathe(F.chrome, [sd * 0.66, 0, 0], [sd, 0, 0], [[0.0252, 0], [0.0252, 0.33], [0.022, 0.335], [0.010, 0.335], [0.010, 0.330], [0, 0.330]], 26);
        k.lathe(F.shell, [sd * 0.771, 0, 0], [sd, 0, 0], [[0.0255, 0], [0.041, 0], [0.043, 0.004], [0.043, 0.022], [0.041, 0.026], [0.0255, 0.026]], 22);   // collar, with its lever
        k.sweep(F.adjust, [[sd * 0.778, 0.036, 0.010], [sd * 0.790, 0.052, 0.004]], { w: 0.02, h: 0.012, up: [0, 0, 1] });
        pk.disc([sd * 0.683, 0, 0], [sd, 0, 0], 0.225, 0.038, '20 KG'); pk.disc([sd * 0.722, 0, 0], [sd, 0, 0], 0.225, 0.036, '20 KG'); pk.disc([sd * 0.755, 0, 0], [sd, 0, 0], 0.145, 0.028, '10 KG');
      });
      if (padded) {   // foam sleeve, slit along the back, so that the bar does not dig into the hips
        k.lathe(F.shell, [-0.215, 0, 0], [1, 0, 0], [[0.0145, 0], [0.038, 0], [0.044, 0.005], [0.045, 0.012], [0.045, 0.418], [0.044, 0.425], [0.038, 0.430], [0.0145, 0.430]], 30, 0.5);
        SIDES.forEach((sd) => k.lathe(F.piping, [sd * 0.182, 0, 0], [1, 0, 0], [[0.0452, -0.011], [0.0462, -0.009], [0.0462, 0.009], [0.0452, 0.011]], 30, 0.5));
      }
      k.done(); pk.done();
      return { group: g, foot: [], update: (p) => { g.position.set(p.bar[0], p.bar[1], p.bar[2]); } };
    }
    BUILD.barbell = () => barbell(false);

    /* ---------- hip thrust: the same bar with a foam pad, and a bench across the upper back ---------- */
    BUILD.thrust = function (ex) {
      const kin = ex.kin, g = new T.Group(), k = G.kit(g), D = 0.32, W = 1.06, top = kin.benchY, z1 = kin.benchZ + kin.edge, zc = z1 - D / 2, bar = barbell(true); g.add(bar.group);
      k.pad({ o: [0, top, zc], X: [1, 0, 0], Y: [0, 1, 0] }, W, D, { t: 0.085, r: 0.05, crown: 0.003, seam: 0, seamAxis: 'x' });
      SIDES.forEach((sd) => {
        const x = sd * (W / 2 - 0.13);
        k.sweep(F.frame, [[x, top - 0.122, zc - D / 2 + 0.03], [x, top - 0.122, zc + D / 2 - 0.03]], { w: 0.06, h: 0.045 });
        k.post(F.frame, x, zc, 0.062, top - 0.144, 0.06, 0.06);
        k.gusset(F.frame, [x, 0.062, zc + 0.03], [0, 0, 1], [0, 1, 0], 0.07, 0.10); k.gusset(F.frame, [x, 0.062, zc - 0.03], [0, 0, -1], [0, 1, 0], 0.07, 0.10);
        k.floorTube([x, zc - 0.21], [x, zc + 0.21], 0.06, 0.05);
      });
      k.sweep(F.frame, [[-(W / 2 - 0.16), 0.17, zc], [W / 2 - 0.16, 0.17, zc]], { w: 0.045, h: 0.045 });
      k.done();
      return { group: g, foot: k.foot, update: (p) => bar.update(p) };
    };

    /* ---------- triceps at the cable ---------- */
    /* Short straight bar on a swivel. Its eye points toward +Y, where the cable pulls. */
    function shortBar(g) {
      const bar = new T.Group(); bar.matrixAutoUpdate = false; g.add(bar); const k = G.kit(bar);
      k.sweep(F.chrome, [[-0.265, 0, 0], [0.265, 0, 0]], { r: 0.0138, n: 18 });
      SIDES.forEach((sd) => {
        k.sweep(F.knurl, [[sd * 0.085, 0, 0], [sd * 0.250, 0, 0]], { r: 0.0142, n: 18 });
        k.lathe(F.shell, [sd * 0.252, 0, 0], [sd, 0, 0], [[0.0138, 0], [0.020, 0.001], [0.021, 0.004], [0.021, 0.014], [0.018, 0.018], [0, 0.018]], 20);
      });
      k.lathe(F.steel, [-0.03, 0, 0], [1, 0, 0], [[0.0138, 0], [0.020, 0.002], [0.020, 0.058], [0.0138, 0.060]], 18);
      k.lathe(F.steel, [0, 0.012, 0], [0, 1, 0], [[0.013, 0], [0.013, 0.012], [0.008, 0.016], [0.008, 0.026], [0.012, 0.030], [0.012, 0.050], [0.006, 0.055], [0.006, 0.074], [0, 0.075]], 14);
      k.done();
      return (p, to) => {   // turns so that the eye looks at the wheel
        const Y = norm(sub(to, p)), Z = V.cross([1, 0, 0], Y); bar.matrix.makeBasis(v3([1, 0, 0]), v3(Y), v3(Z)); bar.matrix.setPosition(p[0], p[1], p[2]); bar.matrixWorldNeedsUpdate = true; return add(p, mul(Y, 0.082));
      };
    }
    BUILD.pushdown = function (ex) {
      const kin = ex.kin, g = new T.Group(), R = 0.05, H = kin.pulley[0] + 0.115, TZ = kin.pulley[1] + 0.46, C1 = [0, kin.pulley[0], kin.pulley[1]], C2 = [0, C1[1], TZ - R];
      const t = highCable(g, TZ, H, C1[2] - R, C1, C2, R), hold = shortBar(g), c1 = G.link(g), c2 = G.link(g, true);
      return {
        group: g, foot: t.k.foot,
        update: function (p) { const e = hold(p.bar, C1); c1(e, G.onWheel(C1, R, G.touch(e, C1, R, -1))); t.rise(p.pull); c2([0, t.hook + p.pull, TZ], [0, C1[1], TZ]); }
      };
    };
    /* The same with the wheel low and behind: the cable passes under it, climbs the tower and comes down to the stack. */
    BUILD.lowCable = function (ex) {
      const kin = ex.kin, g = new T.Group(), R = 0.05, L = [0, kin.pulley[0], kin.pulley[1]], TZ = L[2] - 0.30, H = 1.62, C = [0, H - 0.115, TZ + R];
      const t = tower(g, TZ, H, 1, G.faded), b = t.k, dz = C[2] - L[2], dy = C[1] - L[1], psi = Math.atan2(dy, dz) + Math.acos(2 * R / Math.hypot(dz, dy));
      b.pulley(C, R, [0, H - 0.02, C[2]]); b.wrap(C, R, 0, PI);
      b.wrap(L, R, psi, PI * 1.83); b.cable(G.onWheel(L, R, psi), G.onWheel(C, R, psi - PI)); b.pulley(L, R, [0, L[1], TZ + 0.02]);
      b.sweep(F.frame, [[-0.172, L[1], TZ], [0.172, L[1], TZ]], { w: 0.05, h: 0.06 }); b.done();
      const hold = shortBar(g), c1 = G.link(g), c2 = G.link(g, true);
      return {
        group: g, foot: b.foot,
        update: function (p) { const e = hold(p.bar, L); c1(e, G.onWheel(L, R, G.touch(e, L, R, -1))); t.rise(p.pull); c2([0, t.hook + p.pull, TZ], [0, C[1], TZ]); }
      };
    };


    /* ---------- standing calf machine ---------- */
    /* A step under the balls of the feet, shoulder pads on a carriage that slides up two posts, and the stack between them. */
    BUILD.calf = function (ex) {
      const kin = ex.kin, g = new T.Group(), TZ = 0.60, H = 2.12, R = 0.045, C = [0, H - 0.10, TZ - R], S = kin.stepY, local = TZ - kin.hipZ, t = tower(g, TZ, H, -1, G.faded, 0.36), b = t.k, k = G.kit(g);
      b.pulley(C, R, [0, H - 0.02, C[2]]); b.wrap(C, R, PI, 0); b.cable([0, C[1], TZ - 2 * R], [0, C[1] - 0.10, TZ - 2 * R]);
      /* step: rubber tread with a rounded nose on a steel frame */
      const z0 = -0.013, z1 = 0.25, zc = (z0 + z1) / 2;
      k.box(F.tread, [0, S - 0.012, zc], 0.60, 0.026, z1 - z0, { round: 0.02, bevel: 0.010, uv: (x, z) => [x, z] });
      k.sweep(F.frame, [[-0.28, S - 0.049, z0 + 0.05], [0.28, S - 0.049, z0 + 0.05]], { w: 0.05, h: 0.045 }); k.sweep(F.frame, [[-0.28, S - 0.049, z1 - 0.04], [0.28, S - 0.049, z1 - 0.04]], { w: 0.05, h: 0.045 });
      SIDES.forEach((sd) => {
        k.floorTube([sd * 0.235, z0 - 0.09], [sd * 0.235, TZ - 0.04], 0.055, 0.05, [0]);
        [z0 + 0.05, z1 - 0.04].forEach((z) => { k.sweep(F.frame, [[sd * 0.235, 0.05, z], [sd * 0.235, S - 0.06, z]], { w: 0.05, h: 0.05, up: [0, 0, 1] }); k.weld(F.frame, [sd * 0.235, 0.062, z], [0, 1, 0], 0.05, 0.05); });
      });
      b.done(); k.done();
      const car = framed(g), m = G.kit(car, G.faded), y = REST.shoulder + 0.043;
      yoke(m, kin, 0.13, 0, 0);
      SIDES.forEach((sd) => {
        m.sweep(F.silver, [[sd * 0.13, y, 0.10], [sd * 0.13, y + 0.02, 0.26], [sd * 0.172, y + 0.02, local - 0.12], [sd * 0.172, y + 0.02, local - 0.02]], { w: 0.04, h: 0.05, bend: 0.10 });
        m.box(F.silver, [sd * 0.172, y + 0.02, local], 0.074, 0.15, 0.112, { round: 0.016 });
        [-0.05, 0.05].forEach((e) => m.bolt([sd * 0.209, y + 0.02 + e, local], [sd, 0, 0], 0.008));
      });
      m.sweep(F.silver, [[-0.16, y + 0.02, local - 0.075], [0.16, y + 0.02, local - 0.075]], { w: 0.035, h: 0.05 }); m.done();
      const c2 = G.link(g, true);
      return {
        group: g, foot: k.foot.concat(b.foot),
        update: function (p, lift) { car.userData.follow(p.fr); t.rise(lift); c2([0, t.hook + lift, TZ], [0, C[1], TZ]); }
      };
    };

    /* ---------- wall ---------- */
    /* Plastered wall to lean on. It has no edges: it melts into the page, and turns see-through when the camera goes behind it. */
    const wallMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.55, transparent: true, depthWrite: false });
    wallMat.userData = { soft: true };
    wallMat.onBeforeCompile = function (s) {
      s.uniforms.uMarks = { value: G.MARKS }; s.uniforms.uWall = G.wallTone; s.uniforms.uFar = G.floorFar;
      s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vW;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec3 vW; uniform sampler2D uMarks; uniform vec3 uWall; uniform vec3 uFar;\n#include <common>')
        .replace('#include <color_fragment>', [
          'vec2 ws = texture2D(uMarks, vW.xy * 0.45).gb; float wc = texture2D(uMarks, vW.xy * 0.13 + 0.2).g;',
          'float base = 1.0 - smoothstep(0.098, 0.102, vW.y);',
          'vec3 wt = uWall * mix(1.0, 0.80, base) * (1.0 + 0.10 * (wc - 0.5) + 0.05 * (ws.x - 0.5) * (1.0 - base));',
          'wt *= 1.0 - 0.45 * smoothstep(0.012, 0.0, abs(vW.y - 0.104)) - 0.35 * smoothstep(0.10, 0.0, vW.y);',
          'vec2 bd = vec2(vW.x / 0.30, (vW.y - 1.0) / 0.75); wt *= 1.0 - 0.34 * exp(-dot(bd, bd) * 1.6);',   // the body's own soft shadow
          'diffuseColor.rgb = wt;'
        ].join('\n'))
        .replace('#include <tonemapping_fragment>', [
          'float wf = max(smoothstep(0.55, 1.9, abs(vW.x)), smoothstep(1.2, 2.5, vW.y));',
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, uFar, wf * 0.6); gl_FragColor.a *= 1.0 - wf;',
          '#include <tonemapping_fragment>'
        ].join('\n'));
    };
    BUILD.wall = function (ex) {
      const g = new T.Group(), z = ex.kin.hipZ - 0.0895, rule = G.ghostOf(wallMat, (yaw) => 0.9 * V.smooth((-Math.cos(yaw) - 0.02) / 0.2));
      const w = new T.Mesh(new T.PlaneGeometry(4, 2.6), rule); w.position.set(0, 1.3, z); w.userData.noCast = w.userData.noSelfShadow = true; g.add(w);
      const b = new T.Mesh(new T.BoxGeometry(4, 0.1, 0.014), rule); b.position.set(0, 0.05, z + 0.007); b.userData.noCast = b.userData.noSelfShadow = true; g.add(b);
      return { group: g, foot: [{ lo: 0, hull: [[-1.7, z - 0.03], [1.7, z - 0.03], [1.7, z + 0.03], [-1.7, z + 0.03]] }], update: () => {} };
    };
    return BUILD;
  };
})(typeof window !== 'undefined' ? window : globalThis);
