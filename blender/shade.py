"""Works out how much open sky every point of every body part, garment and head can see, and stores it with the mesh.
Usage: blender -b -P shade.py -- <people.dat>   (it starts one helper per core and merges their answers)"""
import gzip, json, sys, numpy as np, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import os, subprocess, bpy
A = sys.argv[sys.argv.index('--') + 1:]; F = A[0]; PART = int(A[1]) if len(A) > 1 else None; CORES = 8
def mend(F):
    """Fits every hem and cuff to a smooth curve and lets the cloth above follow, so no corner sticks out."""
    raw = gzip.open(F).read(); n = int.from_bytes(raw[:4], 'little'); H = json.loads(raw[4:4 + n]); blob = bytearray(raw[4 + n:])
    if H.get('mended'): return
    for k in ('shirt',) if H.get('women') else ('shirt', 'shorts'): # pleats are meant to have corners
        m = H['meshes'][k]; g = lambda q, t: np.frombuffer(bytes(blob), t, q[1], q[0]); p = g(m['pos'], '<u2').reshape(-1, 3) / 65535 * m['span'] + m['lo']; old = g(m['nor'], '<i2').reshape(-1, 3) / 32767; uv = g(m['uv'], '<f4').reshape(-1, 2); f = g(m['idx'], '<u2').reshape(-1, 3).astype(int); N = len(p)
        from collections import Counter
        E = Counter(tuple(sorted(e)) for t in f for e in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))); nb = [set() for _ in range(N)]
        for a, b in E: nb[a].add(b); nb[b].add(a)
        edge = np.zeros(N, bool)
        for (a, b), c in E.items():
            if c == 1: edge[[a, b]] = True
        hem = uv[:, 0] > 1.9; left = set(np.where(hem)[0].tolist()); D = np.zeros((N, 3)); fixed = np.zeros(N, bool)
        while left:
            st = [left.pop()]; comp = list(st)
            while st:
                for w in nb[st.pop()]:
                    if w in left: left.discard(w); st.append(w); comp.append(w)
            comp = np.array(comp)
            if len(comp) < 60: continue
            for ring in (comp[~edge[comp]], comp[edge[comp]]):
                q = p[ring]; c = (q.min(0) + q.max(0)) / 2; _, _, V = np.linalg.svd(q - q.mean(0), full_matrices=False); x, y, z = V; u, v, h = (q - c) @ x, (q - c) @ y, (q - c) @ z; th = np.arctan2(v, u); r = np.hypot(u, v)
                def fit(val, K, w=None):
                    A = np.concatenate([[np.ones_like(th)], *[[np.cos(j * th), np.sin(j * th)] for j in range(1, K + 1)]]).T; w = np.ones_like(th)
                    for _ in range(6): co = np.linalg.lstsq(A * w[:, None], val * w, rcond=None)[0]; e = np.abs(A @ co - val); w = 1 / np.maximum(e, .002) ** .5 # let stray corners count for less
                    return A @ co
                r1, h1 = fit(r, 6), fit(h, 3); D[ring] = c + np.outer(np.cos(th) * r1, x) + np.outer(np.sin(th) * r1, y) + np.outer(h1, z) - q; fixed[ring] = True
                print('HEM', k, len(ring), 'moved mm', round(float(np.linalg.norm(D[ring], axis=1).mean() * 1000), 1), 'max', round(float(np.linalg.norm(D[ring], axis=1).max() * 1000), 1))
        I = np.array([a for a in range(N) for _ in nb[a]]); J = np.array([b for a in range(N) for b in nb[a]]); cnt = np.bincount(I, minlength=N)
        for _ in range(60):
            Q = np.stack([np.bincount(I, D[J, d], N) for d in range(3)], 1) / cnt[:, None] * .985; D[~fixed] = Q[~fixed]
        p = p + D; near = np.linalg.norm(D, axis=1) > .0004
        for _ in range(3): Q = np.stack([np.bincount(I, p[J, d], N) for d in range(3)], 1) / cnt[:, None]; sel = near & ~fixed; p[sel] = p[sel] * .6 + Q[sel] * .4
        if H.get('women'): # the smooth curve may cut a corner through the shoulder: lift the cloth back off the skin
            sp_, sf_, sn_, o_ = [], [], [], 0
            for b in ('body', 'head0'): mb = H['meshes'][b]; q = g(mb['pos'], '<u2').reshape(-1, 3) / 65535 * mb['span'] + mb['lo']; sp_.append(q); sn_.append(g(mb['nor'], '<i2').reshape(-1, 3) / 32767); sf_.append(g(mb['idx'], '<u2').reshape(-1, 3).astype(int) + o_); o_ += len(q)
            sp_, sf_, sn_ = map(np.concatenate, (sp_, sf_, sn_)); T = BVHTree.FromPolygons(sp_.tolist(), sf_.tolist()); up = 0
            for _ in range(3):
                L = np.zeros((N, 3))
                for i in range(N):
                    loc, _n, t, d = T.find_nearest(Vector(p[i]), .03)
                    if loc is None: continue
                    o = sn_[sf_[t]].mean(0); o /= np.linalg.norm(o); s = float((p[i] - np.array(loc)) @ o); want = .0045 if not edge[i] else .0025
                    if s < want: L[i] = o * (want - s); up = max(up, want - s)
                p = p + L
            print('LIFT', k, 'most mm', round(up * 1000, 1))
        fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); nn = np.stack([sum(np.bincount(f[:, a], fn[:, d], N) for a in range(3)) for d in range(3)], 1); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12); nn *= np.sign((nn * old).sum(1).mean())
        for _ in range(2): nn = nn + np.stack([np.bincount(I, nn[J, d], N) for d in range(3)], 1) / cnt[:, None]; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        nn = np.where(near[:, None], nn, old); lo = p.min(0); sp = p.max(0) - lo; m['lo'], m['span'] = lo.tolist(), sp.tolist(); a = np.round((p - lo) / sp * 65535).astype('<u2').tobytes(); blob[m['pos'][0]:m['pos'][0] + len(a)] = a; a = np.round(nn * 32767).astype('<i2').tobytes(); blob[m['nor'][0]:m['nor'][0] + len(a)] = a
    H['mended'] = 1; hj = json.dumps(H).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(F, 'wb').write(gzip.compress(len(hj).to_bytes(4, 'little') + hj + bytes(blob), 6))
