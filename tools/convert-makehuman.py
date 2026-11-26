"""MakeHuman (CC0) -> compact body data for the Atlas Muscular.
Usage: python3 -I convert-makehuman.py <folder with the MakeHuman files> <output body.js>"""
import sys, json, math, struct, base64, collections
src, out = sys.argv[1], sys.argv[2]
SCALE = 0.1                      # MakeHuman works in decimetres; rescaled below
TARGETS = [('caucasian-male-young.target', 1.0), ('universal-male-young-maxmuscle-averageweight.target', 0.6)]

# ---------- mesh ----------
V = []; faces = collections.defaultdict(list); cur = None
with open(src + '/base.obj') as f:
    for line in f:
        if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '): cur = line.split()[1]
        elif line.startswith('f '): faces[cur].append([int(q.split('/')[0]) - 1 for q in line.split()[1:]])
for name, w in TARGETS:
    for line in open(src + '/' + name):
        if not line.strip() or line.startswith('#'): continue
        p = line.split(); i = int(p[0])
        for k in range(3): V[i][k] += w * float(p[1 + k])

# ---------- skeleton ----------
sk = json.load(open(src + '/default.mhskel')); bones = sk['bones']
def jpos(name):
    ids = sk['joints'][name]; return [sum(V[i][k] for i in ids) / len(ids) for k in range(3)]
def head(b): return jpos(bones[b]['head'])
def tail(b): return jpos(bones[b]['tail'])
hipL, hipR = head('upperleg01.L'), head('upperleg01.R')
O = [(hipL[k] + hipR[k]) / 2 for k in range(3)]
# The atlas measures the trunk as 0.49 m from hip to shoulder: the model is scaled to that reference.
SCALE = 0.49 / (head('upperarm01.L')[1] - O[1])
def loc(p): return [(p[k] - O[k]) * SCALE for k in range(3)]
P = [loc(p) for p in V]

SEGS = ['torso', 'clavL', 'clavR', 'armAL', 'armAR', 'armBL', 'armBR', 'foreAL', 'foreAR', 'foreBL', 'foreBR',
        'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']
def seg_of(b):
    s = 'L' if b.endswith('.L') else 'R' if b.endswith('.R') else ''
    n = b.split('.')[0]
    if n.startswith(('finger', 'metacarpal', 'wrist')): return 'hand' + s
    if n == 'lowerarm02': return 'foreB' + s
    if n == 'lowerarm01': return 'foreA' + s
    if n == 'upperarm02': return 'armB' + s
    if n == 'upperarm01': return 'armA' + s
    if n in ('shoulder01', 'clavicle'): return 'clav' + s
    if n.startswith('upperleg'): return 'thigh' + s
    if n.startswith('lowerleg'): return 'shin' + s
    if n == 'foot' or n.startswith('toe'): return 'foot' + s
    return 'torso'
W = json.load(open(src + '/default_weights.mhw'))['weights']
vw = collections.defaultdict(lambda: collections.defaultdict(float))
for b, lst in W.items():
    si = SEGS.index(seg_of(b))
    for i, w in lst: vw[i][si] += w

# ---------- face selection ----------
body = faces['body']; eyes = faces['helper-l-eye'] + faces['helper-r-eye']
used = sorted(set(i for q in body + eyes for i in q)); remap = {v: k for k, v in enumerate(used)}
nbody = len(set(i for q in body for i in q))
HAND = (SEGS.index('handL'), SEGS.index('handR'))
def handw(i): return vw[i][HAND[0]] + vw[i][HAND[1]]
def tris(quads):
    t = []
    for q in quads:
        r = [remap[i] for i in q]
        t += [r[0], r[1], r[2]]
        if len(r) == 4: t += [r[0], r[2], r[3]]
    return t
idx_body = tris([q for q in body if sum(1 for i in q if handw(i) > 0.5) < 3])
idx_hand = tris([q for q in body if sum(1 for i in q if handw(i) > 0.5) >= 3])
idx_eyes = tris(eyes)

