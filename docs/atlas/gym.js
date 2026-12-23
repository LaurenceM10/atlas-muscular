/* Atlas Muscular — gym: the parts machines are made of, their finishes, the floor and the studio they stand in.
   Loaded after engine.js and before app.js, which makes one with ATLAS_GYM(THREE, KIN) and uses it to write the machines (BUILD).

   kit(group)     Appends pieces to a few big meshes (one per finish) instead of making hundreds of small ones. All lengths in metres, in
                  the coordinates of `group`. Call done() at the end. Pieces: sweep (tubes, straight or bent), shell (anything with a flat
                  outline and a bevelled edge), lathe (round things), and what is built from them: pad, roller, pulley, bolt, grip...
   FINISH         Paints and materials. Each is a plain MeshStandardMaterial, so that E.fuse joins them all in one draw call. Its `kind`
                  (userData.kind) picks a fine relief drawn by the shader in SURFACE: grain of vinyl, cast iron, knurling, ribs...
   Colour code    Graphite = fixed frame. Silver = the parts that move with the load. Black = what touches the body. Blue = what the user
                  adjusts (pins and knobs); never red, orange or yellow, which belong to the muscles.
   floor          One disc: concrete with saw cuts, a soft shadow under everything that stands on it (computed once per exercise from the
                  pieces themselves) and a long fade into the page background. Follows the light and dark themes.
   Textures       Three small ones, generated once: GRAIN (relief), MARKS (numbers), and one footprint map per exercise. */