def plug(F):
    """The shorts' centre seam was modelled with a small tunnel through it: closes it at its narrowest."""
    raw = gzip.open(F).read(); n = int.from_bytes(raw[:4], 'little'); H = json.loads(raw[4:4 + n]); blob = bytearray(raw[4 + n:])
    if H.get('plugged') or H.get('women'): return
    m = H['meshes']['shorts']; g = lambda q, t: np.frombuffer(bytes(blob), t, q[1], q[0]); p = g(m['pos'], '<u2').reshape(-1, 3) / 65535 * m['span'] + m['lo']; f = g(m['idx'], '<u2').reshape(-1, 3).astype(int); nb = {}; face = set()
    for t in f.tolist():
        face.add(frozenset(t))
        for i in range(3): nb.setdefault(t[i], set()).update((t[i - 1], t[i - 2]))
    near = [i for i in nb if abs(p[i][0]) < .04 and .74 < p[i][1] < .92]; caps, seen = [], set()
    ef = {}
    for k, t in enumerate(f.tolist()):
        for i in range(3): ef.setdefault(frozenset((t[i], t[i - 1])), []).append(k)
    def through(r): # a ring round a tunnel leaves the surface in one piece when you cut along it
        cut = {frozenset((r[i], r[i - 1])) for i in range(len(r))}; two = ef[next(iter(cut))]
        if len(two) < 2: return False
        st, got = [two[0]], {two[0]}
        while st:
            t = f[st.pop()].tolist()
            for i in range(3):
                e = frozenset((t[i], t[i - 1]))
                if e in cut: continue
                for k in ef[e]:
                    if k not in got: got.add(k); st.append(k)
        return two[1] in got
    def cap(r):
        if frozenset(r) in seen: return
        seen.add(frozenset(r))
        if not through(r): return
        caps.extend([[r[0], r[i], r[i + 1]] for i in range(1, len(r) - 1)]); print('PLUG', [p[i].round(3).tolist() for i in r])
    rings = {}
    for a in near: # walk out from every point; two walks that meet make a ring
        up, st = {a: None}, [a]
        for _ in range(6):
            nx = []
            for v in st:
                for w in nb[v]:
                    if w not in up and w in nb: up[w] = v; nx.append(w)
            st = nx
        def path(v):
            o = []
            while v is not None: o.append(v); v = up[v]
            return o
        for v in up:
            for w in nb[v]:
                if w in up and v < w and up[v] != w and up[w] != v:
                    P, Q = path(v), path(w)
                    if len(P) + len(Q) - 1 <= 10 and len(set(P) & set(Q)) == 1: r = P + Q[-2::-1]; rings.setdefault(frozenset(r), r)
    for r in sorted(rings.values(), key=lambda r: sum(np.linalg.norm(p[r[i]] - p[r[i - 1]]) for i in range(len(r))))[:300]: # a tunnel's ring is among the shortest; a clean seam has none
        if len(r) > 3 or frozenset(r) not in face: cap(r)
        if caps: break
    if len(caps) > 12: raise SystemExit(f'too many caps: {len(caps)}')
    blob += b'\0' * (-len(blob) % 4); a = np.concatenate([f, np.array(caps, int).reshape(-1, 3)]).astype('<u2'); m['idx'] = [len(blob), int(a.size)]; blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
    H['plugged'] = 1; hj = json.dumps(H).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(F, 'wb').write(gzip.compress(len(hj).to_bytes(4, 'little') + hj + bytes(blob), 6))