pos = []; sidx = []; swgt = []
for i in used:
    pos += P[i]
    ws = sorted(vw[i].items(), key=lambda kv: -kv[1])[:4]
    if not ws: ws = [(0, 1.0)]
    tot = sum(w for _, w in ws)
    ws = [(s, w / tot) for s, w in ws] + [(0, 0.0)] * (4 - len(ws))
    q = [int(round(w * 255)) for _, w in ws]; q[0] += 255 - sum(q)
    sidx += [s for s, _ in ws]; swgt += q

# ---------- joints and measurements ----------
J = {}
for side in 'LR':
    J['hip' + side] = loc(head('upperleg01.' + side)); J['knee' + side] = loc(head('lowerleg01.' + side))
    J['ankle' + side] = loc(head('foot.' + side)); J['toe' + side] = loc(tail('foot.' + side))
    J['sc' + side] = loc(head('clavicle.' + side)); J['gh' + side] = loc(head('upperarm01.' + side))
    J['elbow' + side] = loc(head('lowerarm01.' + side)); J['wrist' + side] = loc(head('wrist.' + side))
    J['eye' + side] = loc(head('eye.' + side))
    for n in range(1, 6):
        for m in range(1, 4):
            J['f%d%d%s' % (n, m, side)] = loc(head('finger%d-%d.%s' % (n, m, side)))
        J['f%dt%s' % (n, side)] = loc(tail('finger%d-3.%s' % (n, side)))
J['neck'] = loc(head('neck01')); J['head'] = loc(head('head')); J['headTop'] = loc(tail('head'))
sub = lambda a, b: [a[k] - b[k] for k in range(3)]
ln = lambda a: math.sqrt(sum(x * x for x in a))
dist = lambda a, b: ln(sub(a, b))

# torso profile: 1 cm slices, using the vertices that mostly follow the torso
T = SEGS.index('torso'); prof = []
ys = [P[i][1] for i in used[:nbody]]
y = -0.14
while y < J['head'][1] + 0.02:
    sl = [P[i] for i in used[:nbody] if abs(P[i][1] - y) < 0.008 and vw[i][T] >= 0.6]
    if len(sl) > 8:
        a = max(abs(p[0]) for p in sl); zf = max(p[2] for p in sl); zb = min(p[2] for p in sl)
        prof.append([round(y, 3), round(a, 4), round((zf - zb) / 2, 4), round((zf + zb) / 2, 4)])
    y += 0.01
# below the iliac crest the vertices follow the thighs: the first reliable slice is extended down
prof = [r for r in prof if r[0] >= 0.05]
prof = [[-0.14] + prof[0][1:]] + prof
sm = []
for i, r in enumerate(prof):
    lo, hi = max(0, i - 1), min(len(prof) - 1, i + 1)
    sm.append([r[0]] + [round(sum(prof[j][k] for j in range(lo, hi + 1)) / (hi - lo + 1), 4) for k in (1, 2, 3)])
prof = sm
# arm and forearm radii (mean distance to the axis, middle section)
def radius(segs, a, b):
    ax = sub(b, a); L = ln(ax); ax = [x / L for x in ax]; rs = []
    ids = [SEGS.index(s) for s in segs]
    for i in used[:nbody]:
        if sum(vw[i][s] for s in ids) < 0.8: continue
        d = sub(P[i], a); t = sum(d[k] * ax[k] for k in range(3)) / L
        if 0.3 < t < 0.7: rs.append(ln([d[k] - ax[k] * t * L for k in range(3)]))
    return sum(rs) / len(rs), max(rs), min(rs)