(function (root) {
  'use strict';
  root.ATLAS_GYM = function (T, K) {
    const V = K.v, { add, sub, mul, dot, cross, norm, len } = V, PI = Math.PI;
    const lin = (hex) => new T.Color(hex).convertSRGBToLinear();
    const mix3 = (a, b, t) => V.lerp3(a, b, t);

    /* ---------- finishes ---------- */
    const KIND = { smooth: 0, paint: 1, vinyl: 2, cast: 3, knurl: 4, ribs: 5, tread: 6, mark: 7, seam: 8 };
    const finish = (hex, roughness, metalness, envMapIntensity, kind) => {
      const m = new T.MeshStandardMaterial({ color: lin(hex), roughness, metalness, envMapIntensity }); m.userData.kind = KIND[kind || 'smooth']; return m;
    };
    const FINISH = {
      frame: finish(0x5E646B, 0.46, 0.5, 0.95, 'paint'),       // fixed structure
      silver: finish(0xA3A9AF, 0.38, 0.62, 1.0, 'paint'),       // carriages and levers
      vinyl: finish(0x2B2E33, 0.5, 0, 0.75, 'vinyl'),          // upholstery
      seam: finish(0x2B2E33, 0.5, 0, 0.75, 'seam'),            // the same, with a stitched seam where the piece's u = 0
      piping: finish(0x54595F, 0.5, 0, 0.7),
      shell: finish(0x1B1D20, 0.55, 0, 0.6, 'paint'),          // moulded backs, end caps, pulley wheels
      rubber: finish(0x222427, 0.82, 0, 0.5, 'cast'),
      grip: finish(0x202226, 0.7, 0, 0.6, 'ribs'),
      tread: finish(0x2E3135, 0.7, 0, 0.6, 'tread'),
      chrome: finish(0xDADDE0, 0.13, 1, 1.15),
      steel: finish(0xA9AEB3, 0.32, 1, 1.0),                   // bolts, collars, axles
      knurl: finish(0xC6CACE, 0.3, 1, 1.05, 'knurl'),
      iron: finish(0x3A3E43, 0.52, 0.35, 0.85, 'cast'),
      mark: finish(0x3A3E43, 0.52, 0.35, 0.85, 'mark'),        // iron with a number on it (u, v inside MARKS)
      cable: finish(0x1A1C1F, 0.36, 0, 0.9),
      adjust: finish(0x2A6690, 0.38, 0, 0.9)
    };

    /* ---------- generated textures ---------- */
    const RND = new Float32Array(4096); (function () { let s = 20261; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; RND[i] = s / 2147483647; } })();
    const rnd = (n) => RND[n & 4095];
    const wrapNoise = (x, y, n, seed) => {   // tiles every n cells
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = i % n, q = j % n, p1 = (p + 1) % n, q1 = (q + 1) % n, k = seed * 389, r0 = rnd(p * 7 + rnd(q + k) * 4096), r1 = rnd(p1 * 7 + rnd(q + k) * 4096), r2 = rnd(p * 7 + rnd(q1 + k) * 4096), r3 = rnd(p1 * 7 + rnd(q1 + k) * 4096);
      return (r0 * (1 - a) + r1 * a) * (1 - b) + (r2 * (1 - a) + r3 * a) * b;
    };
    function texture(data, n, repeat) {
      const t = new T.DataTexture(data, n, n, T.RGBAFormat); t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
      t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
    }
    /* GRAIN: slope of two reliefs, so that one read gives the relief without extra samples. xy = leather, zw = cast metal. */
    const GRAIN = (function () {
      const N = 256, C = 26, h1 = new Float32Array(N * N), h2 = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = x / N * C, v = y / N * C, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9;
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
          const ci = (i + p + C) % C, cj = (j + q + C) % C, k = ci + cj * C, dx = i + p + 0.15 + 0.7 * rnd(k) - u, dy = j + q + 0.15 + 0.7 * rnd(k + 900) - v, r = Math.sqrt(dx * dx + dy * dy);
          if (r < a) { b = a; a = r; } else if (r < b) b = r;
        }
        h1[y * N + x] = Math.min(1, (b - a) * 2.6) * 0.8 + 0.5 * wrapNoise(x / 32, y / 32, 8, 5);
        h2[y * N + x] = 0.55 * wrapNoise(x / 4, y / 4, 64, 1) + 0.3 * wrapNoise(x / 2, y / 2, 128, 2) + 0.7 * wrapNoise(x / 16, y / 16, 16, 3);
      }
      const at = (h, x, y) => h[((y + N) % N) * N + (x + N) % N], put = (v) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)));
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const o = (y * N + x) * 4;
        d[o] = put((at(h1, x + 1, y) - at(h1, x - 1, y)) * 1.2); d[o + 1] = put((at(h1, x, y + 1) - at(h1, x, y - 1)) * 1.2);
        d[o + 2] = put((at(h2, x + 1, y) - at(h2, x - 1, y)) * 1.6); d[o + 3] = put((at(h2, x, y + 1) - at(h2, x, y - 1)) * 1.6);
      }
      return texture(d, N, true);
    })();
    /* MARKS: red = numbers (8 × 8 cells); green, blue = cloudy and fine stains for the concrete, which tile. */
    const markCell = {};
    const MARKS = (function () {
      const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const put = (name, i, wide) => { const x = i % 8, y = Math.floor(i / 8); g.font = '700 ' + (wide ? 40 : 44) + 'px "IBM Plex Mono", "Arial Narrow", Arial, sans-serif'; g.fillText(name, (x + (wide || 1) / 2) * 64, (y + 0.53) * 64, (wide || 1) * 58); markCell[name] = [x / 8, 1 - (y + 1) / 8, (x + (wide || 1)) / 8, 1 - y / 8]; };
      for (let i = 1; i <= 20; i++) put(String(i * 5), i - 1);
      put('20 KG', 24, 2); put('10 KG', 26, 2); put('ATLAS', 28, 3);
      const src = g.getImageData(0, 0, N, N).data, d = new Uint8Array(N * N * 4);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const o = (y * N + x) * 4, s = ((N - 1 - y) * N + x) * 4;
        d[o] = src[s]; let a = 0, k = 1; for (let q = 0; q < 4; q++) { a += wrapNoise(x / 128 * (1 << q), y / 128 * (1 << q), 4 << q, 11 + q) * (k *= 0.5); }
        d[o + 1] = Math.round(255 * Math.min(1, a / 0.94)); d[o + 2] = Math.round(255 * wrapNoise(x / 3.2, y / 3.2, 160, 31)); d[o + 3] = 255;
      }
      return texture(d, N, true);
    })();

    /* ---------- fine relief of the finishes ---------- */
    /* Goes into the shader of the fused machines (engine.js, opts.surface). vB is the point in the pose the piece was built in, so the
       relief stays put on parts that move. Everything fades out when it gets smaller than a pixel. */
    const SURFACE = {
      uniforms: { uGrain: { value: GRAIN }, uMarks: { value: MARKS } },
      head: [
        'uniform sampler2D uGrain; uniform sampler2D uMarks; varying vec3 vB; varying vec2 vTex;',
        'vec3 gymTilt(vec3 p, vec3 n, vec2 d) {',   // tilts the normal by a height that changes d.x, d.y per pixel
        '  vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);',
        '  return normalize(abs(det) * n - sign(det) * (d.x * r1 + d.y * r2));',
        '}'
      ].join('\n'),
      color: [
        'float gk = floor(vSurf.x + 0.004);',
        'vec3 gf = abs(cross(dFdx(vB), dFdy(vB)));',
        'vec2 gq = gf.x > gf.y && gf.x > gf.z ? vB.zy : gf.y > gf.z ? vB.xz : vB.xy;',
        'vec4 gg = texture2D(uGrain, gq * (gk == 2.0 || gk == 8.0 ? 4.6 : 7.0)) * 2.0 - 1.0;',
        'float gStitch = 0.0, gSeam = 0.0;',
        'if (gk == 7.0) { float ink = texture2D(uMarks, vTex).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.68, 0.70), smoothstep(0.35, 0.65, ink)); }',
        'if (gk == 8.0) {',
        '  float w = fwidth(vTex.x) + 1e-5, s = abs(vTex.x); gSeam = 1.0 - smoothstep(0.0012, 0.0045 + w, s);',
        '  gStitch = (1.0 - smoothstep(0.0006, 0.0012 + w, abs(s - 0.0085))) * smoothstep(0.30, 0.36, abs(fract(vTex.y * 130.0) - 0.5) + 0.12) * (1.0 - smoothstep(0.0015, 0.004, w));',
        '  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.65 * gSeam), vec3(0.16, 0.17, 0.18), gStitch * 0.8);',
        '}',
        'diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.16, vB.y + 0.25 * step(vB.y, -0.02)));'   // what is close to the floor gets less light
      ].join('\n'),
      normal: [
        'vec2 gd = vec2(0.0); vec2 gx = dFdx(gq), gy = dFdy(gq);',
        'if (gk == 1.0) gd = vec2(dot(gg.zw, gx), dot(gg.zw, gy)) * 0.045;',
        'else if (gk == 2.0 || gk == 8.0) gd = vec2(dot(gg.xy, gx), dot(gg.xy, gy)) * 0.20;',
        'else if (gk == 3.0 || gk == 7.0) gd = vec2(dot(gg.zw, gx), dot(gg.zw, gy)) * 0.26;',
        'if (gk >= 4.0 && gk < 7.0) {',
        '  float h = 0.0, f = 1.0; vec2 t = vTex;',
        '  if (gk == 4.0) { vec2 c = vec2(t.x + t.y, t.x - t.y) * 440.0; f = 1.0 - smoothstep(0.25, 0.7, fwidth(c.x) + fwidth(c.y)); h = (abs(fract(c.x) - 0.5) + abs(fract(c.y) - 0.5)) * -0.0010; }',
        '  else if (gk == 5.0) { float c = t.x * 190.0; f = 1.0 - smoothstep(0.35, 0.9, fwidth(c)); h = smoothstep(0.18, 0.34, abs(fract(c) - 0.5)) * -0.0012; }',
        '  else { vec2 c = t * 40.0; f = 1.0 - smoothstep(0.35, 0.9, fwidth(c.x) + fwidth(c.y)); h = smoothstep(0.32, 0.42, max(abs(fract(c.x) - 0.5), abs(fract(c.y) - 0.5))) * -0.0010; }',
        '  gd = vec2(dFdx(h), dFdy(h)) * f;',
        '}',
        'if (gk == 8.0) { float h = -0.0022 * gSeam; gd += vec2(dFdx(h), dFdy(h)); }',
        'normal = gymTilt(-vViewPosition, normal, gd);'
      ].join('\n'),
      /* see-through parts keep their edges, so that their shape still reads */
      last: 'if (opacity < 0.995) gl_FragColor.a = min(1.0, opacity * (1.0 + 1.8 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0)));',
      rough: 'if (gk == 1.0 || gk == 3.0) roughnessFactor = clamp(roughnessFactor + 0.10 * gg.z, 0.05, 1.0);\nif (gk == 6.0) roughnessFactor = min(1.0, roughnessFactor + 0.05);'
    };

    /* ---------- kit ---------- */
    const circle = (n) => { const o = []; for (let i = 0; i < n; i++) { const a = 2 * PI * i / n; o.push([Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a)]); } return o; };   // [x, y, normal x, normal y], counter-clockwise
    const CIRCLES = {}; const roundOutline = (r, n) => (CIRCLES[n] || (CIRCLES[n] = circle(n))).map((p) => [p[0] * r, p[1] * r, p[2], p[3]]);
    const rectOutline = (w, h, r, q) => {
      const o = []; r = Math.min(r, w / 2, h / 2);
      for (let k = 0; k < 4; k++) for (let j = 0; j <= q; j++) {
        const a = (k + j / q) * PI / 2, c = Math.cos(a), s = Math.sin(a), sx = k === 0 || k === 3 ? 1 : -1, sy = k < 2 ? 1 : -1;
        o.push([sx * (w / 2 - r) + r * c, sy * (h / 2 - r) + r * s, c, s]);
      }
      return o;
    };
    /* Outline of any convex-ish polygon (counter-clockwise) with rounded corners. */
    const polyOutline = (P, r, q) => {
      const o = [], n = P.length;
      for (let i = 0; i < n; i++) {
        const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], u = norm([a[0] - b[0], a[1] - b[1], 0]), w = norm([c[0] - b[0], c[1] - b[1], 0]);
        const half = Math.acos(Math.max(-1, Math.min(1, dot(u, w)))) / 2, R = Math.min(r[i] == null ? r : r[i], 0.45 * Math.min(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(c[0] - b[0], c[1] - b[1])) * Math.tan(half));
        const m = norm(add(u, w)), C = add([b[0], b[1], 0], mul(m, R / Math.sin(half))), n0 = [u[1], -u[0]].map((x) => -x), n1 = [w[1], -w[0]];
        const a0 = Math.atan2(n0[1], n0[0]); let da = Math.atan2(n1[1], n1[0]) - a0; while (da < -1e-6) da += 2 * PI; while (da > PI) da -= 2 * PI;
        for (let j = 0; j <= q; j++) { const t = a0 + da * j / q, x = Math.cos(t), y = Math.sin(t); o.push([C[0] + R * x, C[1] + R * y, x, y]); }
      }
      return o;
    };
    const anyPerp = (d) => norm(Math.abs(d[1]) < 0.9 ? cross([0, 1, 0], d) : cross([1, 0, 0], d));

    /* A path with its corners rounded: [{ p, t }], t = direction. */
    function rounded(pts, R, n) {
      const dir = (a, b) => norm(sub(b, a)), out = [{ p: pts[0], t: dir(pts[0], pts[1]) }];
      for (let i = 1; i < pts.length - 1; i++) {
        const b = pts[i], u = dir(b, pts[i - 1]), w = dir(b, pts[i + 1]), ang = Math.acos(Math.max(-1, Math.min(1, dot(u, w)))), phi = PI - ang;
        if (phi < 0.02) { out.push({ p: b, t: w }); continue; }
        const d = Math.min(R / Math.tan(ang / 2), 0.49 * len(sub(pts[i - 1], b)), 0.49 * len(sub(pts[i + 1], b))), r = d * Math.tan(ang / 2);
        const c = add(b, mul(norm(add(u, w)), r / Math.sin(ang / 2))), v0 = sub(add(b, mul(u, d)), c), v1 = sub(add(b, mul(w, d)), c), k = n || Math.max(3, Math.ceil(phi / 0.26));
        for (let j = 0; j <= k; j++) {
          const s = j / k, f = Math.sin((1 - s) * phi) / Math.sin(phi), g = Math.sin(s * phi) / Math.sin(phi);
          out.push({ p: add(c, add(mul(v0, f), mul(v1, g))), t: norm(add(mul(u, -f), mul(w, g))) });
        }
      }
      const e = pts.length - 1; out.push({ p: pts[e], t: dir(pts[e - 1], pts[e]) }); return out;
    }

    /* look: null for solid pieces, or a function that gives the see-through version of a finish (faded, ghost()). */
    function kit(group, look) {
      const bag = new Map(), foot = [];   // finish → geometry; foot: what stands near the floor, for its shadow
      let track = null;
      const buf = (m) => { let b = bag.get(m); if (!b) bag.set(m, b = { p: [], n: [], u: [], i: [] }); return b; };
      const vert = (b, p, n, u, v) => { b.p.push(p[0], p[1], p[2]); b.n.push(n[0], n[1], n[2]); b.u.push(u, v); if (track) track.push(p); return b.p.length / 3 - 1; };
      const piece = (f) => { if (track) return f(); track = []; f(); if (track.length) foot.push(footprint(track)); track = null; };
      const strip = (b, r0, r1, n, closed) => { for (let j = 0; j < (closed ? n : n - 1); j++) { const a = r0 + j, c = r0 + (j + 1) % n, d = r1 + j, e = r1 + (j + 1) % n; b.i.push(a, c, d, c, e, d); } };

      /* An outline (in the plane X, Z of frame f; Y is its axis) carried along a profile of [offset outwards, height]. Hard edges are
         found by angle. The outline runs counter-clockwise about Y seen from above. uv(x, z, y) optional. */
      function shell(m, f, outline, prof, uv, hard) {
        const b = buf(m), n = outline.length, S = f.X, U = cross(f.Y, f.X), A = f.Y, H = hard == null ? 0.62 : hard; let last = -1;
        const seg = []; for (let i = 0; i < prof.length - 1; i++) { const de = prof[i + 1][0] - prof[i][0], dh = prof[i + 1][1] - prof[i][1], l = Math.hypot(de, dh) || 1; seg.push([dh / l, -de / l]); }
        const ring = (q, nn) => {
          const s = b.p.length / 3;
          for (let j = 0; j < n; j++) {
            const o = outline[j], x = o[0] + o[2] * q[0], z = o[1] + o[3] * q[0], nx = o[2] * nn[0], nz = o[3] * nn[0], l = Math.hypot(nx, nz, nn[1]) || 1, t = uv ? uv(x, z, q[1], j / n) : [0.5, 0.5];
            vert(b, add(f.o, add(mul(S, x), add(mul(U, z), mul(A, q[1])))), add(mul(S, nx / l), add(mul(U, nz / l), mul(A, nn[1] / l))), t[0], t[1]);
          }
          return s;
        };
        piece(() => {
          for (let i = 0; i < prof.length; i++) {
            const a = seg[i - 1], c = seg[i];
            if (a && c && a[0] * c[0] + a[1] * c[1] > H) { const r = ring(prof[i], [a[0] + c[0], a[1] + c[1]]); strip(b, last, r, n, true); last = r; }
            else { if (a) strip(b, last, ring(prof[i], a), n, true); if (c) last = ring(prof[i], c); }
          }
        });
      }
      const frameOf = (o, Y, X) => { Y = norm(Y); X = X ? norm(sub(X, mul(Y, dot(X, Y)))) : anyPerp(Y); return { o, X, Y }; };
      /* middle of an outline */
      const shut = (outline) => { const c = outline.reduce((s, o) => [s[0] + o[0], s[1] + o[1]], [0, 0]).map((x) => x / outline.length); return c; };

      function cap(b, f, S, U, prof, inset, nrm) {   // flat end of a tube
        const s = b.p.length / 3, n = prof.length; for (let j = 0; j < n; j++) { const o = prof[j]; vert(b, add(f, add(mul(S, o[0] - o[2] * inset), mul(U, o[1] - o[3] * inset))), nrm, 0.5, 0.5); } return s;
      }
      /* Tube along a path. o: w, h (h = the direction `up`), or r for a round one; bend: radius of the corners; up; cap: false leaves it open. */
      function sweep(m, pts, o) {
        const b = buf(m), prof = o.r ? roundOutline(o.r, o.n || 14) : rectOutline(o.w, o.h, o.round == null ? Math.min(0.011, 0.3 * Math.min(o.w, o.h)) : o.round, o.q || 3), n = prof.length;
        const path = rounded(pts, o.bend || 0.06, o.arc), bev = o.r ? Math.min(0.002, o.r * 0.25) : 0.003; let last = -1, dist = 0;
        let U = o.up || (Math.abs(path[0].t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]);
        const per = []; let acc = 0; for (let j = 0; j < n; j++) { per.push(acc); const c = prof[(j + 1) % n]; acc += Math.hypot(c[0] - prof[j][0], c[1] - prof[j][1]); }
        piece(() => path.forEach((q, i) => {
          U = norm(sub(U, mul(q.t, dot(U, q.t)))); const S = cross(U, q.t), first = i === 0, end = i === path.length - 1;   // S × U = t
          if (i) dist += len(sub(q.p, path[i - 1].p));
          const ring = (p, inset, k, d) => { const s = b.p.length / 3; for (let j = 0; j < n; j++) { const e = prof[j]; vert(b, add(p, add(mul(S, e[0] - e[2] * inset), mul(U, e[1] - e[3] * inset))), norm(add(add(mul(S, e[2]), mul(U, e[3])), mul(q.t, k))), d, per[j]); } return s; };
          const fan = (s, flip) => { for (let j = 1; j < n - 1; j++) flip ? b.i.push(s, s + j + 1, s + j) : b.i.push(s, s + j, s + j + 1); };
          if (first && o.cap !== false) { fan(cap(b, q.p, S, U, prof, bev, mul(q.t, -1)), true); last = ring(q.p, bev, -1, 0); const r = ring(add(q.p, mul(q.t, bev)), 0, 0, bev); strip(b, last, r, n, true); last = r; return; }
          if (end && o.cap !== false) { const r = ring(sub(q.p, mul(q.t, bev)), 0, 0, dist - bev), e = ring(q.p, bev, 1, dist); strip(b, last, r, n, true); strip(b, r, e, n, true); fan(cap(b, q.p, S, U, prof, bev, q.t), false); return; }
          const r = ring(q.p, 0, 0, dist); if (last >= 0) strip(b, last, r, n, true); last = r;
        }));
      }
      /* Round body about an axis. prof: [radius, height] from the bottom centre outwards and up. */
      const lathe = (m, o, axis, prof, n, hard) => shell(m, frameOf(o, axis), circle(n || 24).map((p) => [0, 0, p[2], p[3]]), prof, (x, z, y, j) => [y, j * 2 * PI * Math.hypot(x, z)], hard);

      /* ----- pieces ----- */
      const bolt = (p, axis, r) => {   // washer and hexagonal head
        const R = r || 0.009; lathe(FINISH.steel, p, axis, [[R * 1.45, 0], [R * 1.45, 0.0016], [0, 0.0016]], 10);
        lathe(FINISH.steel, add(p, mul(norm(axis), 0.0016)), axis, [[R, 0], [R, R * 0.62], [R * 0.82, R * 0.8], [0, R * 0.8]], 6, 0.95);
      };
      /* Fillet of weld where a tube of section w × h meets a surface at p, seen along `axis` (away from the surface). */
      const weld = (m, p, axis, w, h, up) => { const f = frameOf(p, axis, cross(up || (Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), norm(axis))); shell(m, f, rectOutline(w, h, 0.011, 2), [[0.006, 0], [0.0035, 0.0035], [0, 0.007]], null, -1); };
      /* Triangular stiffener in the corner at p between directions a and b (lengths la, lb). */
      const gusset = (m, p, a, b, la, lb, t) => {
        a = norm(a); b = norm(b); let Y = norm(cross(b, a)); const th = t || 0.006, f = { o: sub(p, mul(Y, th / 2)), X: a, Y }, U = cross(Y, a), k = dot(b, U) > 0 ? 1 : -1;
        const P = k > 0 ? [[0, 0], [la, 0], [la, 0.008], [0.008, lb], [0, lb]] : [[0, 0], [0, -lb], [0.008, -lb], [la, -0.008], [la, 0]];
        plate(m, f, P, 0.003, th, 0.0015);
      };
      /* Flat plate with the outline P (points in X, Y × X of frame f), thickness th along Y. */
      function plate(m, f, P, r, th, bevel, uv) {
        const o = polyOutline(P, r, 3), c = shut(o), b = bevel == null ? 0.002 : bevel; faces(m, f, o, c, th, b, uv);
      }
      function faces(m, f, o, c, th, b, uv) {   // side with bevels plus two fans from the centre
        shell(m, f, o, [[-b, 0], [0, b], [0, th - b], [-b, th]], uv, -1);
        const B = buf(m), U = cross(f.Y, f.X), at = (x, z, y) => add(f.o, add(mul(f.X, x), add(mul(U, z), mul(f.Y, y))));
        piece(() => [[0, -1], [th, 1]].forEach(([y, k]) => {
          const N = mul(f.Y, k), t0 = uv ? uv(c[0], c[1], y) : [0.5, 0.5], s = vert(B, at(c[0], c[1], y), N, t0[0], t0[1]);
          o.forEach((q) => { const x = q[0] - q[2] * b, z = q[1] - q[3] * b, t = uv ? uv(x, z, y) : [0.5, 0.5]; vert(B, at(x, z, y), N, t[0], t[1]); });
          for (let j = 0; j < o.length; j++) { const a = s + 1 + j, d = s + 1 + (j + 1) % o.length; k > 0 ? B.i.push(s, a, d) : B.i.push(s, d, a); }
        }));
      }
      /* Box with rounded edges, centred at c. w along X, h along Y (up), d along the third axis. */
      const box = (m, c, w, h, d, o) => {
        o = o || {}; const f = frameOf(c, o.Y || [0, 1, 0], o.X || [1, 0, 0]); f.o = sub(c, mul(f.Y, h / 2)); const out = rectOutline(w, d, o.round == null ? Math.min(0.008, 0.25 * Math.min(w, d)) : o.round, 2);
        faces(m, f, out, [0, 0], h, o.bevel == null ? 0.003 : o.bevel, o.uv);
      };
      /* Rubber foot under a floor tube; y = underside of the tube. */
      const rubberFoot = (x, z, y) => lathe(FINISH.rubber, [x, 0, z], [0, 1, 0], [[0, 0.0005], [0.027, 0.0005], [0.029, 0.004], [0.026, y + 0.001]], 14);
      /* Tube that lies on the floor on its feet, closed with plastic caps. */
      const FLOOR = 0.012, floorTube = (a, b, w, h, feet) => {
        const y = FLOOR + h / 2, A = [a[0], y, a[1]], B = [b[0], y, b[1]], d = norm(sub(B, A));
        sweep(FINISH.frame, [A, B], { w, h, up: [0, 1, 0] });
        (feet || [0, 1]).forEach((k) => {
          const p = k ? B : A, s = k ? 1 : -1;
          sweep(FINISH.shell, [add(p, mul(d, s * -0.012)), add(p, mul(d, s * 0.006))].sort((q, r) => (dot(sub(q, r), d) > 0 ? 1 : -1)), { w: w + 0.005, h: h + 0.004, up: [0, 1, 0] });
          const c = add(p, mul(d, s * -0.045)); rubberFoot(c[0], c[2], FLOOR);
        });
      };
      /* Post from the floor tube (or any height y0) up to y1 with its weld. */
      const post = (m, x, z, y0, y1, w, d, noWeld) => { sweep(m, [[x, y0, z], [x, y1, z]], { w, h: d, up: [0, 0, 1] }); if (!noWeld) weld(m, [x, y0, z], [0, 1, 0], w, d); };

      /* Upholstered pad. f: centre of its top surface, X = width, Y = the way it faces. o: r corner radius, t thickness, crown, seam ('x' or
         'z' with an offset): a stitched seam across. The board, the piping and the cushion are separate finishes. */
      function pad(f, w, l, o) {
        o = o || {}; const r = o.r || 0.055, t = o.t || 0.06, c = o.crown == null ? 0.006 : o.crown, R = Math.min(0.022, t * 0.45), m = o.mat || (o.seam != null ? FINISH.seam : FINISH.vinyl), hm = Math.min(w, l) / 2;
        const g = { o: f.o, X: norm(f.X), Y: norm(f.Y) }, out = rectOutline(w, l, r, 5), P = [[-0.010, -t + 0.004], [-0.003, -t + 0.010], [0, -t * 0.66], [0, -t * 0.45]];
        const crown = (d) => -c * Math.pow(1 - Math.min(1, d / hm), 2);
        for (let i = 1; i <= 5; i++) { const a = i / 5 * PI / 2, d = R * (1 - Math.cos(a)); P.push([-d, crown(d) - R * (1 - Math.sin(a))]); }
        [0.36, 0.6, 0.98].forEach((k) => { const d = Math.max(R * 1.3, hm * k); P.push([-d, crown(d)]); });
        const along = o.seamAxis === 'x' ? 0 : 1, at = o.seam || 0;
        cushion(m, g, out, P, w, l, (x, z) => (along ? [z - at, x] : [x - at, z]));
        if (o.bare) return;
        shell(FINISH.piping, g, out, [[-0.004, -t + 0.0005], [0.0012, -t + 0.0015], [0.0030, -t + 0.004], [0.0012, -t + 0.0068], [-0.004, -t + 0.008]], null, -1);
        faces(FINISH.shell, { o: add(g.o, mul(g.Y, -t - 0.012)), X: g.X, Y: g.Y }, rectOutline(w - 0.016, l - 0.016, r, 3), [0, 0], 0.014, 0.004);
      }
      /* Like shell, but the outline shrinks as a rounded rectangle, so that it can close at the middle without folding. */
      function cushion(m, f, out0, P, w, l, uv) {
        const b = buf(m), U = cross(f.Y, f.X), n = out0.length; let last = -1;
        piece(() => P.forEach((q, i) => {
          const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)], de = c[0] - a[0], dh = c[1] - a[1], ll = Math.hypot(de, dh) || 1, ne = dh / ll, ny = -de / ll, s = b.p.length / 3;
          for (let j = 0; j < n; j++) {
            const o = out0[j], hx = Math.max(0.0005, w / 2 + q[0]), hz = Math.max(0.0005, l / 2 + q[0]), x = Math.max(-hx, Math.min(hx, o[0] + o[2] * q[0])), z = Math.max(-hz, Math.min(hz, o[1] + o[3] * q[0]));
            const N = norm(add(add(mul(f.X, o[2] * ne), mul(U, o[3] * ne)), mul(f.Y, ny))), t = uv(x, z); vert(b, add(f.o, add(mul(f.X, x), add(mul(U, z), mul(f.Y, q[1])))), N, t[0], t[1]);
          }
          if (last >= 0) strip(b, last, s, n, true); last = s;
        }));
      }
      /* Foam roller from a to b: soft ends, a stitched seam near each end and an end cap with its bolt. */
      function roller(a, b, r, m) {
        const L = len(sub(b, a)), d = norm(sub(b, a)), e = Math.min(0.016, r * 0.35), P = [[r * 0.5, 0]];
        for (let i = 0; i <= 4; i++) { const t = i / 4 * PI / 2; P.push([r - e + e * Math.sin(t), e - e * Math.cos(t)]); }
        P.push([r * 1.012, L / 2]); for (let i = 4; i >= 0; i--) { const t = i / 4 * PI / 2; P.push([r - e + e * Math.sin(t), L - e + e * Math.cos(t)]); } P.push([r * 0.5, L]);
        const f = frameOf(a, d); shell(m || FINISH.seam, f, circle(28).map((p) => [0, 0, p[2], p[3]]), P, (x, z, y, j) => [L / 2 - Math.abs(y - L / 2) - 0.03, j * 2 * PI * r], 0.5);
        [[a, -1], [b, 1]].forEach(([p, s]) => { lathe(FINISH.shell, add(p, mul(d, s * -0.004)), mul(d, s), [[r * 0.62, 0], [r * 0.62, 0.006], [r * 0.56, 0.009], [0, 0.009]], 20); bolt(add(p, mul(d, s * 0.005)), mul(d, s), 0.007); });
      }
      /* Rubber grip from a to b on a bar of radius r0, with a metal ring at each end. */
      function grip(a, b, r, m) {
        const L = len(sub(b, a)), d = norm(sub(b, a)); lathe(m || FINISH.grip, a, d, [[0, 0], [r * 0.9, 0], [r, 0.003], [r, L - 0.003], [r * 0.9, L], [0, L]], 18, 0.5);
        [[a, -1], [b, 1]].forEach(([p, s]) => lathe(FINISH.steel, p, mul(d, s), [[r * 1.04, -0.004], [r * 1.04, 0.003], [r * 0.9, 0.005], [0, 0.005]], 18));
      }
      /* Pulley: grooved wheel on an axle along X; the cable's centre line runs at radius r. to: where its two cheek plates are fixed. */
      function pulley(c, r, to) {
        lathe(FINISH.shell, sub(c, [0.011, 0, 0]), [1, 0, 0], [[0.012, 0], [r - 0.012, 0.002], [r + 0.007, 0], [r + 0.008, 0.003], [r - 0.004, 0.008], [r - 0.004, 0.014], [r + 0.008, 0.019], [r + 0.007, 0.022], [r - 0.012, 0.020], [0.012, 0.022]], 28);
        lathe(FINISH.steel, sub(c, [0.013, 0, 0]), [1, 0, 0], [[0, 0], [0.013, 0], [0.013, 0.026], [0, 0.026]], 14);
        if (!to) return;
        const v = sub(to, c), L = len(v), Z = norm(v), hw = Math.min(0.026, r * 0.55);
        [-1, 1].forEach((s) => {
          const f = { o: [c[0] + s * 0.020 - 0.002, c[1], c[2]], X: Z, Y: [1, 0, 0] };
          plate(FINISH.frame, f, [[-hw, -hw], [L, -hw], [L, hw], [-hw, hw]], [hw * 0.98, 0.004, 0.004, hw * 0.98], 0.004, 0.001);
          bolt([c[0] + s * 0.022, c[1], c[2]], [s, 0, 0], 0.008);
        });
      }
      /* Cable that wraps a wheel (centre c, radius r, plane YZ) from angle a0 to a1 (0 = +z, 90° = up). */
      function wrap(c, r, a0, a1) {
        const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.2)), P = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; P.push([c[0], c[1] + r * Math.sin(a), c[2] + r * Math.cos(a)]); }
        const b = buf(FINISH.cable), o = roundOutline(0.0042, 8); let last = -1;
        piece(() => P.forEach((p, i) => { const a = a0 + (a1 - a0) * i / n, N = [0, Math.sin(a), Math.cos(a)], s = b.p.length / 3, k = a1 > a0 ? 1 : -1; o.forEach((q) => vert(b, add(p, add(mul(N, q[0]), [k * q[1], 0, 0])), add(mul(N, q[2]), [k * q[3], 0, 0]), 0.5, 0.5)); if (last >= 0) strip(b, s, last, o.length, true); last = s; }));
      }
      const cable = (a, b) => sweep(FINISH.cable, [a, b], { r: 0.0042, n: 8, cap: false });
      /* Pop-pin: the knob one pulls to change a setting. */
      const knob = (p, axis, r) => { const R = r || 0.014, d = norm(axis); lathe(FINISH.steel, p, d, [[0.008, 0], [0.008, 0.022], [0, 0.022]], 12); lathe(FINISH.adjust, add(p, mul(d, 0.018)), d, [[0, 0], [R * 0.72, 0], [R * 0.72, 0.006], [R, 0.010], [R, 0.020], [R * 0.8, 0.026], [0, 0.027]], 18, 0.5); };
      /* Number or word painted on a face. X, Y: right and up as one reads it. */
      function mark(name, c, X, Y, w, h) {
        const u = markCell[name], b = buf(FINISH.mark), N = cross(X, Y), s = b.p.length / 3; if (!u) return;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => vert(b, add(c, add(mul(X, i * w / 2), mul(Y, j * h / 2))), N, i < 0 ? u[0] : u[2], j < 0 ? u[1] : u[3])); b.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
      }
      /* Iron disc with raised rim and hub, centred at c, thickness th along axis d. */
      function disc(c, d, r, th, word) {
        const o = sub(c, mul(d, th / 2)), h = th, k = Math.min(0.006, th * 0.2), P = [[0.026, 0], [0.052, 0], [0.056, k], [r * 0.82, k], [r * 0.86, 0], [r - 0.004, 0], [r, 0.004], [r, h - 0.004], [r - 0.004, h], [r * 0.86, h], [r * 0.82, h - k], [0.056, h - k], [0.052, h], [0.026, h]];
        lathe(FINISH.iron, o, d, P, 48, 0.9);
        if (word) [-1, 1].forEach((s) => { const N = mul(d, s), Y = [0, 1, 0], X = cross(Y, N), p = add(c, mul(N, th / 2 - k + 0.0006)); mark('ATLAS', add(p, mul(Y, r * 0.56)), X, Y, r * 0.62, r * 0.207); mark(word, sub(p, mul(Y, r * 0.56)), X, Y, r * 0.5, r * 0.25); });
      }

      return {
        shell, sweep, lathe, bolt, weld, gusset, plate, box, rubberFoot, floorTube, post, pad, roller, grip, pulley, wrap, cable, knob, mark, disc, frameOf, FLOOR, foot,
        done: function () {
          bag.forEach((b, m) => {
            const g = new T.BufferGeometry();
            g.setAttribute('position', new T.BufferAttribute(new Float32Array(b.p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(b.n), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(b.u), 2));
            g.setIndex(b.i); const q = new T.Mesh(g, look ? look(m) : m); q.renderOrder = q.material.userData.order || 0; group.add(q);
          });
          bag.clear(); return foot;
        }
      };
    }
    /* See-through versions of the finishes. All pieces with the same `family` end up in one mesh; its opacity is set in setCamera().
       faded: the parts that may stand between the camera and the figure. ghost(name, hide): a rule of its own, hide(yaw) = 0..1. */
    const variants = {};
    function variant(m, family, hide) {
      const k = family + m.uuid; if (variants[k]) return variants[k];
      const f = m.clone(); f.transparent = true; f.userData = { kind: m.userData.kind, family, hide, order: hide ? 1 : 0 }; return (variants[k] = f);
    }
    const faded = (m) => variant(m, 'fade', null), ghost = (name, hide) => (m) => variant(m, name, hide);
    const ghostOf = (m, hide) => { m.userData.hide = hide; return m; };   // for a material that is not a finish

    /* ---------- cable geometry (plane YZ) ---------- */
    /* Where a cable from point p touches a wheel (centre c, radius r): side = +1 or −1 chooses between the two tangents. Returns the angle. */
    function touch(p, c, r, side) {
      const dz = p[2] - c[2], dy = p[1] - c[1], d = Math.max(r * 1.0001, Math.hypot(dz, dy)); return Math.atan2(dy, dz) + side * Math.acos(r / d);
    }
    const onWheel = (c, r, a) => [c[0], c[1] + r * Math.sin(a), c[2] + r * Math.cos(a)];
    /* A straight piece of cable whose ends move: set(a, b) in update(). */
    const linkGeo = new T.CylinderGeometry(0.0042, 0.0042, 1, 8, 1, true), UP = new T.Vector3(0, 1, 0), _d = new T.Vector3();
    function link(group, fade) {
      const m = new T.Mesh(linkGeo, fade ? faded(FINISH.cable) : FINISH.cable); group.add(m);
      return (a, b) => { _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(UP, _d.normalize()); };
    }

    /* ---------- shadow on the floor under what stands on it ---------- */
    /* Convex outline of a piece seen from above, and how high it floats. */
    function footprint(P) {
      let lo = Infinity; for (const p of P) lo = Math.min(lo, p[1]);
      if (lo > 0.5) return null;
      const Q = P.filter((p) => p[1] < lo + 0.35).map((p) => [p[0], p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
      return { lo, hull: half(Q).concat(half(Q.reverse())) };
    }
    const FN = 160, FS = 4.8;   // texels and metres across
    function footprintMap(foot, cz) {
      const near = new Float32Array(FN * FN), far = new Float32Array(FN * FN), px = (x, z) => [(x / FS + 0.5) * FN, ((z - cz) / FS + 0.5) * FN];
      foot.forEach((f) => {
        if (!f || f.hull.length < 3) return; const H = f.hull.map((p) => px(p[0], p[1])), n = H.length; let x0 = FN, x1 = 0, y0 = FN, y1 = 0;
        H.forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
        const kn = Math.pow(Math.max(0, 1 - f.lo / 0.09), 2), kf = Math.pow(Math.max(0, 1 - f.lo / 0.5), 1.5);
        for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(FN - 1, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(FN - 1, x1); x++) {
          let c = 1; for (let i = 0; i < n && c > 0; i++) { const a = H[i], b = H[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1; c = Math.min(c, ((x + 0.5 - a[0]) * -ey + (y + 0.5 - a[1]) * ex) / l + 0.5); }
          if (c > 0) { const o = y * FN + x; near[o] = Math.max(near[o], c * kn); far[o] = Math.max(far[o], c * kf); }
        }
      });
      const blur = (a, r) => { const t = new Float32Array(FN * FN), w = 2 * r + 1; for (const [s, d, dx, dy] of [[a, t, 1, FN], [t, a, FN, 1]]) for (let i = 0; i < FN; i++) { let q = 0; for (let k = -r; k < FN; k++) { if (k + r < FN) q += s[i * dy + (k + r) * dx]; if (k - r - 1 >= 0) q -= s[i * dy + (k - r - 1) * dx]; if (k >= 0) d[i * dy + k * dx] = q / w; } } };
      blur(near, 1); blur(near, 1); blur(far, 5); blur(far, 5); blur(far, 4);
      const d = new Uint8Array(FN * FN * 4); for (let i = 0; i < FN * FN; i++) { d[i * 4] = Math.round(255 * Math.min(1, near[i])); d[i * 4 + 1] = Math.round(255 * Math.min(1, far[i])); d[i * 4 + 3] = 255; }
      return texture(d, FN, false);
    }

    /* ---------- floor ---------- */
    const FLOOR_U = { uFoot: { value: null }, uFootAt: { value: new T.Vector3(0, 0, 1 / FS) }, uMarks: { value: MARKS }, uTone: { value: new T.Vector4(0.42, 0.43, 0.44, 1) }, uFar: { value: new T.Color(0, 0, 0) } };
    const floorMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.5 });
    floorMat.onBeforeCompile = function (s) {
      for (const k in FLOOR_U) s.uniforms[k] = FLOOR_U[k];
      s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vP;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec3 vP; uniform sampler2D uFoot; uniform sampler2D uMarks; uniform vec3 uFootAt; uniform vec4 uTone; uniform vec3 uFar;\n#include <common>')
        .replace('#include <color_fragment>', [
          'vec2 fp = vP.xz; float fr = length(fp - uFootAt.xy);',
          'vec2 fst = texture2D(uMarks, fp * 0.31).gb; float fcl = texture2D(uMarks, fp * 0.083 + 0.37).g;',
          'vec3 fc = uTone.rgb * (1.0 + 0.30 * (fcl - 0.5) + 0.16 * (fst.x - 0.5) + 0.07 * (fst.y - 0.5));',
          'vec2 fj = abs(fract((fp - vec2(0.0, -0.75)) / 1.8 + vec2(0.5, 0.0)) - 0.5) * 1.8, fjw = fwidth(fp) + 1e-5;',   // distance to the nearest saw cut
          'vec2 fcut = (1.0 - smoothstep(vec2(0.0015), vec2(0.0035) + fjw, fj)) * min(vec2(1.0), 0.0035 / fjw + 0.25);',
          'fc *= 1.0 - 0.42 * max(fcut.x, fcut.y);',
          'vec2 fo = texture2D(uFoot, (fp - uFootAt.xy) * uFootAt.z + 0.5).rg;',
          'fc *= (1.0 - 0.66 * fo.x) * (1.0 - 0.55 * fo.y);',
          'fc *= mix(1.12, 0.80, smoothstep(0.2, 2.6, fr));',   // a pool of light around the figure
          'diffuseColor.rgb = fc;'
        ].join('\n'))
        /* the shadow of the sun gets a wider, softer edge here than on the figure */
        .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(/directionalLightShadow\.shadowRadius/g, '4.5'))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.35 * (fcl - 0.5) + 0.2 * fo.y, 0.2, 1.0);')
        /* the far floor melts into the page: first in colour, then in opacity */
        .replace('#include <tonemapping_fragment>', [
          'float fgr = abs(normalize(vViewPosition).y), ffar = smoothstep(1.1, 5.2, fr);',
          'gl_FragColor.rgb = mix(gl_FragColor.rgb, uFar, ffar * uTone.a);',
          'gl_FragColor.a *= (1.0 - smoothstep(1.3, 6.4, fr)) * smoothstep(0.0, 0.05, abs(dot(normalize(cameraPosition - vP), vec3(0.0, 1.0, 0.0))));',
          '#include <tonemapping_fragment>'
        ].join('\n'));
    };
    const floor = new T.Mesh(new T.CircleGeometry(6.5, 64), floorMat);
    floor.rotation.x = -PI / 2; floor.position.y = 0; floor.renderOrder = -1; floor.userData.noCast = true;
    const maps = {};
    /* Puts the floor under an exercise. pieces(): the outlines to darken (only asked for the first time). */
    function standOn(key, z, pieces) {
      if (!maps[key]) maps[key] = footprintMap(pieces(), z);
      FLOOR_U.uFoot.value = maps[key]; FLOOR_U.uFootAt.value.set(0, z, 1 / FS); floor.position.z = z;
    }
    /* An oval of contact, for the figure's own feet. */
    const oval = (x, z, rx, rz, turn, lo) => { const h = []; for (let i = 0; i < 12; i++) { const a = 2 * PI * i / 12, u = Math.cos(a) * rx, v = Math.sin(a) * rz; h.push([x + u * Math.cos(turn) + v * Math.sin(turn), z - u * Math.sin(turn) + v * Math.cos(turn)]); } return { lo: lo || 0, hull: h }; };

    /* ---------- theme ---------- */
    /* The floor is lit concrete; its tone and the colour it dissolves into follow the page (light or dark, from the system or data-theme). */
    const WALL = { value: new T.Color() };
    function dress(stageEl) {
      const p = document.createElement('i'); p.style.cssText = 'display:none;color:var(--stage-b)'; stageEl.appendChild(p);
      const c = (getComputedStyle(p).color.match(/[\d.]+/g) || [200, 208, 217]).map(Number); p.remove();
      const dark = (c[0] + c[1] + c[2]) / 3 < 110;
      FLOOR_U.uFar.value.setRGB(c[0] / 255, c[1] / 255, c[2] / 255).convertSRGBToLinear();
      floorMat.envMapIntensity = dark ? 0.26 : 0.5; WALL.value.setRGB(dark ? 0.030 : 0.47, dark ? 0.034 : 0.485, dark ? 0.039 : 0.50);
      if (dark) FLOOR_U.uTone.value.set(0.030, 0.033, 0.037, 0.85); else FLOOR_U.uTone.value.set(0.245, 0.250, 0.256, 0.9);
      return dark;
    }

    return { FINISH, KIND, SURFACE, GRAIN, MARKS, kit, link, touch, onWheel, faded, ghost, ghostOf, floor, wallTone: WALL, floorFar: FLOOR_U.uFar, standOn, oval, dress, lin };
  };
})(typeof window !== 'undefined' ? window : globalThis);
