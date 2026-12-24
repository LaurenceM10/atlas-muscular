/* Atlas Muscular — the small motion that makes the figure look alive: breathing, bracing, the head settling, the weight stack's bounce.
   It rides on top of the solved poses through ATLAS.breath (see LIVE_GLSL in engine.js) and moves nothing by more than a centimetre or so.

   Everything here is a function of the moment of the rep and of nothing else: it is computed once per exercise into a loop of N entries and
   read from there. So a paused figure is still, dragging the scrubber gives the same picture as playing, and a frame costs a few sums. */
(function () {
  'use strict';
  const A = window.ATLAS; if (!A || !A.K) return;
  const K = A.K, ease = K.v.smoother, lerp = K.v.lerp, N = 240, CH = 5;   // channels: chest, shoulders, belly, nod, stack
  const loop = new Float32Array((N + 1) * CH), now = new Float32Array(CH), acc = new Float32Array(N);

  /* Sizes in metres. A deep, visible breath moves the breastbone and the belly by about a centimetre. */
  const CHEST = 0.011, SHRUG = 0.0055, BELLY = 0.006, BRACE = 0.004, PRESS = 0.005;
  /* look: how far the head is tipped down (radians, negative = up) at s = 0 and at s = 1.
     press: how much the load pushes the shoulders down (or the arms pull the body into the seat) during the effort.
     lag: seconds the head trails behind the trunk when the trunk swings. */
  const HEAD = {
    jalon: { look: [-0.10, -0.02], press: 0.6, lag: 0.05 }, remo: { look: [0.03, -0.03], press: 0.5, lag: 0.05 },
    hack: { look: [0, 0.03], press: 1, lag: 0 }, hackProfunda: { look: [0, 0.04], press: 1, lag: 0 },
    extension: { look: [0.10, 0.05], press: 0.8, lag: 0 }, curl: { look: [0.05, 0.09], press: 0.8, lag: 0 },
    rumano: { look: [0, -0.05], press: 0.8, lag: 0.035 }, gemelo: { look: [0, -0.02], press: 1, lag: 0 }, tibial: { look: [0.08, 0.10], press: 0, lag: 0 },
    empuje: { look: [0.38, 0.78], press: 0.2, lag: 0 },   // the eyes stay ahead, so the chin tucks as the trunk comes level
    triceps: { look: [0.06, 0.10], press: 0.5, lag: 0 }, tricepsAlto: { look: [0.02, 0], press: 0.3, lag: 0 }
  }, STILL = { look: [0, 0], press: 0.5, lag: 0 };

  /* 0 → 1 between moments a and b of a loop of length 1, back to 0 between c and d. a may be negative and d may be over 1. */
  const swell = (x, a, b, c, d) => { let y = 0; for (let k = -1; k <= 1; k++) y += ease((x + k - a) / (b - a)) - ease((x + k - c) / (d - c)); return y; };

  function build(EX) {
    const T = EX.tempo, total = T.con + T.hold + T.ecc + T.stretch, prep = A.prep, H = HEAD[T.move] || STILL, flip = !!EX.effortFlip;
    const c = T.con / total, h = c + T.hold / total, e = h + T.ecc / total, st = 1 - e, dt = total / N;
    /* Air goes out through the second half of the effort and comes in while the load goes back. In the squats and the deadlift the breath is taken
       standing, before going down, and held through the bottom. */
    const air = flip ? [e + 0.35 * st - 1, 0.22 * c, h + 0.45 * (e - h), e + 0.3 * st] : [h + 0.12 * (e - h) - 1, e + 0.45 * st - 1, 0.38 * c, c + 0.6 * (h - c)];
    /* Tightening the trunk: just before the effort, until it is won. */
    const tight = flip ? [0, 0.7 * c, h + 0.55 * (e - h), e] : [e + 0.3 * st - 1, 0.12 * c, 0.75 * c, h];
    const push = flip ? [c, h + 0.18 * (e - h), h + 0.6 * (e - h), e] : [0, 0.3 * c, 0.85 * c, h];
    const lean = (i) => { const s = K.timeline(i / N, T).s; return K.pose(s, prep).lean; };
    for (let i = 0; i < N; i++) {
      const x = i / N, s = K.timeline(x, T).s, o = i * CH, V = swell(x, air[0], air[1], air[2], air[3]), B = swell(x, tight[0], tight[1], tight[2], tight[3]), P = swell(x, push[0], push[1], push[2], push[3]);
      loop[o] = CHEST * (V - 0.3); loop[o + 1] = SHRUG * (V - 0.3) - PRESS * H.press * P;
      loop[o + 2] = BELLY * (V - 0.3) + BRACE * B; loop[o + 3] = lerp(H.look[0], H.look[1], ease(s)) + (H.lag ? H.lag * (lean(i + 1) - lean(i - 1)) / (2 * dt) : 0);
      acc[i] = (K.timeline((i + 0.5) / N, T).v - K.timeline((i - 0.5) / N, T).v) / dt * prep.travel;
    }
    /* The stack hangs from a cable that gives a little: a weight on a spring, shaken by the speed changes of the rep. Followed for a few
       reps, until one ends as it began. It never sinks into the plates left behind. */
    const w = 2 * Math.PI * 3.6, z = 0.22, n = 8, q = dt / n; let y = 0, v = 0;
    for (let r = 0; r < 4; r++) for (let i = 0; i < N; i++) { loop[i * CH + 4] = Math.max(y, -K.timeline(i / N, T).s * prep.travel); for (let k = 0; k < n; k++) { v += (-w * w * y - 2 * z * w * v - acc[i]) * q; y += v * q; } }
    for (let k = 0; k < CH; k++) loop[N * CH + k] = loop[k];
  }

  /* The stack's moving plates are one bone of the fused machine: the one that only goes up, as far as the bar travels. On the calf machine
     the shoulder pads move exactly with it, so there the stack stays as it is. */
  let bone = null, slot = -1, asked = null, top = 0;
  const m = new Float32Array(16);
  function findStack() {
    const rig = A.rig, t = rig.track, a = t.samples[0], b = t.samples[t.N]; if (!a || !b) return;   // not solved yet: ask again later
    asked = rig; bone = null; slot = -1; if (A.EX.kin.type === 'ankle') return;
    const n0 = A.bones.length, bones = rig.machine.group.children.filter((o) => o.isBone), lift = A.prep.travel;
    for (let i = 1; i < bones.length; i++) {
      const o = (n0 + i) * 16; let same = true;
      for (let k = 0; k < 15; k++) if (Math.abs(b.mats[o + k] - a.mats[o + k] - (k === 13 ? lift : 0)) > 1e-4) same = false;
      if (same) { bone = bones[i]; slot = n0 + i; return; }
    }
  }

  A.on('stage', (EX) => { build(EX); asked = null; bone = null; top = EX.kin.type === 'ankle' ? 1.35 : 0; });
  A.on('frame', () => {
    const x = (((A.state.t % 1) + 1) % 1) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i, o = i * CH;
    for (let k = 0; k < CH; k++) now[k] = loop[o + k] + (loop[o + CH + k] - loop[o + k]) * f;
    A.breath.set(now[0], now[1], now[2], now[3]);
    if (asked !== A.rig) findStack();
  });
  /* A new picture only for a change that shows: about a quarter of a millimetre anywhere. With the camera on the calves, the chest is out of
     the frame and asks for none. */
  A.on('sig', () => {
    const v = A.EX.view; if (top && v.target[1] + v.fitH * A.state.zoom < top) return 0;
    return Math.round(now[0] * 4000) + 97 * (Math.round(now[1] * 4000) + 97 * (Math.round(now[2] * 4000) + 97 * Math.round(now[3] * 600)));
  });
  A.on('paint', () => {
    if (!bone || asked !== A.rig) return;
    A.rig.track.mat(slot, m); bone.matrix.elements[13] = m[13] + now[4]; bone.matrixWorldNeedsUpdate = true;
  });
  A.motion = { loop, N, channels: CH };
})();
