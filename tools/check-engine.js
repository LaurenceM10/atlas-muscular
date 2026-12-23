/* How far the blended poses are from the exact ones, in millimetres, half-way between samples (where the error is largest).
   Runs in the page:  node tools/shoot.mjs --ex all --eval "$(cat tools/check-engine.js)"
   muscles: largest distance over every vertex · normals: largest angle in degrees · machine and hands: over a few points of each moving part */
(() => {
  const A = window.ATLAS, r = A.rig, t = r.track, N = t.N, out = { muscles: 0, at: '', normals: 0, parts: 0 };
  __atlas.state.playing = false;
  const mats = __atlas.bones.length + r.machine.count;
  for (let i = 0; i < N; i++) {
    const s = t.at(i + 0.5), S = { mats: new Float32Array(mats * 16), hud: new Float32Array(3) }, ctx = __atlas.exact(A.EX, A.prep, r.machine, s, S);
    t.seek(s); const P0 = t.a.pos.array, P1 = t.b.pos.array, n0 = t.a.nrm.array, n1 = t.b.nrm.array, e = new Float32Array(16);
    r.items.forEach((it) => {
      const P = new Float32Array(it.n * 3), R = new Float32Array(it.n * 3); it.pose(ctx, S, P, R);
      for (let j = 0; j < it.n; j++) {
        const a = (it.v0 + j) * 3, b = (it.v0 + j) * 4, q = [0, 1, 2].map((k) => (P0[a + k] + P1[a + k]) / 2 - P[j * 3 + k]), d = Math.hypot(...q) * 1000;
        if (window.__each) { const w = window.__each[it.obj.key] = window.__each[it.obj.key] || [0, 0]; if (d > w[0]) { w[0] = +d.toFixed(2); w[1] = +s.toFixed(3); } }
        if (d > out.muscles) { out.muscles = +d.toFixed(3); out.at = it.obj.key + ' s=' + s.toFixed(3); }
        const m = [0, 1, 2].map((k) => n0[b + k] + n1[b + k]), l = Math.hypot(...m) || 1, c = [0, 1, 2].reduce((x, k) => x + m[k] / l * R[j * 3 + k], 0);
        if (Math.hypot(R[j * 3], R[j * 3 + 1], R[j * 3 + 2]) > 0.5) out.normals = Math.max(out.normals, +(Math.acos(Math.min(1, c)) * 57.2958).toFixed(2));
      }
    });
    r.probes.forEach((p) => {
      t.mat(p[0], e); const at = (M, o) => [0, 1, 2].map((k) => M[o + k] * p[1] + M[o + 4 + k] * p[2] + M[o + 8 + k] * p[3] + M[o + 12 + k]), x = at(e, 0), y = at(S.mats, p[0] * 16);
      out.parts = Math.max(out.parts, +(Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * 1000).toFixed(3));
    });
  }
  __atlas.applyPose(0); return out;
})()
