"""Turns recorded movement and MakeHuman's expression shapes into two small modules the game can play.
src/moves.js: arms, trunk and head of real people greeting, waving and celebrating, from the CMU Graphics Lab Motion Capture Database (free for all uses, mocap.cs.cmu.edu; BVH by Bruce Hahne).
src/smile.js: how a face moves when it smiles, by where each point lies on the skin picture, from MPFB's expression targets (CC0).
Usage: blender -b --factory-startup -P moves.py -- <folder with the .bvh files> <mpfb data folder> <src folder>"""
import numpy as np, sys, os, gzip, base64, json
BVH, DATA, OUT = sys.argv[-3:]
def load(p):
    L = open(p, errors='replace').read().split('\n'); names, par, off, ch, st, i = [], [], [], [], [], 0
    while 'MOTION' not in L[i]:
        t = L[i].split()
        if t and t[0] in ('ROOT', 'JOINT', 'End'): names.append(t[1] if t[0] != 'End' else names[-1] + '_End'); par.append(st[-1] if st else -1); off.append(None); ch.append([]); cur = len(names) - 1
        elif t and t[0] == '{': st.append(cur)
        elif t and t[0] == '}': st.pop()
        elif t and t[0] == 'OFFSET': off[st[-1]] = [float(v) for v in t[1:4]]
        elif t and t[0] == 'CHANNELS': ch[st[-1]] = t[2:]
        i += 1
    n = int(L[i + 1].split()[1]); ft = float(L[i + 2].split()[2]); M = np.array([[float(v) for v in l.split()] for l in L[i + 3:i + 3 + n]]); k = 0; P = np.zeros((n, len(names), 3)); G = np.zeros((n, len(names), 3, 3))
    for j in range(len(names)):
        R = np.tile(np.eye(3), (n, 1, 1)); T = np.tile(np.array(off[j]), (n, 1))
        for c in ch[j]:
            v = M[:, k]; k += 1; a = 'XYZ'.index(c[0])
            if 'position' in c:
                if par[j] < 0: T[:, a] = v
            else: r = np.radians(v); q = np.tile(np.eye(3), (n, 1, 1)); b, d = (a + 1) % 3, (a + 2) % 3; q[:, b, b] = q[:, d, d] = np.cos(r); q[:, b, d] = -np.sin(r); q[:, d, b] = np.sin(r); R = R @ q
        if par[j] < 0: P[:, j] = T; G[:, j] = R
        else: P[:, j] = P[:, par[j]] + np.einsum('nij,nj->ni', G[:, par[j]], T); G[:, j] = G[:, par[j]] @ R
    return {n_: P[1:, i_] * .056444 for i_, n_ in enumerate(names)}, ft # the first frame is a T-pose
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def smooth(a, s):
    r = int(s * 3) + 1; w = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); w /= w.sum(); p = np.pad(a, ((r, r),) + ((0, 0),) * (a.ndim - 1), 'edge'); return np.stack([np.convolve(p.reshape(len(p), -1)[:, i], w, 'valid') for i in range(a[0].size)], 1).reshape(a.shape)
def clip(f, t0, t1, fps=30):
    J, ft = load(os.path.join(BVH, f + '.bvh')); up = np.array([0, 1., 0]); right = J['RightUpLeg'] - J['LeftUpLeg']; right[:, 1] = 0; right = unit(smooth(right, 25)); fwd = np.cross(up, right) # a body standing upright, looking along fwd
    loc = lambda v: np.stack([(v * right).sum(1), v[:, 1], -(v * fwd).sum(1)], 1)
    ch = [unit(loc(J[s + 'ForeArm'] - J[s + 'Arm'])) for s in ('Right',)] + [unit(loc(J['RightHand'] - J['RightForeArm'])), unit(loc(J['LeftForeArm'] - J['LeftArm'])), unit(loc(J['LeftHand'] - J['LeftForeArm']))]
    sp = unit(loc(J['Neck'] - J['Hips'])); sh = unit(loc(J['RightArm'] - J['LeftArm'])); hd = unit(loc(J['Head_End'] - J['Neck'])); hip = loc(J['Hips'] - J['Hips'].mean(0)); hip[:, 1] = J['Hips'][:, 1] - np.percentile(J['Hips'][:, 1], 80)
    trunk = np.stack([np.arctan2(-sp[:, 2], sp[:, 1]), np.arctan2(-sp[:, 0], sp[:, 1]), np.arctan2(-sh[:, 2], sh[:, 0]), hip[:, 0], hip[:, 1], hip[:, 2]], 1); a = np.concatenate(ch + [trunk], 1); a = smooth(a, 4.) # pitch, roll, yaw of the trunk, then the hips
    t = np.arange(t0, t1, 1 / fps) / ft; i = np.minimum(t.astype(int), len(a) - 2); u = (t - i)[:, None]; a = a[i] * (1 - u) + a[i + 1] * u; print(f, len(a), 'frames', 'forward leans', np.round(a[:, 12].min(), 2), np.round(a[:, 12].max(), 2)); return a
