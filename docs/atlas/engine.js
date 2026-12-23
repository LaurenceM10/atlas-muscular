/* Atlas Muscular — engine: the parts that make a frame cheap. No knowledge of muscles, exercises or the page.
   Loaded before app.js, which uses it through window.ATLAS_ENGINE.

   PoseTrack   The loop is a function of one number, s (0..1). The track keeps the solved pose at N + 1 values of s, and a frame
               only blends two of them: matrices and label anchors on the CPU (a few hundred numbers), vertices on the GPU.
               Samples are solved when first needed, and the rest a little at a time in frames with time to spare.
   fuse        Turns the dozens of small meshes of a machine into one or two skinned meshes. It finds out by itself which
               pieces move together, by running the machine's update() at a few poses.
   Pacer       Chooses between 60 and 30 pictures a second from the real time between frames.
   GLSL        Shader text shared by body, hands and muscles, so that they always move together. */
(function (root) {
  'use strict';
  const E = root.ATLAS_ENGINE = {};

  /* ---------- geometry ---------- */
  /* Area-weighted vertex normals of an indexed mesh (same result as BufferGeometry.computeVertexNormals). */
  E.vertexNormals = function (P, idx, n, out) {
    out.fill(0, 0, n * 3);
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
      const ux = P[c] - P[b], uy = P[c + 1] - P[b + 1], uz = P[c + 2] - P[b + 2], vx = P[a] - P[b], vy = P[a + 1] - P[b + 1], vz = P[a + 2] - P[b + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
    }
    for (let i = 0; i < n * 3; i += 3) {
      const l = Math.sqrt(out[i] * out[i] + out[i + 1] * out[i + 1] + out[i + 2] * out[i + 2]) || 1;
      out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
    }
  };

  /* Finds quickly which triangles a ray can touch. Every ray lies in a plane c = constant (across a limb, or at a height),
     so triangles are filed by the range of c they span. range(f) → [min, max] or null to leave the triangle out. */
  E.Slabs = function (tris, range, bins) {
    const R = [], keep = []; let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < tris.length; i++) { const r = range(tris[i]); if (!r) continue; keep.push(tris[i]); R.push(r); lo = Math.min(lo, r[0]); hi = Math.max(hi, r[1]); }
    const k = bins / ((hi - lo) || 1), at = (c) => Math.max(0, Math.min(bins - 1, Math.floor((c - lo) * k))), B = [];
    for (let i = 0; i < bins; i++) B.push([]);
    for (let i = 0; i < keep.length; i++) for (let j = at(R[i][0] - 1e-6), e = at(R[i][1] + 1e-6); j <= e; j++) B[j].push(keep[i]);
    this.near = (c) => B[at(c)];
  };

  /* ---------- pose track ---------- */
  /* Works in u, where s = (1 − cos πu) / 2, instead of s: when a limb is nearly straight its joint bends with the square root of s,
     too sharp to follow; in u, as in time (K.timeline eases the same way), it moves smoothly. */
  const toU = (s) => Math.acos(1 - 2 * Math.max(0, Math.min(1, s))) / Math.PI, toS = (u) => 0.5 - 0.5 * Math.cos(Math.PI * u);
  /* Where to take the samples: closer together where the joints change direction fast, so that the error of blending is even.
     joints(s, out) writes the coordinates (metres) of a few points of the figure. Returns N + 1 values of u.
     A jump in the poses themselves counts as a bend of JUMP metres at most: it is crossed in one blend, like a fast movement. */
  const FINE = 160, JUMP = 0.0005;
  E.knots = function (N, joints) {
    const run = [0], k = new Float32Array(N + 1); let a = [], b = [], c = []; joints(0, a); joints(toS(1 / FINE), b);
    for (let j = 1; j <= FINE; j++) {   // step j covers u from (j − 1) to j; its bend is measured around its end
      let d2 = 0;
      if (j < FINE) { joints(toS((j + 1) / FINE), c); for (let i = 0; i < c.length; i += 3) d2 = Math.max(d2, Math.hypot(a[i] - 2 * b[i] + c[i], a[i + 1] - 2 * b[i + 1] + c[i + 1], a[i + 2] - 2 * b[i + 2] + c[i + 2])); const t = a; a = b; b = c; c = t; }
      run.push(Math.sqrt(Math.min(JUMP, d2)));
    }
    for (let j = 1; j <= FINE; j++) run[j] = Math.max(run[j], run[Math.max(1, j - 1)] * 0.7);   // both sides of a bend
    let mean = 0; for (let j = 1; j <= FINE; j++) mean += run[j] / FINE;
    for (let j = 1; j <= FINE; j++) run[j] = run[j - 1] + run[j] + mean * 0.35 + 1e-6;   // no stretch is left without samples
    for (let i = 1, j = 1; i < N; i++) { const w = run[FINE] * i / N; while (run[j] < w) j++; k[i] = (j - 1 + (w - run[j - 1]) / (run[j] - run[j - 1])) / FINE; }
    k[N] = 1; return k;
  };
  /* spec: { knots, mats, verts, items: [{ v0, n, pose(ctx, S, pos, nrm) }], begin(s, S) → ctx, probes: [[matrix index, x, y, z]], hud }
       begin  solves the pose at s: fills S.mats (16 numbers per matrix) and S.hud
       pose   writes the item's vertices and normals, and returns its anchor and normal as six numbers
     A sample S holds: mats, hud, anchors (6 numbers per item), pos and nrm (attributes for the GPU). */
  E.PoseTrack = function (T, spec) {
    const knots = spec.knots, N = knots.length - 1, V = spec.verts, items = spec.items;
    const samples = new Array(N + 1).fill(null), jobs = {}, pace = new Float32Array(N).fill(-1);
    let left = N + 1, scratch = null;
    const at = (i) => toS(knots[i]);
    const find = (u) => { let lo = 0, hi = N - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (knots[m] <= u) lo = m; else hi = m - 1; } return lo; };   // the interval u falls in
    const place = (s) => { const u = toU(s), i = find(u); return i + Math.max(0, Math.min(1, (u - knots[i]) / (knots[i + 1] - knots[i]))); };   // s → position along the samples
    this.N = N; this.at = (x) => { const i = Math.min(N - 1, Math.floor(x)); return toS(knots[i] + (knots[i + 1] - knots[i]) * (x - i)); }; this.samples = samples; this.a = this.b = null; this.f = 0;

    function start(i) {
      const S = { mats: new Float32Array(spec.mats * 16), hud: new Float32Array(spec.hud), anchors: new Float32Array(items.length * 6), pos: new Float32Array(V * 3), nrm: new Int16Array(V * 4) };
      return (jobs[i] = { S, k: 0, ctx: spec.begin(at(i), S) });
    }
    function step(i) {   // one muscle of sample i; true when the sample is complete
      const J = jobs[i] || start(i), S = J.S;
      if (J.k < items.length) {
        const it = items[J.k], o = it.v0; if (!scratch || scratch.length < it.n * 3) scratch = new Float32Array(it.n * 3);
        S.anchors.set(it.pose(J.ctx, S, S.pos.subarray(o * 3, (o + it.n) * 3), scratch), J.k * 6);
        for (let j = 0; j < it.n; j++) for (let k = 0; k < 3; k++) S.nrm[(o + j) * 4 + k] = Math.round(scratch[j * 3 + k] * 32767);
        J.k++;
      }
      if (J.k < items.length) return false;
      S.pos = new T.BufferAttribute(S.pos, 3); S.nrm = new T.BufferAttribute(S.nrm, 4, true);
      samples[i] = S; delete jobs[i]; left--; return true;
    }
    const need = (i) => { while (!samples[i]) step(i); return samples[i]; };

    /* Selects the two samples around s. */
    this.seek = function (s) {
      const x = place(s); let i = Math.floor(x), f = x - i;
      if (f < 1e-6) f = 0; else if (f > 1 - 1e-6) { f = 0; i++; }
      this.a = need(i); this.b = f ? need(i + 1) : this.a; this.f = f;
    };
    /* Solves missing samples, the ones closest to s first, until the clock passes `until`. False when none are left. */
    this.work = function (s, until) {
      const c = Math.round(place(s));
      for (let d = 0; left && d <= N; d++) for (const i of d ? [c + d, c - d] : [c]) {
        if (i < 0 || i > N) continue;
        while (!samples[i]) { if (performance.now() >= until) return true; step(i); }
      }
      return left > 0;
    };
    /* Roughly how far (metres) the fastest part travels between two values of s. */
    this.travel = function (s0, s1) {
      const lo = place(Math.min(s0, s1)), hi = place(Math.max(s0, s1)); let sum = 0;
      for (let i = Math.max(0, Math.min(N - 1, Math.floor(lo))); i < N && i < hi; i++) sum += (Math.min(hi, i + 1) - Math.max(lo, i)) * speed(i);
      return sum;
    };
    function speed(i) {
      if (pace[i] >= 0) return pace[i];
      const A = samples[i], B = samples[i + 1]; if (!A || !B) return 0.1;   // not solved yet: assume it moves
      let m = 0;
      for (const p of spec.probes) {
        const o = p[0] * 16; let d2 = 0;
        for (let r = 0; r < 3; r++) {
          let d = B.mats[o + 12 + r] - A.mats[o + 12 + r];
          for (let c = 0; c < 3; c++) d += (B.mats[o + c * 4 + r] - A.mats[o + c * 4 + r]) * p[c + 1];
          d2 += d * d;
        }
        m = Math.max(m, d2);
      }
      return (pace[i] = Math.sqrt(m));
    }
    /* Blends matrix k of the current pose into elements e. */
    this.mat = function (k, e) {
      const A = this.a.mats, B = this.b.mats, f = this.f; for (let i = 0, o = k * 16; i < 16; i++, o++) e[i] = A[o] + (B[o] - A[o]) * f;
    };
    this.anchor = function (k, p, n) {
      const A = this.a.anchors, B = this.b.anchors, f = this.f, o = k * 6;
      for (let i = 0; i < 3; i++) { p[i] = A[o + i] + (B[o + i] - A[o + i]) * f; n[i] = A[o + 3 + i] + (B[o + 3 + i] - A[o + 3 + i]) * f; }
    };
    this.hud = function (i) { return this.a.hud[i] + (this.b.hud[i] - this.a.hud[i]) * this.f; };
    /* First triangle hit by a ray in the current pose: index of the item, or −1. on(item) tells which ones count. */
    this.pick = function (o, d, on) {
      const A = this.a.pos.array, B = this.b.pos.array, f = this.f, q = new Float64Array(9); let best = -1, bt = Infinity;
      for (let k = 0; k < items.length; k++) {
        const it = items[k], ix = it.idx, v0 = it.v0; if (!on(it)) continue;
        for (let t = 0; t < ix.length; t += 3) {
          for (let c = 0; c < 3; c++) { const v = (ix[t + c] + v0) * 3; for (let r = 0; r < 3; r++) q[c * 3 + r] = A[v + r] + (B[v + r] - A[v + r]) * f; }
          const ax = q[3] - q[0], ay = q[4] - q[1], az = q[5] - q[2], bx = q[6] - q[0], by = q[7] - q[1], bz = q[8] - q[2];
          const px = d.y * bz - d.z * by, py = d.z * bx - d.x * bz, pz = d.x * by - d.y * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-14) continue;
          const tx = o.x - q[0], ty = o.y - q[1], tz = o.z - q[2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
          const qx = ty * az - tz * ay, qy = tz * ax - tx * az, qz = tx * ay - ty * ax, w = (d.x * qx + d.y * qy + d.z * qz) / det; if (w < 0 || u + w > 1) continue;
          const h = (bx * qx + by * qy + bz * qz) / det; if (h > 0 && h < bt) { bt = h; best = k; }
        }
      }
      return best;
    };
    /* Frees the GPU copies: three.js deletes the buffers of whatever attributes the geometry carries when it is disposed. */
    this.dispose = function (geo) {
      samples.forEach((S, i) => { if (S) { geo.setAttribute('_p' + i, S.pos); geo.setAttribute('_n' + i, S.nrm); } });
      geo.dispose(); samples.fill(null); left = N + 1; this.a = this.b = null;
    };
  };

  /* ---------- machines ---------- */
  /* Fused pieces keep their own colour, roughness, metalness and reflection strength in vertex attributes, so that one material draws them all. */
  /* S (optional): { uniforms, head, color, rough, normal }, extra GLSL that gives each kind of surface its relief. A piece's kind is
     material.userData.kind (0, 1, 2…), carried in the whole part of surf.x; vB is the point in the pose it was built in, vTex its uv. */
  const surfaceShader = (S) => function (shader) {
    S = S || {}; for (const k in S.uniforms) shader.uniforms[k] = S.uniforms[k];
    shader.vertexShader = shader.vertexShader.replace('#include <common>', 'attribute vec3 surf;\nvarying vec3 vSurf; varying vec3 vB; varying vec2 vTex;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vB = position; vTex = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', (S.head || 'varying vec3 vB; varying vec2 vTex;') + '\nvarying vec3 vSurf;\n#include <common>')
      .replace('#include <envmap_common_pars_fragment>', '#include <envmap_common_pars_fragment>\n#define envMapIntensity vSurf.z')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (S.color || ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = fract(vSurf.x + 0.004) - 0.004;\n' + (S.rough || ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (S.normal || ''))
      .replace('#include <tonemapping_fragment>', (S.last || '') + '\n#include <tonemapping_fragment>');
  };
  const MAPS = ['map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap'];

  /* fuse(T, machine, opts) → { group, count, read(mats, offset), pose(track, offset), live, dispose }
       machine  { group, update(p, lift) } as returned by BUILD. update() must depend on its arguments only.
       opts     apply(s) runs machine.update for the pose at s; family(mat) names the materials whose opacity changes together
                (or returns null); made(mat, source) is told about every material created here; surface: see surfaceShader.
     Pieces that move together become one "bone", and everything that can share a material becomes one mesh.
     A mesh (or group) with userData.keep = true is left as it is, and its machine keeps receiving update() every frame. */
  E.fuse = function (T, machine, opts) {
    const src = machine.group, parts = [], group = new T.Group(); let live = false;
    const kept = (o) => { for (; o && o !== src.parent; o = o.parent) if (o.userData.keep) return true; return false; };
    const matrices = (s) => { opts.apply(s); src.updateMatrixWorld(true); return parts.map((q) => q.o.matrixWorld.clone()); };
    src.traverse((o) => {
      if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight)) return;
      o.castShadow = o.isMesh && !o.userData.noCast; o.receiveShadow = !o.userData.noSelfShadow;
      if (kept(o) || !o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material)) { live = true; return; }
      if (o.visible) parts.push({ o });
    });
    const M0 = matrices(0), inv = M0.map((m) => m.clone().invert()), probes = [0.31, 0.64, 1].map((s) => matrices(s).map((m, i) => m.multiply(inv[i])));
    /* which pieces move together: the same displacement from the first pose, at every pose tried */
    const bones = [{ still: true, D: probes.map(() => new T.Matrix4()) }];
    parts.forEach((q, i) => {
      const D = probes.map((P) => P[i]), same = (b) => D.every((m, k) => m.elements.every((x, e) => Math.abs(x - b.D[k].elements[e]) < 2e-5));
      let j = bones.findIndex(same); if (j < 0) { j = bones.length; bones.push({ D, o: q.o, inv: inv[i] }); } q.bone = j;
    });
    /* sort the pieces into meshes */
    const buckets = {};
    parts.forEach((q, i) => {
      const o = q.o, m = o.material, plain = m.type === 'MeshStandardMaterial' && m.side === T.FrontSide && !m.vertexColors && !m.flatShading && !MAPS.some((k) => m[k]) &&
        !m.defines.USE_UV && m.onBeforeCompile === T.Material.prototype.onBeforeCompile && m.emissive.getHex() === 0 && !m.polygonOffset;
      const fam = opts.family(m), kind = !plain ? 'own ' + m.uuid : fam ? 'fam ' + fam : m.transparent ? 'own ' + m.uuid : 'solid';
      const key = [kind, !o.userData.noCast, !o.userData.noSelfShadow, o.renderOrder].join();
      const b = buckets[key] || (buckets[key] = { list: [], src: m, kind, plain, cast: !o.userData.noCast, take: !o.userData.noSelfShadow, order: o.renderOrder });
      b.list.push({ o, M: M0[i], bone: q.bone });
    });
    const rig = bones.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; group.add(b); return b; });
    const skeleton = new T.Skeleton(rig, rig.map(() => new T.Matrix4()));
    Object.keys(buckets).forEach((key) => {
      const B = buckets[key], mesh = new T.SkinnedMesh(merge(T, B), material(T, B, opts));
      mesh.bind(skeleton, new T.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = B.cast; mesh.receiveShadow = B.take;
      mesh.renderOrder = B.order || (B.kind === 'solid' || B.kind.startsWith('fam') ? 0 : 1);   // see-through pieces after the rest of the machine
      group.add(mesh);
    });
    parts.forEach((q) => { if (live) q.o.visible = false; });
    if (live) group.add(src);   // some pieces are still drawn one by one
    const m = new T.Matrix4();
    return {
      group, live, count: bones.length, parts: parts.length,
      /* reads where each bone is after update() */
      read: (mats, k) => { src.updateMatrixWorld(true); bones.forEach((b, i) => { if (b.still) m.identity(); else m.multiplyMatrices(b.o.matrixWorld, b.inv); mats.set(m.elements, (k + i) * 16); }); },
      pose: (track, k) => { for (let i = 1; i < rig.length; i++) { track.mat(k + i, rig[i].matrix.elements); rig[i].matrixWorldNeedsUpdate = true; } },
      /* points to judge how fast each bone moves: the corners of what it carries */
      probes: (k) => {
        const out = []; bones.forEach((b, i) => {
          if (b.still) return; const box = new T.Box3();
          parts.forEach((q, j) => { if (q.bone === i) { q.o.geometry.computeBoundingBox(); box.union(q.o.geometry.boundingBox.clone().applyMatrix4(M0[j])); } });
          for (let c = 0; c < 8; c++) out.push([k + i, c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z]);
        }); return out;
      }
    };
  };
  function material(T, B, opts) {
    const s = B.src; let m;
    if (B.plain) {
      m = opts.shared[B.kind];
      if (!m) {
        m = new T.MeshStandardMaterial({ vertexColors: true, skinning: true, transparent: s.transparent, opacity: s.opacity, depthWrite: s.depthWrite });
        m.onBeforeCompile = surfaceShader(opts.surface); m.customProgramCacheKey = () => 'fused';
        if (!B.kind.startsWith('own')) opts.shared[B.kind] = m;
        opts.made(m, s);
      }
    } else {
      m = s.clone(); m.onBeforeCompile = s.onBeforeCompile; m.customProgramCacheKey = s.customProgramCacheKey; m.skinning = true; opts.made(m, s);
    }
    return m;
  }
  function merge(T, B) {
    let nv = 0, ni = 0;
    B.list.forEach((q) => { const g = q.o.geometry; if (!g.attributes.normal) g.computeVertexNormals(); nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3), surf = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), uv = B.plain || B.list.every((q) => q.o.geometry.attributes.uv) ? new Float32Array(nv * 2) : null;
    const v = new T.Vector3(), nm = new T.Matrix3(); let o = 0, e = 0;
    B.list.forEach((q) => {
      const g = q.o.geometry, P = g.attributes.position, R = g.attributes.normal, m = q.o.material, n = P.count; nm.getNormalMatrix(q.M);
      for (let i = 0; i < n; i++) {
        const k = (o + i) * 3;
        v.fromBufferAttribute(P, i).applyMatrix4(q.M).toArray(pos, k); v.fromBufferAttribute(R, i).applyMatrix3(nm).normalize().toArray(nrm, k);
        if (B.plain) { m.color.toArray(col, k); surf[k] = (m.userData.kind || 0) + Math.min(0.99, m.roughness); surf[k + 1] = m.metalness; surf[k + 2] = m.envMapIntensity; }
        if (uv && g.attributes.uv) { uv[(o + i) * 2] = g.attributes.uv.getX(i); uv[(o + i) * 2 + 1] = g.attributes.uv.getY(i); }
        si[(o + i) * 4] = q.bone; sw[(o + i) * 4] = 1;
      }
      const c = g.index ? g.index.count : n, flip = q.M.determinant() < 0;   // a mirrored piece needs its triangles turned round
      for (let i = 0; i < c; i++) { const j = flip ? i - (i % 3) + 2 - (i % 3) : i; idx[e++] = o + (g.index ? g.index.getX(j) : j); }
      o += n;
    });
    const g = new T.BufferGeometry(), A = (name, a, k) => g.setAttribute(name, new T.BufferAttribute(a, k));
    A('position', pos, 3); A('normal', nrm, 3); A('skinIndex', si, 4); A('skinWeight', sw, 4);
    if (B.plain) { A('color', col, 3); A('surf', surf, 3); } if (uv) A('uv', uv, 2);
    g.setIndex(new T.BufferAttribute(idx, 1)); return g;
  }

  /* ---------- pace ---------- */
  /* 60 pictures a second while the device keeps up. When the real time between frames says it does not, 30, and it tries 60 again
     after a rest that doubles each time it fails. */
  E.Pacer = function () {
    let avg = 1000 / 60, work = 0, n = 0, rest = 0, wait = 8000;
    this.fast = true;
    /* gap: time since the previous frame, when the loop did not sleep in between; js: script time of the last frame */
    this.note = function (now, gap, js) {
      if (!this.fast) { if (now > rest) { this.fast = true; avg = 1000 / 60; work = n = 0; } return; }
      avg += (Math.min(gap, 100) - avg) * 0.05; work += (js - work) * 0.05;
      if (++n > 40 && (avg > 21.5 || work > 9)) { this.fast = false; rest = now + wait; wait = Math.min(wait * 2, 240000); }
      else if (n > 1800) { n = 41; wait = 8000; }   // half a minute without trouble
    };
    this.info = () => ({ fast: this.fast, avg: +avg.toFixed(1), js: +work.toFixed(2) });
  };

  /* ---------- shared shader text ---------- */
  /* Small live motion on top of the baked pose, the same for skin, eyes, hands and muscles, so that nothing separates.
     Takes a posed point (world) and how much of it belongs to the trunk (1 torso and shoulder girdle, 0 arms and legs).
       uBreath.x  chest: metres the breastbone moves forward (the ribs widen by a share of it)
       uBreath.y  metres the shoulder girdle rises
       uBreath.z  belly: metres the navel moves forward
       uBreath.w  nod: radians the head turns down about the base of the neck
     All zero = the picture without it. The back never moves, so it stays on its pad. Shadows ignore it: keep it to a centimetre or two. */
  E.LIVE_GLSL = [
    'uniform vec4 uBreath; uniform mat4 uTorso; uniform mat4 uTorsoInv;',
    'vec3 atlasLive(vec3 w, float trunk) {',
    '  if (trunk <= 0.0 || all(equal(uBreath, vec4(0.0)))) return w;',
    '  vec3 q = (uTorsoInv * vec4(w, 1.0)).xyz, d = vec3(0.0);',   // torso frame: origin between the hips, y along the spine, z forward
    '  float front = smoothstep(-0.03, 0.10, q.z);',
    '  float chest = smoothstep(0.18, 0.36, q.y) * (1.0 - smoothstep(0.46, 0.57, q.y));',
    '  float belly = smoothstep(0.00, 0.11, q.y) * (1.0 - smoothstep(0.17, 0.29, q.y));',
    '  d.z = front * (chest * uBreath.x + belly * uBreath.z);',
    '  d.x = chest * uBreath.x * 0.35 * clamp(q.x / 0.17, -1.0, 1.0);',
    '  d.y = smoothstep(0.28, 0.48, q.y) * uBreath.y;',
    '  float a = uBreath.w * smoothstep(0.55, 0.68, q.y), c = cos(a), s = sin(a); vec2 h = q.yz - vec2(0.57, 0.0);',
    '  d.yz += vec2(h.x * c - h.y * s, h.x * s + h.y * c) - h;',
    '  return (uTorso * vec4(q + d * trunk, 1.0)).xyz;',
    '}'
  ].join('\n');
  /* Adds the live motion to a material that is drawn in world space (skinned to the figure, or a muscle). `trunk` is a GLSL expression. */
  E.live = function (shader, uniforms, trunk) {
    for (const k in uniforms) shader.uniforms[k] = uniforms[k];
    shader.vertexShader = shader.vertexShader.replace('#include <common>', E.LIVE_GLSL + '\n#include <common>')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed = atlasLive(transformed, ' + trunk + ');');
  };
  E.TRUNK_OF_SKIN = 'dot(skinWeight, step(skinIndex, vec4(2.5)))';   // the first three bones are the torso and the two clavicles
})(typeof window !== 'undefined' ? window : globalThis);