def carve(F):
    """Deepens muscle and fold: compares every surface with a smoothed copy of itself, turns the normals further the way
    the relief already goes, and keeps how sunken each point is for the shading below."""
    raw = gzip.open(F).read(); n = int.from_bytes(raw[:4], 'little'); H = json.loads(raw[4:4 + n]); blob = bytearray(raw[4 + n:])
    if H.get('carved'): return
    for k, rounds, gain in [('body', 40, 1.5), ('shirt', 90, .8), ('shorts', 60, .0 if H.get('women') else .9)] + [(k, 14, .7) for k in H['meshes'] if k.startswith('head')]:
        m = H['meshes'][k]; g = lambda q, t: np.frombuffer(bytes(blob), t, q[1], q[0]); P = g(m['pos'], '<u2').reshape(-1, 3) / 65535 * m['span'] + m['lo']; old = g(m['nor'], '<i2').reshape(-1, 3) / 32767; f0 = g(m['idx'], '<u2').reshape(-1, 3).astype(int)
        _, first, w = np.unique(np.round(P, 4), axis=0, return_index=True, return_inverse=True); w = w.ravel(); p = P[first]; f = w[f0]; N = len(p); E = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]]); I, J = E.T; cnt = np.maximum(np.bincount(I, minlength=N), 1)
        und, c1 = np.unique(np.sort(E[:len(E) // 2], 1), axis=0, return_counts=True); rim = np.zeros(N, bool); rim[und[c1 == 1].ravel()] = True; near = rim.astype(float)
        mean = lambda a: np.stack([np.bincount(I, a[J, d], N) for d in range(a.shape[1])], 1) / cnt[:, None]
        for _ in range(6): near = np.maximum(near, mean(near[:, None])[:, 0])
        q = p.copy()
        for _ in range(rounds): z = mean(q); z[rim] = q[rim]; q = z
        def normals(v): fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); o = np.stack([sum(np.bincount(f[:, a], fn[:, d], N) for a in range(3)) for d in range(3)], 1); return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)
        base = normals(p); sg = np.sign((base[w] * old).sum(1).mean()); keep = (1 - near)[:, None]; soft = 1 - .85 * np.clip((np.abs(p[:, 0]) - .5) / .03, 0, 1) if k == 'body' else np.ones(N); near = 1 - (1 - near) * soft; keep = keep * soft[:, None]; deep = normals(p + (p - q) * gain * keep); add = (deep - base) * sg
        nn = old + add[w]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); bad = (nn * old).sum(1) < .75; nn[bad] = old[bad]; h = ((p - q) * base * sg).sum(1) * (1 - near); h = h / (np.percentile(np.abs(h), 92) + 1e-9)
        a = np.round(np.clip(nn, -1, 1) * 32767).astype('<i2').tobytes(); blob[m['nor'][0]:m['nor'][0] + len(a)] = a; m['cav'] = [len(blob), len(P)]; blob += np.round(np.clip(.5 + .5 * h, 0, 1)[w] * 255).astype('u1').tobytes(); print('CARVE', k, 'turned', round(float(np.degrees(np.arccos(np.clip((nn * old).sum(1), -1, 1))).mean()), 1), 'deg')
    blob += b'\0' * (-len(blob) % 4); H['carved'] = 1; hj = json.dumps(H).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(F, 'wb').write(gzip.compress(len(hj).to_bytes(4, 'little') + hj + bytes(blob), 6))