head_v = [P[i] for i in used[:nbody] if P[i][1] > J['head'][1] and vw[i][T] > 0.9]
def row_at(y): return min(prof, key=lambda r: abs(r[0] - y))
rc = row_at(0.44)
kin = {
    'hipY': 0.545, 'hipHalf': round(J['hipL'][0], 4),
    'upperArm': round(dist(J['ghL'], J['elbowL']), 4), 'forearm': round(dist(J['elbowL'], J['wristL']) + 0.068, 4),
    'shoulderHalf': round(J['ghL'][0], 4), 'shoulderY': round(J['ghL'][1], 4), 'shoulderZ': round(J['ghL'][2], 4),
    'chestZ': round(rc[3] + rc[2], 4), 'profile': prof, 'n': 4,
    'headC': [0, round((min(p[1] for p in head_v) + max(p[1] for p in head_v)) / 2, 4), round((min(p[2] for p in head_v) + max(p[2] for p in head_v)) / 2, 4)],
    'headR': [round(max(p[0] for p in head_v), 4), round((max(p[1] for p in head_v) - min(p[1] for p in head_v)) / 2, 4), round((max(p[2] for p in head_v) - min(p[2] for p in head_v)) / 2, 4)]
}
# how far the real skin sticks out of the superellipse the muscles use
N = 2.6; worst = []
for i in used[:nbody]:
    if vw[i][T] < 0.6 or P[i][1] < 0.06 or P[i][1] > 0.5: continue
    r = row_at(P[i][1]); q = (abs(P[i][0]) / r[1]) ** N + (abs(P[i][2] - r[3]) / r[2]) ** N
    worst.append((q ** (1 / N), P[i]))
worst.sort(key=lambda t: -t[0])
print('envelope: max r %.3f, share above 1.03: %.3f' % (worst[0][0], sum(1 for w in worst if w[0] > 1.03) / len(worst)), [round(x, 3) for x in worst[0][1]])
meta = {
    'segs': SEGS, 'kin': kin, 'joints': {k: [round(x, 4) for x in v] for k, v in J.items()}, 'profile': prof,
    'armR': [round(x, 4) for x in radius(['armAL', 'armBL'], J['ghL'], J['elbowL'])],
    'foreR': [round(x, 4) for x in radius(['foreAL', 'foreBL'], J['elbowL'], J['wristL'])],
    'thighR': [round(x, 4) for x in radius(['thighL'], J['hipL'], J['kneeL'])],
    'headBox': [[round(min(p[k] for p in head_v), 4) for k in range(3)], [round(max(p[k] for p in head_v), 4) for k in range(3)]],
    'height': round((max(ys) - min(ys)), 4), 'floor': round(min(ys), 4),
    'counts': {'verts': len(used), 'body': nbody, 'triBody': len(idx_body) // 3, 'triHand': len(idx_hand) // 3, 'triEyes': len(idx_eyes) // 3}
}
b64 = lambda fmt, arr: base64.b64encode(struct.pack('<%d%s' % (len(arr), fmt), *arr)).decode()
data = {'meta': meta, 'pos': b64('f', pos), 'skinIndex': b64('B', sidx), 'skinWeight': b64('B', swgt),
        'idxBody': b64('H', idx_body), 'idxHand': b64('H', idx_hand), 'idxEyes': b64('H', idx_eyes)}
with open(out, 'w') as f:
    f.write('/* Human body derived from MakeHuman (base mesh, targets and weights: CC0, makehumancommunity.org). Generated; do not edit by hand. */\n')
    f.write('(function (root) { root.ATLAS_BODY = ' + json.dumps(data, separators=(',', ':')) + '; })(typeof window !== "undefined" ? window : globalThis);\n')
print(json.dumps({k: v for k, v in kin.items() if k != 'profile'}))
print({k: meta[k] for k in ('armR', 'foreR', 'thighR', 'headBox', 'height', 'floor', 'counts')})
print('profile rows', len(prof)); print('\n'.join(str(r) for r in prof[::5]))
for k in ('hipL', 'kneeL', 'ankleL', 'scL', 'ghL', 'elbowL', 'wristL', 'eyeL', 'neck', 'head', 'headTop', 'f21L', 'f31L', 'f51L'): print(k, [round(x, 3) for x in J[k]])
J2 = J
print('lengths: upperArm %.3f forearm %.3f thigh %.3f shin %.3f hip->gh y %.3f ghHalf %.3f hipHalf %.3f' % (
  dist(J2['ghL'], J2['elbowL']), dist(J2['elbowL'], J2['wristL']), dist(J2['hipL'], J2['kneeL']), dist(J2['kneeL'], J2['ankleL']), J2['ghL'][1], J2['ghL'][0], J2['hipL'][0]))
