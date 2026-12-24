/* Atlas Muscular — movement guide: an overlay in the manner of a printed biomechanics plate. Loaded after app.js.

   What it draws, on the side of the body nearest the camera:
     ink    the bones of the working limb, the angle of the working joint (bold: now; thin: the whole range, a tick at each end),
            the path of the bar, pad, hip or foot (thicker where the lever is longer) with a marker and the way it is going,
            and, dashed, where the limb is heading
     blue   the line of resistance with its arrow, and the lever: the shortest distance from the joint to that line
   How it works
   - GUIDE says what to take from a pose, per exercise. K.pose runs SAMPLES + 1 times, once per exercise and only if the guide is on;
     after that the pose at s is a blend of two rows of a table.
   - All lines are one instanced mesh (one draw call) of straight strokes with a width in pixels at each end: a stroke that ends in a
     point is an arrowhead, one without length is a dot or a ring. Every stroke is there twice, first as a pale edge, then as ink.
   - The figure is symmetric, so everything is written for the left side (x > 0) and mirrored by uSide.
   - Texts are a few HTML labels, touched only when they change. With the guide off nothing here runs. */
(function () {
  'use strict';
  const A = window.ATLAS; if (!A) return;   // no 3D
  const K = A.K, V = K.v, T = A.THREE, el = A.el, $ = A.$, state = A.state, stage = A.stage;
  const { add, sub, mul, dot, norm, len } = V;

  /* ---------- what to look at in each exercise ---------- */
  const flat = (x, p) => [x, p[1], p[2]];                    // the point brought to the vertical plane at x
  const dir = (a, b) => norm(sub(b, a)), dirYZ = (a, b) => norm([0, b[1] - a[1], b[2] - a[2]]);
  /* Where the cable goes from the bar. Same numbers as BUILD.pulldown and BUILD.row in machines.js, and as effort.js. */
  const pullCable = (p, k) => dir([0, p.bar[1] + 0.06, p.bar[2]], [0, 2.12, k.pulleyZ]);
  const rowCable = (p, k) => dir([0, p.bar[1], p.bar[2] + 0.06], [0, k.lowPulley[0] - 0.043, k.lowPulley[1] - 0.025]);
  const arm = (cable) => (p, k) => { const r = p.sides[1]; return { J: r.S, ref: mul(p.fr.U, -1), mov: dir(r.S, r.E), deg: p.angles.shoulder, chain: [r.S, r.E, r.W], P: r.W, Fo: r.W, Fd: cable(p, k) }; };
  /* What loads the knee is the push of the platform on the foot, from the same calculation as the effort. */
  const hack = (p, k) => {
    const L = p.legs[1], x = L.A[0], F = window.EFFORT.platform(p, k);
    return { J: L.K, ref: dir(L.H, L.K), mov: dir(L.K, L.A), deg: p.angles.knee, chain: [L.H, L.K, L.A], P: L.H, Fo: flat(x, F.at), Fd: dirYZ([0, 0, 0], F.force), Jl: flat(x, L.K) };
  };
  /* The roller pushes square to the shin. Same distances as BUILD.knee in machines.js. */
  const knee = (along, out, skin) => (p) => {
    const L = p.legs[1], c = add(L.K, add(mul(p.shinDir, along), mul(p.shinFront, out)));
    return { J: L.K, ref: dirYZ(L.H, L.K), mov: dirYZ(L.K, L.A), deg: p.angles.knee, chain: [L.H, L.K, L.A], P: c, Fo: add(c, mul(p.shinFront, out > 0 ? -skin : skin)), Fd: mul(p.shinFront, out > 0 ? -1 : 1) };
  };
  const hinge = (p) => {
    const L = p.legs[1], x = L.H[0], bar = flat(x, p.bar);
    return { J: L.H, ref: dirYZ(L.K, L.H), mov: p.fr.U, deg: p.angles.hip, chain: [add(L.H, mul(p.fr.U, 0.5)), L.H, L.K, L.A], P: bar, Q: L.H, Fo: bar, Fd: [0, -1, 0] };
  };
  /* Hip thrust: the bar lies on the hip, so what has a lever there is the push of the floor on the feet, from the same calculation as the effort. */
  const thrust = (p) => {
    const L = p.legs[1], x = L.H[0], F = window.EFFORT.thrust(p);
    return { J: L.H, ref: dirYZ(L.K, L.H), mov: p.fr.U, deg: p.angles.hip, chain: [add(L.H, mul(p.fr.U, 0.42)), L.H, L.K, L.A], P: flat(x, p.bar), Fo: flat(x, F.at), Fd: dirYZ([0, 0, 0], F.force) };
  };
  /* Triceps at the cable: the elbow against the line of the cable, both brought to the vertical plane of the forearm. */
  const elbow = (p, k) => {
    const r = p.sides[1];
    return { J: r.E, ref: dirYZ(r.S, r.E), mov: dirYZ(r.E, r.W), deg: p.angles.elbow, chain: [r.S, r.E, r.W], P: r.W, Fo: r.W, Fd: dirYZ(p.bar, [0, k.pulley[0], k.pulley[1]]), Jl: flat(r.W[0], r.E) };
  };
  /* Feet: the angle is measured from a foot square to the shin; positive with the toes down. */
  const foot = (toHeel, toToe, trace, push) => (p) => {
    const L = p.legs[1], x = L.A[0], f = Math.atan2(-L.foot[1], L.foot[2]) - Math.atan2(0.447, 0.894), sole = [0, -Math.sin(f), Math.cos(f)];
    const sh = dirYZ(L.A, L.K), heel = add(L.pivot, mul(sole, toHeel)), toe = add(L.pivot, mul(sole, toToe));
    return { J: L.A, ref: [0, -sh[2], sh[1]], mov: sole, per: [0, -sh[1], -sh[2]], deg: p.angles.ankle, chain: [flat(x, L.K), L.A], tri: [toe, heel], P: trace === 'heel' ? heel : toe, Fo: L.pivot, Fd: push(p, L) };
  };
  /* get: joint, angle, limb, traced point and resistance taken from a pose · joint, load: words on the figure · R: radius of the arc (m)
     push: the resistance pushes on the body (the arrow ends at it) instead of pulling · cm: false where the machine leaves the exact line
     of force open, so the lever is shown but not measured · say: what to notice in each phase, a short form of the exercise's own cues */
  const GUIDE = {
    'jalon-abierto': { get: arm(pullCable), joint: 'hombro', load: 'cable', R: 0.15, cm: true, say: {
      con: 'Primero bajan los hombros; los codos se doblan después.', hold: 'Barra a la parte alta del pecho, con el pecho arriba.',
      ecc: 'Frena la barra hasta estirar los brazos casi por completo.', stretch: 'Brazos arriba, sin soltar la tensión.' } },
    'remo-abierto': { get: arm(rowCable), joint: 'hombro', load: 'cable', R: 0.15, cm: true, say: {
      con: 'Primero los omóplatos; los codos se doblan después.', hold: 'Barra a la parte baja del pecho, torso casi vertical.',
      ecc: 'Vuelve frenando hasta estirar los brazos.', stretch: 'Deja que los omóplatos se separen.' } },
    'sentadilla-hack': { get: hack, joint: 'rodilla', load: 'apoyo', push: true, R: 0.13, cm: false, say: {
      con: 'Rodillas en la misma dirección que las puntas de los pies.', hold: 'Muslos paralelos a la plataforma, cadera pegada al respaldo.',
      ecc: 'Empuja con todo el pie.', stretch: 'Para justo antes de bloquear las rodillas.' } },
    'sentadilla-hack-profunda': { get: hack, joint: 'rodilla', load: 'apoyo', push: true, R: 0.13, cm: false, say: {
      con: 'Baja mientras la pelvis siga pegada al respaldo.', hold: 'Frena abajo, sin rebotar. Talones apoyados.',
      ecc: 'Empuja la plataforma con los talones apoyados.', stretch: 'Para justo antes de bloquear las rodillas.' } },
    'extension-rodilla': { get: knee(0.385, 0.074, 0.043), joint: 'rodilla', load: 'rodillo', push: true, R: 0.15, cm: true, say: {
      con: 'Estira sin despegar la cadera del asiento.', hold: 'Rodillas casi bloqueadas.',
      ecc: 'Baja frenando hasta flexionar bien las rodillas.', stretch: 'Rodillas bien flexionadas.' } },
    'curl-femoral-sentado': { get: knee(0.36, -0.095, 0.043), joint: 'rodilla', load: 'rodillo', push: true, R: 0.15, cm: true, say: {
      con: 'Talones hacia abajo y atrás, sin levantar la cadera.', hold: 'Talones atrás, cadera quieta en el asiento.',
      ecc: 'Vuelve frenando hasta casi estirar.', stretch: 'Piernas casi estiradas: ahí el isquiotibial está más largo.' } },
    'peso-muerto-rumano': { get: hinge, joint: 'cadera', load: 'peso', R: 0.17, cm: true, say: {
      con: 'Cadera atrás; la barra baja pegada a las piernas.', hold: 'Espalda recta, rodillas casi quietas.',
      ecc: 'La cadera vuelve adelante: sube apretando el glúteo.', stretch: 'De pie, con la cadera extendida.' } },
    'elevacion-talones': { get: foot(-0.215, 0.07, 'heel', () => [0, 1, 0]), joint: 'tobillo', load: 'apoyo', R: 0.1, cm: true, say: {
      con: 'Sube todo lo que puedas, con el peso hacia el dedo gordo.', hold: 'Arriba, con las rodillas estiradas.',
      ecc: 'Baja frenando, sin rebotar.', stretch: 'Talón por debajo del escalón: quédate un momento ahí.' } },
    'elevacion-puntas': { get: foot(-0.035, 0.25, 'toe', (p, L) => dirYZ(L.pivot, L.H)), joint: 'tobillo', load: 'apoyo', R: 0.1, cm: false, say: {
      con: 'Sube las puntas, apoyado solo en los talones.', hold: 'Puntas arriba; ni la rodilla ni la cadera se mueven.',
      ecc: 'Baja frenando hasta que la punta casi toque el suelo.', stretch: 'Pies planos, piernas estiradas.' } },
    'hip-thrust': { get: thrust, joint: 'cadera', load: 'suelo', push: true, R: 0.15, cm: false, say: {
      con: 'Empuja el suelo con todo el pie y sube la cadera.', hold: 'Torso horizontal, tibias verticales y glúteo apretado.',
      ecc: 'Baja frenando, con la barbilla recogida.', stretch: 'Cadera abajo, sin apoyarte en el suelo.' } },
    'triceps-polea': { get: elbow, joint: 'codo', load: 'cable', R: 0.12, cm: true, say: {
      con: 'Baja la barra; los codos se quedan pegados al costado.', hold: 'Brazos casi estirados, tríceps apretado.',
      ecc: 'Sube frenando, sin que los codos se adelanten.', stretch: 'Manos a la altura del pecho, codos quietos.' } },
    'triceps-sobre-cabeza': { get: elbow, joint: 'codo', load: 'cable', R: 0.12, cm: true, say: {
      con: 'Estira los codos; los brazos no se mueven.', hold: 'Brazos casi estirados, por encima de la cabeza.',
      ecc: 'Deja que la barra vuelva detrás de la cabeza, frenando.', stretch: 'Codos bien doblados: ahí la cabeza larga está más estirada.' } }
  };

  /* ---------- table of poses ---------- */
  const SAMPLES = 96, ROW = 44;   // offsets in a row: joint, reference, square to it, degrees, load point, load direction, foot of the lever, lever, traced points, limb, foot
  const oJ = 0, oR = 3, oN = 6, oD = 9, oF = 10, oFd = 13, oL = 16, oCm = 19, oP = 20, oQ = 23, oC = 26, oT = 38, tables = {};
  function tableOf(key) {
    if (tables[key]) return tables[key];
    const g = GUIDE[key], kin = A.D.exercises[key].kin, prep = K.prepare(kin), M = new Float32Array((SAMPLES + 1) * ROW), t = { g, M, name: g.joint + ' ', n: 0, tri: false, two: false, max: 0, from: 0, to: 0, lo: 1e9, hi: -1e9 };
    for (let i = 0; i <= SAMPLES; i++) {
      const q = g.get(K.pose(i / SAMPLES, prep), kin), o = i * ROW, put = (at, v) => { M[o + at] = v[0]; M[o + at + 1] = v[1]; M[o + at + 2] = v[2]; };
      const Jl = q.Jl || q.J, per = q.per || norm(sub(q.mov, mul(q.ref, dot(q.mov, q.ref)))), foot = add(q.Fo, mul(q.Fd, dot(sub(Jl, q.Fo), q.Fd)));
      put(oJ, q.J); put(oR, q.ref); put(oN, per); M[o + oD] = q.deg; put(oF, q.Fo); put(oFd, q.Fd); put(oL, foot); M[o + oCm] = len(sub(Jl, foot)); put(oP, q.P); put(oQ, q.Q || q.P);
      q.chain.forEach((c, j) => put(oC + j * 3, c)); if (q.tri) { put(oT, q.tri[0]); put(oT + 3, q.tri[1]); }
      t.n = q.chain.length; t.tri = !!q.tri; t.two = !!q.Q; t.max = Math.max(t.max, M[o + oCm]); t.lo = Math.min(t.lo, q.deg); t.hi = Math.max(t.hi, q.deg);
    }
    t.from = M[oD]; t.to = M[SAMPLES * ROW + oD];
    return (tables[key] = t);
  }

  /* ---------- strokes ---------- */
  const MAX = 220, STRIDE = 10, INK = MAX * STRIDE, buf = new Float32Array(MAX * 2 * STRIDE);
  const PATH = 0, GHOST = 1, THIN = 2, LIMB = 3, ARC = 4, LOAD = 5, LEVER = 6, MARK = 7;   // kinds of line, each with its colour and opacity
  const JOIN = 0, ROUND = 1, CUT = 2;                                                       // how a stroke ends
  let mesh = null, ib = null, U = null, at = 0;
  /* Adds a stroke between two points; wa, wb: half width in pixels at each end (wb < 0: a ring of radius wa). */
  function seg(ax, ay, az, bx, by, bz, wa, wb, kind, ea, eb) {
    if (at >= MAX) return;
    for (let h = 0; h < 2; h++) {
      const o = at * STRIDE + h * INK;
      buf[o] = ax; buf[o + 1] = ay; buf[o + 2] = az; buf[o + 3] = bx; buf[o + 4] = by; buf[o + 5] = bz; buf[o + 6] = wa; buf[o + 7] = wb; buf[o + 8] = kind + h * 8; buf[o + 9] = ea + eb * 3;
    }
    at++;
  }
  const dotAt = (m, o, r, kind) => seg(m[o], m[o + 1], m[o + 2], m[o], m[o + 1], m[o + 2], r, r, kind, ROUND, ROUND);
  const ringAt = (m, o, r, w, kind) => seg(m[o], m[o + 1], m[o + 2], m[o], m[o + 1], m[o + 2], r, -w, kind, ROUND, ROUND);
  const line = (m, a, n, b, w, kind) => seg(m[a], m[a + 1], m[a + 2], n[b], n[b + 1], n[b + 2], w, w, kind, ROUND, ROUND);
  function dashes(ax, ay, az, bx, by, bz, w, kind, step) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.sqrt(dx * dx + dy * dy + dz * dz), n = Math.min(24, Math.round(L / step - 0.5));
    if (L < step * 0.6) { if (L > 0.004) seg(ax, ay, az, bx, by, bz, w, w, kind, CUT, CUT); return; }
    for (let i = 0; i <= n; i++) { const p = i / (n + 0.55), q = Math.min(1, (i + 0.55) / (n + 0.55)); seg(ax + dx * p, ay + dy * p, az + dz * p, ax + dx * q, ay + dy * q, az + dz * q, w, w, kind, CUT, CUT); }
  }
  /* Arc around the joint from a to b degrees, in the plane of the reference line and the limb. */
  function arc(c, R, a, b, w, kind) {
    const n = Math.max(1, Math.min(48, Math.ceil(Math.abs(b - a) / 4)));
    let u = Math.cos(a * Math.PI / 180) * R, v = Math.sin(a * Math.PI / 180) * R, x = c[oJ] + c[oR] * u + c[oN] * v, y = c[oJ + 1] + c[oR + 1] * u + c[oN + 1] * v, z = c[oJ + 2] + c[oR + 2] * u + c[oN + 2] * v;
    for (let i = 1; i <= n; i++) {
      const t = (a + (b - a) * i / n) * Math.PI / 180; u = Math.cos(t) * R; v = Math.sin(t) * R;
      const X = c[oJ] + c[oR] * u + c[oN] * v, Y = c[oJ + 1] + c[oR + 1] * u + c[oN + 1] * v, Z = c[oJ + 2] + c[oR + 2] * u + c[oN + 2] * v;
      seg(x, y, z, X, Y, Z, w, w, kind, i === 1 ? CUT : JOIN, i === n ? CUT : JOIN); x = X; y = Y; z = Z;
    }
  }
  function spoke(c, a, r0, r1, w, kind) {
    const u = Math.cos(a * Math.PI / 180), v = Math.sin(a * Math.PI / 180), x = c[oR] * u + c[oN] * v, y = c[oR + 1] * u + c[oN + 1] * v, z = c[oR + 2] * u + c[oN + 2] * v;
    seg(c[oJ] + x * r0, c[oJ + 1] + y * r0, c[oJ + 2] + z * r0, c[oJ] + x * r1, c[oJ + 1] + y * r1, c[oJ + 2] + z * r1, w, w, kind, CUT, CUT);
  }

  function makeMesh() {
    const quad = new T.InstancedBufferGeometry();
    quad.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
    ib = new T.InstancedInterleavedBuffer(buf, STRIDE, 1); ib.setUsage(T.DynamicDrawUsage);
    [['pa', 3, 0], ['pb', 3, 3], ['wd', 2, 6], ['kd', 2, 8]].forEach(([n, size, off]) => quad.setAttribute(n, new T.InterleavedBufferAttribute(ib, size, off)));
    quad.instanceCount = MAX * 2;
    U = { uRes: { value: new T.Vector2(1, 1) }, uDpr: { value: 1 }, uSide: { value: 1 }, uEdge: { value: new T.Vector4() }, uInk: { value: Array.from({ length: 8 }, () => new T.Vector4()) } };
    const mat = new T.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
      vertexShader: [
        'attribute vec3 pa, pb; attribute vec2 wd, kd; uniform vec2 uRes; uniform float uSide; uniform vec4 uEdge; uniform vec4 uInk[8];',
        'varying vec2 vP; varying vec4 vS; varying vec2 vE; varying vec4 vC;',
        'void main() {',
        '  bool ink = kd.x > 7.5; float kind = ink ? kd.x - 8.0 : kd.x; vec4 c = uInk[int(kind + 0.5)];',
        '  mat4 M = projectionMatrix * viewMatrix; vec4 A = M * vec4(pa.x * uSide, pa.yz, 1.0), B = M * vec4(pb.x * uSide, pb.yz, 1.0);',
        '  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vec2(0.0); vS = vec4(0.0); vE = vec2(0.0); vC = vec4(0.0);',
        '  if (kd.x < -0.5 || c.a < 0.01 || A.w < 0.05 || B.w < 0.05) return;',
        '  vec2 a = A.xy / A.w * 0.5 * uRes, b = B.xy / B.w * 0.5 * uRes, d = b - a; float L = length(d); vec2 u = L > 0.001 ? d / L : vec2(1.0, 0.0), n = vec2(-u.y, u.x);',
        '  float g = ink ? 0.0 : 0.6 + 0.6 * min(wd.x, 1.5), ring = wd.y < 0.0 ? -wd.y : 0.0; float ra = wd.x + g, rb = ring > 0.0 ? ra : wd.y + g;',
        '  float eb = floor(kd.y / 3.0 + 0.01), ea = kd.y - 3.0 * eb, r = max(ra, rb) + ring + 1.0, x = position.x < 0.5 ? (ea < 0.5 ? 0.0 : -r) : (eb < 0.5 ? L : L + r);',
        '  vP = vec2(x, position.y * r); vS = vec4(ra, rb, L, ink ? ring : 0.0); vE = vec2(ea, eb); vC = ink ? c : vec4(uEdge.rgb, uEdge.a * c.a * (kind > 0.5 && kind < 2.5 ? 0.45 : 1.0));   // dashes: a fainter edge',
        '  gl_Position = vec4((a + u * vP.x + n * vP.y) / (0.5 * uRes), 0.0, 1.0);',
        '}'].join('\n'),
      fragmentShader: [
        'uniform float uDpr; varying vec2 vP; varying vec4 vS; varying vec2 vE; varying vec4 vC;',
        'void main() {',
        '  float L = vS.z, d = abs(vP.y) - mix(vS.x, vS.y, L > 0.001 ? clamp(vP.x / L, 0.0, 1.0) : 0.0);',
        '  if (vE.x > 1.5) d = max(d, -vP.x); else if (vE.x > 0.5 && vP.x < 0.0) d = length(vP) - vS.x;',
        '  if (vE.y > 1.5) d = max(d, vP.x - L); else if (vE.y > 0.5 && vP.x > L) d = length(vP - vec2(L, 0.0)) - vS.y;',
        '  if (vS.w > 0.0) d = abs(d) - vS.w * 0.5;',
        '  float k = clamp(0.5 - d * uDpr, 0.0, 1.0); if (k <= 0.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * k);',
        '}'].join('\n') });
    mesh = new T.Mesh(quad, mat); mesh.frustumCulled = false; mesh.renderOrder = 60; mesh.visible = false; mesh.userData.guide = true;
    mesh.onBeforeRender = look; A.scene.add(mesh);
  }

  /* ---------- colours: the page's ink and paper, and one blue for the resistance ---------- */
  const OPACITY = [0.95, 0.8, 0.8, 0.9, 1, 1, 1, 1], RGB = OPACITY.map(() => new T.Color()), show = new Float32Array(8).fill(1);
  function colours() {
    const css = getComputedStyle(document.documentElement), ink = new T.Color(css.getPropertyValue('--ink').trim() || '#15202B'), paper = new T.Color(css.getPropertyValue('--card').trim() || '#FFFFFF');
    const dark = paper.r + paper.g + paper.b < 1.5, blue = dark ? '#86BFEA' : '#17598F'; stage.style.setProperty('--guide', blue);
    for (let i = 0; i < 8; i++) RGB[i].set(i === LOAD || i === LEVER ? blue : '#000'), (i === LOAD || i === LEVER) || RGB[i].copy(ink);
    U.uEdge.value.set(paper.r, paper.g, paper.b, 0.8);
  }

  /* ---------- the picture at s ---------- */
  let on = false, tab = null, fixed = 0, target = -1, side = 1, tl = null, builtS = -1, builtPhase = '', shownPhase = '', arcShows = 1, leverShows = 1;
  const cur = new Float32Array(ROW);
  /* What does not change along the rep: the path. Its width follows the lever, in proportion to the longest one of the exercise. */
  const pathA = [0, 0, 0], pathB = [0, 0, 0];
  function pathAt(i, out) {   // averaged over a few samples: where a solved pose jumps a few millimetres, the printed line should not show a step
    const r = Math.min(5, i, SAMPLES - i), M = tab.M; out[0] = out[1] = out[2] = 0;
    for (let j = i - r; j <= i + r; j++) for (let k = 0; k < 3; k++) out[k] += M[j * ROW + oP + k] / (2 * r + 1);
  }
  function drawFixed() {
    const M = tab.M, n = 48, q = SAMPLES / n; at = 0;
    if (tab.two) for (let i = 0; i < 12; i++) { const a = i * 8 * ROW + oQ, b = (i * 8 + 5) * ROW + oQ; seg(M[a], M[a + 1], M[a + 2], M[b], M[b + 1], M[b + 2], 0.7, 0.7, PATH, CUT, CUT); }
    for (let i = 0; i < n; i++) {
      const a = i * q * ROW, b = (i + 1) * q * ROW, w = (x) => 0.5 + 1.7 * M[x + oCm] / tab.max;
      pathAt(i * q, pathA); pathAt((i + 1) * q, pathB); seg(pathA[0], pathA[1], pathA[2], pathB[0], pathB[1], pathB[2], w(a), w(b), PATH, i ? JOIN : ROUND, i < n - 1 ? JOIN : ROUND);
    }
    fixed = at;
  }
  function limb(m, w, kind, dashed) {
    for (let i = 0; i + 1 < tab.n; i++) { const a = oC + i * 3, b = a + 3; if (dashed) dashes(m[a], m[a + 1], m[a + 2], m[b], m[b + 1], m[b + 2], w, kind, 0.035); else line(m, a, m, b, w, kind); }
    if (tab.tri) { if (dashed) dashes(m[oT], m[oT + 1], m[oT + 2], m[oT + 3], m[oT + 4], m[oT + 5], w, kind, 0.03); else line(m, oT, m, oT + 3, w, kind); }   // the sole
  }
  const ends = [new Float32Array(ROW), new Float32Array(ROW)];
  function drawPose(s, phase) {
    const M = tab.M, g = tab.g, x = Math.max(0, Math.min(1, s)) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(x)), f = x - i, a = i * ROW, b = a + ROW, c = cur, R = g.R;
    for (let j = 0; j < ROW; j++) c[j] = M[a + j] + (M[b + j] - M[a + j]) * f;
    at = fixed;
    const going = phase === 'con' ? 1 : phase === 'ecc' ? -1 : 0;
    if (going) target = going > 0 ? 1 : 0;
    show[GHOST] = going ? V.smooth(Math.abs(s - target) / 0.3) : 0;
    if (show[GHOST] > 0) limb(ends[target], 0.7, GHOST, true);
    limb(c, 0.9, LIMB, false);
    /* angle: reference line, range, now */
    const d = c[oD]; dashes(c[oJ], c[oJ + 1], c[oJ + 2], c[oJ] + c[oR] * R * 1.35, c[oJ + 1] + c[oR + 1] * R * 1.35, c[oJ + 2] + c[oR + 2] * R * 1.35, 0.6, THIN, 0.022);
    arc(c, R, tab.lo, tab.hi, 0.6, THIN); spoke(c, tab.from, R * 0.88, R * 1.12, 0.7, THIN); spoke(c, tab.to, R * 0.88, R * 1.12, 0.7, THIN);
    arc(c, R, 0, d, 1.5, ARC); if (tab.tri) spoke(c, d, 0, R * 1.15, 0.8, ARC);
    /* resistance: dashed from the lever to the body, then the arrow */
    const F = oF, D = oFd, L = oL, far = 0.17, head = 0.036, t0 = g.push ? -far : 0, t1 = g.push ? -0.004 : far;
    dashes(c[L], c[L + 1], c[L + 2], c[F], c[F + 1], c[F + 2], 0.7, LOAD, 0.03);
    seg(c[F] + c[D] * t0, c[F + 1] + c[D + 1] * t0, c[F + 2] + c[D + 2] * t0, c[F] + c[D] * (t1 - head), c[F + 1] + c[D + 1] * (t1 - head), c[F + 2] + c[D + 2] * (t1 - head), 1.1, 1.1, LOAD, CUT, CUT);
    seg(c[F] + c[D] * (t1 - head), c[F + 1] + c[D + 1] * (t1 - head), c[F + 2] + c[D + 2] * (t1 - head), c[F] + c[D] * t1, c[F + 1] + c[D + 1] * t1, c[F + 2] + c[D + 2] * t1, 5, 0.2, LOAD, CUT, ROUND);
    line(c, oJ, c, L, 1.6, LEVER); dotAt(c, L, 2.6, LEVER);
    ringAt(c, oJ, 4, 1.6, MARK);
    /* where the traced point is and the way it goes */
    if (going) {
      const u = going * ROW, k = Math.max(0, Math.min(SAMPLES, Math.round(x))), p = Math.max(0, k - 3) * ROW + oP, q = Math.min(SAMPLES, k + 3) * ROW + oP;
      let dx = (M[q] - M[p]) * going, dy = (M[q + 1] - M[p + 1]) * going, dz = (M[q + 2] - M[p + 2]) * going; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
      seg(c[oP] + dx * 0.022, c[oP + 1] + dy * 0.022, c[oP + 2] + dz * 0.022, c[oP] + dx * 0.062, c[oP + 1] + dy * 0.062, c[oP + 2] + dz * 0.062, 5.2, 0.2, MARK, CUT, ROUND);
    }
    dotAt(c, oP, 4.4, MARK);
    for (let j = at; j < MAX; j++) buf[j * STRIDE + 8] = buf[j * STRIDE + INK + 8] = -1;
    ib.needsUpdate = true;
  }

  /* Just before the mesh is drawn, with the camera in place: size, side and what is seen edge-on: from there the angle and the limb would only be a tangle of lines. */
  function look() {
    const cam = A.camera.position, c = cur, R = A.renderer; R.getSize(U.uRes.value); U.uDpr.value = R.getPixelRatio();
    const jx = c[oJ] * side, vx = cam.x - jx, vy = cam.y - c[oJ + 1], vz = cam.z - c[oJ + 2], l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    const rx = c[oR] * side, ry = c[oR + 1], rz = c[oR + 2], nx = c[oN] * side, ny = c[oN + 1], nz = c[oN + 2];
    arcShows = V.smooth((Math.abs((ry * nz - rz * ny) * vx + (rz * nx - rx * nz) * vy + (rx * ny - ry * nx) * vz) / l - 0.16) / 0.16);
    const lx = c[oL] * side - jx, ly = c[oL + 1] - c[oJ + 1], lz = c[oL + 2] - c[oJ + 2], m = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1, k = (lx * vx + ly * vy + lz * vz) / (m * l);
    leverShows = V.smooth((Math.sqrt(Math.max(0, 1 - k * k)) - 0.2) / 0.2);
    show[THIN] = show[ARC] = show[LIMB] = arcShows; show[LEVER] = leverShows;
    U.uSide.value = side; for (let i = 0; i < 8; i++) { const q = RGB[i]; U.uInk.value[i].set(q.r, q.g, q.b, OPACITY[i] * show[i] * (i === GHOST ? arcShows : 1)); }
    mesh.material.uniformsNeedUpdate = true;
  }

  /* ---------- words ---------- */
  const layer = el('div', 'guide-words'), note = el('p', 'guide-note'), say = el('span'); note.appendChild(say); let key = null;
  layer.setAttribute('aria-hidden', 'true');
  const words = ['now', 'lever', 'load', 'end', 'end'].map((c) => { const b = el('span', 'gw ' + c), t = document.createTextNode(''); b.appendChild(t); layer.appendChild(b); return { b, t, n: 0, x: 0, y: 0, w: 0, shown: true, px: NaN, py: NaN, val: NaN }; });
  const [wNow, wLever, wLoad, wFrom, wTo] = words;
  /* The text is put together only when its number changes. */
  function write(w, val, before, after) { if (w.val === val) return; w.val = val; const text = before + (after == null ? '' : val + after); w.t.nodeValue = text; w.w = text.length * 6.65 + 8; }
  const pv = new T.Vector3(); let W = 1, H = 1;
  function project(x, y, z) { pv.set(x * side, y, z).project(A.camera); pv.x = (pv.x * 0.5 + 0.5) * W; pv.y = (0.5 - pv.y * 0.5) * H; return pv; }
  const hit = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2 && Math.abs(a.y - b.y) < 17;
  /* Moves a up (way < 0) or down until it clears b; no more than they overlap sideways, so that it glides instead of jumping;
     coming from the other side it passes over b in the same smooth way. */
  function part(a, b, way) { const y = way < 0 ? a.y - b.y + 18 : b.y - a.y + 18, x = (a.w + b.w) / 2 + 2 - Math.abs(a.x - b.x); if (x > 0 && y > 0 && y < 36) a.y += (way < 0 ? -1 : 1) * Math.min(x, y, 36 - y); }
  function settle(w, vis) {
    if (vis !== w.shown) { w.shown = vis; w.b.style.visibility = vis ? '' : 'hidden'; }
    if (!vis) return;
    const px = Math.round(w.x - w.w / 2), py = Math.round(w.y - 8);
    if (px !== w.px || py !== w.py) { w.px = px; w.py = py; w.b.style.transform = 'translate(' + px + 'px,' + py + 'px)'; }
  }
  /* The room left by the heading, the legend and, on a wide stage, the columns of muscle labels; and the joint on the screen. */
  let m = 6, top = 66, low = 0, jx = 0, jy = 0;
  function keep(w) { w.x = Math.max(m + w.w / 2, Math.min(W - m - w.w / 2, w.x)); w.y = Math.max(top, Math.min(low, w.y)); }
  function polar(w, a, r) {
    const c = cur, u = Math.cos(a * Math.PI / 180) * r, v = Math.sin(a * Math.PI / 180) * r;
    project(c[oJ] + c[oR] * u + c[oN] * v, c[oJ + 1] + c[oR + 1] * u + c[oN + 1] * v, c[oJ + 2] + c[oR + 2] * u + c[oN + 2] * v); w.x = pv.x; w.y = pv.y;
  }
  /* beside the arc: pushed out by half its own size, so that the text never sits on the line */
  function out(w, gap) { const x = w.x - jx, y = w.y - jy, l = Math.sqrt(x * x + y * y) || 1; w.x += x / l * (w.w / 2 + gap); w.y += y / l * (8 + gap); }
  const free = (w) => !hit(w, wNow) && !hit(w, wLever) && !hit(w, wLoad) && w.x > m && w.x < W - m && w.y > top && w.y < low;
  function placeWords() {
    const c = cur, g = tab.g, R = g.R; W = U.uRes.value.x; H = U.uRes.value.y;
    const narrow = W < 560; m = state.labels && !narrow ? 160 : 6; top = narrow ? 96 : 66; low = H - 52;
    const h = A.rig.track.hud(0), d = Math.round(Math.abs(h - c[oD]) < 3 ? h : c[oD]); write(wNow, d, tab.name, '°');
    project(c[oJ], c[oJ + 1], c[oJ + 2]); jx = pv.x; jy = pv.y;
    polar(wNow, c[oD] / 2, R); const ax = wNow.x, ay = wNow.y; out(wNow, 6); keep(wNow);
    project(c[oL], c[oL + 1], c[oL + 2]); const lx = pv.x, ly = pv.y, mx = (jx + lx) / 2, my = (jy + ly) / 2, ll = Math.hypot(lx - jx, ly - jy) || 1;
    /* the lever's name goes on the side away from the angle; at the foot, always above */
    let nx = -(ly - jy) / ll, ny = (lx - jx) / ll; if (tab.tri ? ny > 0 : nx * (ax - mx) + ny * (ay - my) > 0) { nx = -nx; ny = -ny; }
    const cm = g.cm ? Math.round(c[oCm] * 100 + 0.01) : -1; if (g.cm) write(wLever, cm, 'palanca ', ' cm'); else write(wLever, cm, 'palanca');
    wLever.x = mx + nx * (wLever.w / 2 + 7); wLever.y = my + ny * 15; keep(wLever);
    part(wLever, wNow, wLever.y - wNow.y);
    const t = g.push ? -0.17 : 0.17; project(c[oF], c[oF + 1], c[oF + 2]); const fx = pv.x, fy = pv.y;
    project(c[oF] + c[oFd] * t, c[oF + 1] + c[oFd + 1] * t, c[oF + 2] + c[oFd + 2] * t);
    const al = Math.hypot(pv.x - fx, pv.y - fy) || 1; wLoad.x = pv.x + (pv.x - fx) / al * (wLoad.w / 2 + 5); wLoad.y = pv.y + (pv.y - fy) / al * 14; keep(wLoad);
    const way = pv.y - fy; part(wLoad, wNow, way); part(wLoad, wLever, way); part(wLoad, wNow, way);
    polar(wFrom, tab.from, R * 1.12); out(wFrom, 1); polar(wTo, tab.to, R * 1.12); out(wTo, 1);
    settle(wNow, arcShows > 0.5); settle(wLever, leverShows > 0.5 && ll > 14); settle(wLoad, al > 20);
    settle(wFrom, !narrow && arcShows > 0.5 && free(wFrom)); settle(wTo, !narrow && arcShows > 0.5 && free(wTo) && !hit(wTo, wFrom));
  }

  /* ---------- switching ---------- */
  function setStage() {
    tab = GUIDE[A.key] ? tableOf(A.key) : null; builtS = -1; shownPhase = ''; say.textContent = '';
    if (!tab) { mesh.visible = false; layer.hidden = true; return; }
    ends[0].set(tab.M.subarray(0, ROW)); ends[1].set(tab.M.subarray(SAMPLES * ROW)); target = 1;
    write(wLoad, A.key, tab.g.load); write(wFrom, Math.round(tab.from), '', '°'); write(wTo, Math.round(tab.to), '', '°'); wNow.val = wLever.val = NaN;
    layer.hidden = false; drawFixed();
  }
  let started = false, hidLabels = false;
  function start() {
    started = true; makeMesh(); colours(); $('#labels').before(layer); $('.hud').appendChild(note);
    key = el('span', 'guide-key'); key.innerHTML = '<i></i>Recorrido: más grueso, más palanca <i class="r"></i>Resistencia'; $('.legend').insertBefore(key, $('.legend .hint'));
    A.on('stage', () => { if (on) setStage(); });
    A.on('frame', (dt, now) => { tl = now; if (on && tab && now.phase !== shownPhase) { shownPhase = now.phase; say.textContent = tab.g.say[now.phase]; } });
    A.on('paint', () => {
      if (!on || !tab) return;
      mesh.visible = !state.contact && !!tl; if (layer.hidden === mesh.visible) layer.hidden = !mesh.visible; if (!mesh.visible) return;
      const x = Math.sin(state.yaw); if (Math.abs(x) > 0.12) side = x > 0 ? 1 : -1;   // the near side; it holds while the view is almost square on
      if (tl.s !== builtS || tl.phase !== builtPhase) { builtS = tl.s; builtPhase = tl.phase; drawPose(tl.s, tl.phase); }   // turning the camera or a change of colour rebuilds nothing
    });
    A.on('draw', () => { if (on && tab) placeWords(); });
    const looks = () => { colours(); if (on) A.redraw(); };
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', looks);
    new MutationObserver(looks).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  }
  const btn = $('#btn-guide'), btnLabels = $('#btn-labels');
  function setGuide(v) {
    if (v === on) return; on = v; if (on && !started) start();
    if (btn) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    stage.classList.toggle('guiding', on); layer.hidden = note.hidden = key.hidden = !on;
    /* On a phone there is no room for both: the muscle labels step aside while the guide is on. */
    if (on && stage.clientWidth < 560 && state.labels) { hidLabels = true; btnLabels.click(); } else if (!on && hidLabels) { hidLabels = false; if (!state.labels) btnLabels.click(); }
    if (on) setStage(); else mesh.visible = false;
    A.redraw();
  }
  if (btn) btn.addEventListener('click', () => setGuide(!on));
  A.guide = { set: setGuide, get on() { return on; }, GUIDE, tableOf };
})();