def weld(F):
    """Where a head meets the body, gives both the same surface direction, so the join takes the light as one skin."""
    raw = gzip.open(F).read(); n = int.from_bytes(raw[:4], 'little'); H = json.loads(raw[4:4 + n]); blob = bytearray(raw[4 + n:])
    if not H.get('women'): return
    def get(k): m = H['meshes'][k]; g = lambda q, t: np.frombuffer(bytes(blob), t, q[1], q[0]); return g(m['pos'], '<u2').reshape(-1, 3) / 65535 * m['span'] + m['lo'], g(m['nor'], '<i2').reshape(-1, 3) / 32767
    P, NB = get('body')
    for k in [k for k in H['meshes'] if k.startswith('head')]:
        p, nn = get(k); low = np.where(p[:, 1] < 1.66)[0]; sp, sd = [], []
        for i in low:
            d = np.linalg.norm(P - p[i], axis=1); j = d.argmin()
            if d[j] < .0008: sp.append(p[i]); sd.append(NB[j] - nn[i])
        sp, sd = np.array(sp), np.array(sd); nn = nn.copy()
        for i in low: d = np.linalg.norm(sp - p[i], axis=1); w = 1 / (d + .0004) ** 2; nn[i] += (sd * w[:, None]).sum(0) / w.sum() * np.exp(-(d.min() / .022) ** 2)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True); a = np.round(np.clip(nn, -1, 1) * 32767).astype('<i2').tobytes(); o = H['meshes'][k]['nor'][0]; blob[o:o + len(a)] = a; print('WELD', k, len(sp))
    hj = json.dumps(H).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(F, 'wb').write(gzip.compress(len(hj).to_bytes(4, 'little') + hj + bytes(blob), 6))
if PART is None: mend(F); plug(F); carve(F); weld(F)
if PART is None:
    for q in [subprocess.Popen([bpy.app.binary_path, '-b', '-P', os.path.abspath(__file__), '--', F, str(i)], stdout=subprocess.DEVNULL) for i in range(CORES)]: assert q.wait() == 0
