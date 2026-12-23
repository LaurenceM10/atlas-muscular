/* Atlas Muscular — how the figure's skin looks: colour, fine relief, light that softens into the shadow, and the shade that one part of the
   body casts on another (arm on ribs, thigh on belly). Everything is worked out inside the body's own material: no extra pass, no extra
   draw call. What differs from vertex to vertex comes ready-made in skin.js (tools/bake-skin.mjs).

   dress(THREE, o) is called once by app.js:
   refine(mesh, far, skip) is called before that, to round the coarse parts of the body.
     o.geometry   the body, already with position, normal, skinIndex, skinWeight
     o.from       for each vertex added by refine, the two it lies between
     o.material   the skin's MeshStandardMaterial; o.live(shader) adds the live motion
     o.mesh       the SkinnedMesh; o.bone(name) gives one of its bones; o.joints is ATLAS_BODY.meta.joints
   and returns { grip(name, idx) }, which app.js calls when the hands change. */
(function (root) {
  'use strict';
  const S = root.ATLAS_SKIN;
  const bytes = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };

  /* A small tile that repeats without a seam. R, G: slope of the skin's fine furrows; B: their height; A: soft blotches. */
  function tile(T) {
    const N = 128, C = 26, d = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const px = new Float32Array(C * C), py = new Float32Array(C * C); for (let i = 0; i < C * C; i++) { px[i] = rnd(); py[i] = rnd(); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {   // distance to the borders of irregular cells
      const u = x / N * C, v = y / N * C, cx = Math.floor(u), cy = Math.floor(v); let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const q = ((cy + j + C) % C) * C + ((cx + i + C) % C), dx = cx + i + px[q] - u, dy = cy + j + py[q] - v, e = Math.sqrt(dx * dx + dy * dy);
        if (e < a) { b = a; a = e; } else if (e < b) b = e;
      }
      h[y * N + x] = Math.min(1, (b - a) * 2.2);
    }
    const layers = [3, 7, 15].map((n) => { const g = new Float32Array(n * n); for (let i = 0; i < n * n; i++) g[i] = rnd(); return [n, g]; }), s = (t) => t * t * (3 - 2 * t);
    const soft = (x, y) => { let r = 0, k = 0.55; for (const [n, g] of layers) { const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), q = (p, r2) => g[(r2 % n) * n + p % n]; r += k * ((q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b); k *= 0.58; } return r / 1.05; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4, at = (i, j) => h[((j + N) % N) * N + (i + N) % N];
      d[o] = 127.5 + 100 * (at(x + 1, y) - at(x - 1, y)); d[o + 1] = 127.5 + 100 * (at(x, y + 1) - at(x, y - 1)); d[o + 2] = 255 * h[y * N + x]; d[o + 3] = 255 * soft(x, y);
    }
    const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  /* Rounds the outline where the mesh is coarse (skull, shoulders, hips): an edge whose true curve strays more than `far` metres from the
     straight line gets a point on that curve. Both triangles of an edge agree on it, so nothing opens. New vertices go at the end: the
     old ones keep their numbers. skip(v): vertices that must not be touched. */
  function refine(m, far, skip) {
    const P = Array.from(m.pos), N = Array.from(m.nrm), si = Array.from(m.si), sw = Array.from(m.sw), n0 = P.length / 3, mid = new Map(), from = [], out = [];
    const cut = (a, b) => {
      const k = a < b ? a * 65536 + b : b * 65536 + a; let v = mid.get(k); if (v !== undefined) return v; v = -1;
      if (!skip(a) && !skip(b)) {
        const c = [0, 0, 0], q = [0, 0, 0]; let da = 0, db = 0;
        for (let i = 0; i < 3; i++) { c[i] = (P[a * 3 + i] + P[b * 3 + i]) / 2; da += (c[i] - P[a * 3 + i]) * N[a * 3 + i]; db += (c[i] - P[b * 3 + i]) * N[b * 3 + i]; }
        let l = 0; for (let i = 0; i < 3; i++) { q[i] = -0.36 * (da * N[a * 3 + i] + db * N[b * 3 + i]); l += q[i] * q[i]; }
        if (l > far * far) {
          if (c[1] < 0.22 && l > 0.0013 * 0.0013) { const k = 0.0013 / Math.sqrt(l); for (let i = 0; i < 3; i++) q[i] *= k; }   // hips and legs: stay under the muscles laid on them, 1.4 mm out
          v = P.length / 3; P.push(c[0] + q[0], c[1] + q[1], c[2] + q[2]); from.push(a, b);
          const k = [0, 1, 2].map((i) => N[a * 3 + i] + N[b * 3 + i]), kl = Math.hypot(k[0], k[1], k[2]) || 1; N.push(k[0] / kl, k[1] / kl, k[2] / kl);
          const w = {}; for (let i = 0; i < 4; i++) { w[si[a * 4 + i]] = (w[si[a * 4 + i]] || 0) + sw[a * 4 + i]; w[si[b * 4 + i]] = (w[si[b * 4 + i]] || 0) + sw[b * 4 + i]; }
          const t = Object.keys(w).map((x) => [+x, w[x]]).sort((x, y) => y[1] - x[1]).slice(0, 4); while (t.length < 4) t.push([0, 0]);
          const sum = t.reduce((x, y) => x + y[1], 0) || 1; t.forEach((x) => { si.push(x[0]); sw.push(x[1] / sum); });
        }
      }
      mid.set(k, v); return v;
    };
    for (let f = 0; f < m.idx.length; f += 3) {
      let a = m.idx[f], b = m.idx[f + 1], c = m.idx[f + 2], x = cut(a, b), y = cut(b, c), z = cut(c, a);
      const n = (x >= 0) + (y >= 0) + (z >= 0);
      if (!n) { out.push(a, b, c); continue; }
      if (n === 3) { out.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
      while (n === 1 ? x < 0 : z >= 0) { const t = a, u = x; a = b; b = c; c = t; x = y; y = z; z = u; }   // turn it: one cut on ab, or the uncut side on ca
      if (n === 1) out.push(a, x, c, x, b, c); else out.push(x, b, y, a, x, y, a, y, c);
    }
    return { pos: new Float32Array(P), nrm: new Float32Array(N), si: new Uint16Array(si), sw: new Float32Array(sw), idx: out, from, n0 };
  }

  /* The parts that shade the others, as capsules: [bone, from, to, radius, strength]. */
  const CAPS = [];
  ['L', 'R'].forEach((s) => { const x = s === 'L' ? 1 : -1; CAPS.push(
    ['armB' + s, 'gh' + s, 'elbow' + s, 0.044, 1], ['foreB' + s, 'elbow' + s, 'wrist' + s, 0.036, 1], ['thigh' + s, 'hip' + s, 'knee' + s, 0.072, 1], ['shin' + s, 'knee' + s, 'ankle' + s, 0.048, 1],
    ['torso', [0.055 * x, 0.08, 0.04], [0.075 * x, 0.40, 0.035], 0.098, 0.9]); });
  CAPS.push(['torso', [0, 0.74, 0.045], [0, 0.78, 0.045], 0.085, 0.9]);

  /* Close-cropped hair: how far inside the hairline a point of the head is, in metres (rest pose, y and z as in ATLAS_BODY). */
  const HAIR = [
    'float skHairline(vec3 p) {',
    '  float x = abs(p.x), front = p.y - 0.812 - 0.007 * exp(-pow((x - 0.043) / 0.016, 2.0)) + 0.02 * smoothstep(0.05, 0.075, x);',
    '  float low = mix(mix(0.667, 0.756, smoothstep(0.014, 0.036, p.z)), 0.730, smoothstep(0.060, 0.070, p.z));',   // nape, over the ear, sideburn
    '  return max(front, min(0.088 + 0.28 * (p.y - 0.765) - p.z, p.y - low));',
    '}'
  ].join('\n');
  const VERT_DECL = [
    '#define CAPS ' + CAPS.length,
    'attribute vec4 skA; attribute vec3 skN; uniform vec4 uCapA[CAPS]; uniform vec4 uCapB[CAPS];',
    'varying vec4 vSk; varying vec3 vRest; varying vec3 vRestN; varying float vNear;',
    'float shadeOf(vec3 p, vec3 n) {',   // how much of what the skin at p sees is covered by the other parts
    '  float open = 1.0;',
    '  for (int i = 0; i < CAPS; i++) {',
    '    vec3 a = uCapA[i].xyz, ab = uCapB[i].xyz - a; float r = uCapA[i].w, t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);',
    '    vec3 d = a + ab * t - p; float l = max(length(d), 1e-4), q = r / max(l, r);',
    '    float c = clamp((dot(n, d) / l + 0.12) / 1.12, 0.0, 1.0);',   // a convex surface has its own bone behind it: c = 0
    '    open *= 1.0 - min(0.8, 1.35 * uCapB[i].w * c * q * q);',
    '  }',
    '  return open;',
    '}', HAIR
  ].join('\n');
  const FRAG_DECL = [
    'uniform sampler2D uSkinTile; varying vec4 vSk; varying vec3 vRest; varying vec3 vRestN; varying float vNear;',
    'vec4 skFine, skWide; vec3 skW; float skHair, skBrow, skLip, skStrand;',
    'vec4 skinTile(float k) { return texture2D(uSkinTile, vRest.zy * k) * skW.x + texture2D(uSkinTile, vRest.xz * k) * skW.y + texture2D(uSkinTile, vRest.xy * k) * skW.z; }', HAIR
  ].join('\n');
  /* Lips, eyebrows and hair, drawn by position so that their edges are finer than the mesh. */
  const FACE = [
    'skHair = 0.0; skBrow = 0.0; skLip = 0.0; skStrand = 0.5;',
    'if (vRest.y > 0.58 && abs(vRest.x) < 0.12) {',
    '  float x = abs(vRest.x), y = vRest.y, z = vRest.z, g = skFine.b - 0.55;',
    '  vec3 st = vRest * 31.0; st.xz += (skWide.a - 0.5) * 1.6; float lo = 0.15; skStrand = texture2D(uSkinTile, vec2(st.z + st.y * 0.35, st.y * lo)).b * skW.x + texture2D(uSkinTile, vec2(st.x, st.z * lo)).b * skW.y + texture2D(uSkinTile, vec2(st.x + st.y * 0.2, st.y * lo)).b * skW.z;',   // the same tile stretched along the hair
    '  skHair = smoothstep(-0.0035, 0.0065, skHairline(vRest) + (skWide.a - 0.5) * 0.010 + (skStrand - 0.5) * 0.006) * (1.0 - smoothstep(0.26, 0.42, vSk.y));',
    '  float u = clamp((x - 0.013) / 0.041, 0.0, 1.0), by = 0.7585 + 0.0075 * sin(2.3 * u) - 0.0045 * u * u, bh = mix(0.0048, 0.0014, u * u);',
    '  skBrow = smoothstep(1.25, 0.35, abs(y - by) / bh + (skStrand - 0.5) * 0.7) * smoothstep(0.010, 0.017, x) * smoothstep(0.057, 0.049, x) * step(0.1, z);',
    '  float m = clamp(1.0 - pow(x / 0.0262, 2.0), 0.0, 1.0), up = 0.0078 * pow(m, 0.75) - 0.0016 * exp(-pow(x / 0.0045, 2.0)), dn = 0.0088 * pow(m, 0.7), ly = y - 0.6688;',
    '  skLip = smoothstep(-0.0012, 0.0008, min(up - ly, ly + dn)) * smoothstep(0.0, 0.12, m) * step(0.12, z);',
    '}'
  ].join('\n');
  const FRAG_COLOR = [
    'skW = abs(vRestN); skW = skW * skW * skW; skW /= skW.x + skW.y + skW.z;',
    'skFine = skinTile(24.0); skWide = skinTile(3.1);',
    FACE,
    'float skBlot = skWide.a - 0.5, skRel = vSk.z * 2.0 - 1.0;',
    'float skBlood = clamp(vSk.y + skBlot * 0.24, 0.0, 1.0);',
    'vec3 skC = diffuseColor.rgb;',
    'skC = mix(skC, skC * vec3(1.02, 0.63, 0.56), skBlood);',                                     // blood close to the surface
    'skC = mix(skC, skC * vec3(0.93, 0.985, 0.99), clamp(-skBlot * 1.8, 0.0, 1.0));',               // paler, cooler patches
    'skC *= 1.0 + 0.15 * skRel + 0.05 * (skFine.b - 0.6);',
    'skC = mix(skC, skC * vec3(1.03, 0.82, 0.76), clamp(-skRel, 0.0, 1.0) * 0.22);',                 // hollows are warmer
    'skC = mix(skC, vec3(0.70, 0.47, 0.41), vSk.w * 0.65);',
    'skC = mix(skC, skC * vec3(0.80, 0.50, 0.49), skLip * 0.62);',
    'skC = mix(skC, vec3(0.050, 0.035, 0.026) * (0.85 + 0.6 * skStrand), max(skHair * (0.96 - 0.12 * skStrand + 0.12 * skBlot), skBrow * (0.80 - 0.25 * skStrand)));',
    'diffuseColor.rgb = skC;'
  ].join('\n');
  const FRAG_ROUGH = 'roughnessFactor = clamp(0.56 - 0.10 * (skFine.b - 0.55) - 0.16 * skBlot - 0.05 * skRel - 0.24 * vSk.w - 0.12 * skLip + 0.25 * skHair, 0.2, 1.0);';
  const FRAG_NORMAL = [
    'vec2 skG = skFine.rg - 0.5; vec3 skD = vec3(skG.x * (skW.y + skW.z), skG.y * (skW.x + skW.z), skG.x * skW.x + skG.y * skW.y);',
    'skD = mat3(viewMatrix) * skD; normal = normalize(normal - 0.14 * (1.0 - vSk.w) * (1.0 - skHair) * (skD - normal * dot(skD, normal)));'
  ].join('\n');
  /* Light bends into the shadow side, the red more than the rest: that is what makes skin look like skin and not like plaster. */
  const FRAG_LIGHT = [
    'void RE_Direct_Skin(const in IncidentLight directLight, const in GeometricContext geometry, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {',
    '  RE_Direct_Physical(directLight, geometry, material, reflectedLight);',
    '  float nl = dot(geometry.normal, directLight.direction); vec3 w = vec3(0.30, 0.13, 0.09);',
    '  vec3 s = clamp((nl + w) / (1.0 + w), 0.0, 1.0); s *= s;',
    '  reflectedLight.directDiffuse += max(s - max(nl, 0.0), 0.0) * directLight.color * material.diffuseColor;',
    '}',
    '#undef RE_Direct',
    '#define RE_Direct RE_Direct_Skin'
  ].join('\n');
  const FRAG_SHADE = [
    'float skOpen = pow(vSk.x, 1.7) * vNear; vec3 skAo = pow(vec3(skOpen), vec3(0.88, 1.05, 1.10));',
    'reflectedLight.indirectDiffuse *= skAo; reflectedLight.directDiffuse *= mix(vec3(1.0), skAo, 0.8);',
    'reflectedLight.indirectSpecular *= skOpen; reflectedLight.directSpecular *= skOpen * (1.0 - 0.7 * skHair);'
  ].join('\n');
  const FRAG_RIM = 'float skRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);\ngl_FragColor.rgb += vec3(0.30, 0.15, 0.10) * skRim * 0.20 * vNear * (1.0 - skHair);\n';

  function dress(T, o) {
    const g = o.geometry, A0 = bytes(S.A, Uint8Array), n = g.attributes.position.count, n0 = A0.length / 4, A = new Uint8Array(n * 4); A.set(A0);
    const aA = new T.BufferAttribute(A, 4, true); g.setAttribute('skA', aA);
    const D = bytes(S.N, Int8Array), D4 = new Int8Array(n * 4); for (let i = 0; i < n0; i++) for (let k = 0; k < 3; k++) D4[i * 4 + k] = D[i * 3 + k];
    for (let i = n0; i < n; i++) { const a = o.from[(i - n0) * 2] * 4, b = o.from[(i - n0) * 2 + 1] * 4; for (let k = 0; k < 4; k++) { A[i * 4 + k] = (A[a + k] + A[b + k]) / 2; D4[i * 4 + k] = (D4[a + k] + D4[b + k]) / 2; } }
    g.setAttribute('skN', new T.BufferAttribute(D4, 4, true));   // four bytes: what the GPU likes to read
    const capA = CAPS.map((c) => new T.Vector4(0, 0, 0, c[3])), capB = CAPS.map((c) => new T.Vector4(0, 0, 0, c[4])), U = { uCapA: { value: capA }, uCapB: { value: capB }, uSkinTile: { value: tile(T) } };
    const ends = CAPS.map((c) => { const p = (q) => { const v = typeof q === 'string' ? o.joints[q] : q; return new T.Vector3(v[0], v[1], v[2]); }; return [o.bone(c[0]), p(c[1]), p(c[2])]; }), v = new T.Vector3();
    o.mesh.onBeforeRender = function () {   // the capsules follow the bones that are about to be drawn
      for (let i = 0; i < ends.length; i++) {
        const e = ends[i], m = e[0].matrix; v.copy(e[1]).applyMatrix4(m); capA[i].x = v.x; capA[i].y = v.y; capA[i].z = v.z;
        v.copy(e[2]).applyMatrix4(m); capB[i].x = v.x; capB[i].y = v.y; capB[i].z = v.z;
      }
    };
    o.material.onBeforeCompile = function (sh) {
      for (const k in U) sh.uniforms[k] = U[k];
      o.live(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_DECL + '\n#include <common>')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvRestN = objectNormal; objectNormal = normalize(objectNormal + skN); vRest = position; vSk = skA;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (position.y > 0.64) transformed += normal * 0.0035 * smoothstep(-0.004, 0.012, skHairline(position)) * (1.0 - smoothstep(0.26, 0.42, skA.y));')   // the hair's thickness
        .replace('#include <project_vertex>', '#include <project_vertex>\nvNear = shadeOf(transformed, normalize(objectNormal));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FRAG_DECL + '\n#include <common>')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGH)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_NORMAL)
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG_LIGHT)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + FRAG_SHADE)
        .replace('#include <tonemapping_fragment>', FRAG_RIM + '#include <tonemapping_fragment>');
    };
    const light = {};
    return {
      grip(name, idx) {   // the shade between the fingers changes with the grip
        const L = light[name] = light[name] || bytes(S.H[name], Uint8Array); for (let i = 0; i < idx.length; i++) A[idx[i] * 4] = L[i]; aA.needsUpdate = true;
      }
    };
  }
  root.ATLAS_FIGURE = { dress, refine };
})(window);