CLIPS = {'hello': ('141_16', .05, 1.75), 'arms': ('143_25', .35, 4.45), 'joy': ('79_69', .5, 5.9), 'shake': ('18_01', .1, 2.45), 'shakeB': ('19_01', .1, 2.45)}
out = {k: clip(*v) for k, v in CLIPS.items()}
enc = lambda a, k: base64.b64encode(np.round(np.clip(a * k, -32767, 32767)).astype('<i2').tobytes()).decode()
open(os.path.join(OUT, 'moves.js'), 'w').write('// Real people greeting, waving and celebrating. Written by blender/moves.py from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu).\n// 30 frames a second; each: upper arm and forearm of the right, then the left (directions), trunk pitch, roll, yaw, hips x, y, z.\nconst C = ' + json.dumps({k: enc(a, 16000) for k, a in out.items()}) + '''
const W = 18, F = {}
for (const [k, s] of Object.entries(C)) { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); F[k] = Float32Array.from(new Int16Array(b.buffer), v => v / 16000) }
export const length = k => (F[k].length / W - 1) / 30
/** The body at `t` seconds into a recording, eased between frames. */
export function move(k, t, out = new Float32Array(W)) {
  const f = F[k], n = f.length / W, x = Math.min(n - 1, Math.max(0, t * 30)), i = Math.min(n - 2, Math.floor(x)), u = x - i, at = (j, c) => f[Math.min(n - 1, Math.max(0, j)) * W + c]
  for (let c = 0; c < W; c++) { const a = at(i - 1, c), b = at(i, c), d = at(i + 1, c), e = at(i + 2, c); out[c] = b + .5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a))) }
  return out
}
''')
# ---- the smile
V, T, uvs = [], [], {}
for l in open(os.path.join(DATA, '3dobjs', 'base.obj')):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
    elif p[0] == 'f':
        for q in p[1:]: a = q.split('/'); uvs.setdefault(int(a[0]) - 1, set()).add(int(a[1]) - 1)
V = np.array(V); D = np.zeros_like(V)
for n, k in {'mouth-corner-puller': 1., 'mouth-upward-retraction': .16, 'mouth-part-later': .0, 'eye-left-slit': .42, 'eye-right-slit': .42}.items():
    if k:
        for l in gzip.open(os.path.join(DATA, 'targets', 'expression', 'units', 'caucasian', n + '.target.gz'), 'rt'):
            p = l.split()
            if len(p) == 4 and p[0] != '#': D[int(p[0])] += k * np.array([float(x) for x in p[1:]])
D *= .1; rows = [] # decimetres
for v in np.where(np.linalg.norm(D, axis=1) > .00012)[0]:
    for t in uvs.get(v, ()): rows.append([T[t][0], T[t][1], -D[v][0], D[v][1], -D[v][2]])
rows = np.array(rows); print('smile points', len(rows), 'largest mm', (np.linalg.norm(rows[:, 2:], axis=1).max() * 1000).round(1))
open(os.path.join(OUT, 'smile.js'), 'w').write('// How a face moves when it smiles. Written by blender/moves.py from the CC0 expression targets of MPFB / MakeHuman: place on the skin picture (u, v), then the way it moves in metres.\nconst S = ' + json.dumps(base64.b64encode(np.round(rows * np.array([30000, 30000, 1e6, 1e6, 1e6])).astype('<i2').tobytes()).decode()) + '''
export const SMILE = new Int16Array(Uint8Array.from(atob(S), c => c.charCodeAt(0)).buffer), UV = 30000, METRE = 1e6
''')