raw = gzip.open(F).read(); n = int.from_bytes(raw[:4], 'little'); H = json.loads(raw[4:4 + n]); blob = bytearray(raw[4 + n:]); M = H['meshes']
arr = lambda q, t: np.frombuffer(bytes(blob), t, q[1], q[0])
def geo(k): m = M[k]; p = arr(m['pos'], '<u2').reshape(-1, 3) / 65535 * m['span'] + m['lo']; return p, arr(m['nor'], '<i2').reshape(-1, 3) / 32767, arr(m['idx'], '<u2').reshape(-1, 3)
G = {k: geo(k) for k in M}
K = 72; i = np.arange(K) + .5; r = np.sqrt(i / K); th = i * 2.399963; HEMI = np.stack([r * np.cos(th), r * np.sin(th), np.sqrt(1 - r * r)], 1) # cosine-weighted
def tree(ks):
    out = [(G[k][0], G[k][2]) for k in ks]; offs = np.cumsum([0] + [len(a) for a, _ in out]); vs = np.concatenate([a for a, _ in out]); fs = np.concatenate([b.astype(int) + c for (_, b), c in zip(out, offs)]); return BVHTree.FromPolygons(vs.tolist(), fs.tolist())
def look(p, nn, T, reach):
    a = np.zeros(len(p)); HL = HEMI.tolist()
    for j in range(len(p)):
        N = Vector(nn[j]); N = N.normalized() if N.length > .1 else Vector((0, 1, 0)); t = N.orthogonal().normalized(); b = N.cross(t); o = Vector(p[j]) + N * .0025; s = 0.
        for x, y, z in HL:
            hit = T.ray_cast(o, t * x + b * y + N * z, reach[j])
            s += 1 if hit[0] is None else (hit[3] / reach[j]) ** .8
        a[j] = s / K
    return a
if PART is not None:
    order = sorted(M, key=lambda k: -M[k]['n']); mine = order[PART::CORES]
    body = tree([k for k in ('body', 'head0', 'shirt', 'shorts', 'briefs', 'shoes0') if k in G]); heads = {}
    for k in mine:
        p, nn, f = G[k]; h = int(k[-1]) if k[-1].isdigit() else 0; onhead = k.startswith(('head', 'hair', 'eyes', 'brow', 'lash')); T = body
        if onhead: T = heads[h] if h in heads else heads.setdefault(h, tree([f'head{h}', 'shirt', 'body', *(['shorts', 'briefs'] if H.get('women') else [])]))
        # the same point can carry several vertices: look once
        u, ix = np.unique(np.round(np.concatenate([p, nn * .01], 1), 4), axis=0, return_inverse=True); np.save(f'{F}.{k}.npy', look(u[:, :3], u[:, 3:] * 100, T, .22 - .1 * (np.clip((u[:, 1] - 1.57) / .07, 0, 1) if H.get('women') else 1) * np.ones(len(u)) if onhead else np.full(len(u), .22))[ix.ravel()])
else:
    for k in M:
        a = np.load(f'{F}.{k}.npy'); os.remove(f'{F}.{k}.npy')
        while len(blob) % 4: blob.append(0)
        if 'cav' in M[k]: c = np.frombuffer(bytes(blob), 'u1', M[k]['cav'][1], M[k]['cav'][0]) / 255; a = a * (1 - .42 * np.clip(1 - 2 * c, 0, 1)) # hollows sit darker
        if k in ('shirt', 'shorts'): a = .28 + .72 * a # cloth is thin: some light always finds its way into a fold
        M[k]['ao'] = [len(blob), len(a)]; blob.extend(np.round(np.clip(a, 0, 1) * 255).astype('u1').tobytes()); print('SHADE', k, round(float(a.mean()), 3), round(float(a.min()), 3))
    hj = json.dumps(H).encode(); hj += b' ' * (-(len(hj) + 4) % 4); open(F, 'wb').write(gzip.compress(len(hj).to_bytes(4, 'little') + hj + bytes(blob), 9))
