"""Builds the game's people in Blender with MPFB: body, eyes, brows, lashes, hair, shoes, and cloth-simulated kit.
Usage: blender -b -P build.py -- <unpacked makehuman_system_assets_cc0 folder> <output folder> [<men's people.bin>]
With the third argument it builds the women: their own body, faces and kit, fitted to the men's joints so every stroke fits both."""
import bpy, addon_utils, sys, json, importlib, os, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
ARG = sys.argv[sys.argv.index('--') + 1:]; PACK, OUT = ARG[:2]; MEN = ARG[2] if len(ARG) > 2 else None; W_ = bool(MEN)
os.makedirs(OUT, exist_ok=True)
addon_utils.enable("bl_ext.user_default.mpfb", default_set=False)
svc = lambda m, c: getattr(importlib.import_module("bl_ext.user_default.mpfb.services." + m), c)
HS, TS = svc('humanservice', 'HumanService'), svc('targetservice', 'TargetService')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
C = bpy.context
def active(o):
    for x in C.selected_objects: x.select_set(False)
    o.select_set(True); C.view_layer.objects.active = o
def apply_mods(o):
    active(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def coords(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def setco(o, a): o.data.vertices.foreach_set('co', a.ravel()); o.data.update()
def group(o, n):
    i = o.vertex_groups[n].index; w = np.zeros(len(o.data.vertices))
    for v in o.data.vertices:
        for g in v.groups:
            if g.group == i: w[v.index] = g.weight
    return w

# ---- the people: same topology, different faces ---------------------------------------------------
find = lambda kind, name: next(os.path.join(r, f) for r, _, fs in os.walk(os.path.join(PACK, kind, name)) for f in fs if f.endswith('.mhclo'))
ATHLETE = dict(gender=1.0, age=.5, muscle=1.0, weight=.46, proportions=.8, height=.56)
FACES = [dict(race={'asian': .1, 'caucasian': .8, 'african': .1}), dict(race={'asian': .05, 'caucasian': .15, 'african': .8}), dict(race={'asian': .9, 'caucasian': .1, 'african': .0}), dict(race={'asian': .1, 'caucasian': .8, 'african': .1}, gender=.04, muscle=.5), dict(race={'asian': .1, 'caucasian': .85, 'african': .05}, age=.86, weight=.6)]
if W_:
    ATHLETE = dict(gender=.0, age=.46, muscle=.86, weight=.46, proportions=.86, height=.56, cupsize=.36, firmness=.9)
    soft = dict(muscle=.42, weight=.36, age=.4) # the first is only the body: an athlete's muscle would also thicken the jaw
    FACES = [{}] + [dict(race=r, **soft) for r in ({'asian': .08, 'caucasian': .86, 'african': .06}, {'asian': .05, 'caucasian': .2, 'african': .75}, {'asian': .88, 'caucasian': .12, 'african': .0}, {'asian': .2, 'caucasian': .52, 'african': .28})]
BUILD = {'torso-muscle-dorsi': .85, 'torso-muscle-pectoral': .6, 'torso-vshape': .5, 'torso-scale-depth': .3, 'measure-neck-circ': .35, 'buttocks-volume': .45, '-upperarm-shoulder-muscle': .75, '-upperarm-muscle': .65, '-lowerarm-muscle': .8, '-upperleg-muscle': .85, '-lowerleg-muscle': .75} # what years of tennis put on a body
if W_: BUILD = {'torso-muscle-dorsi': .4, 'buttocks-volume': .3, '-upperarm-shoulder-muscle': .28, '-upperarm-muscle': .18, '-lowerarm-muscle': .28, '-upperleg-muscle': .55, '-lowerleg-muscle': .5}
BUILD = {f'{s}{n}-incr': v for n, v in BUILD.items() for s in ('lr' if n[0] == '-' else [''])}
DETAIL = [{'chin/chin-prominent-incr': .25, 'nose/nose-scale-horiz-decr': .2, **BUILD}, {}, {}, {}, {}]
HEADPARTS = [('eyes', 'eyes', 'high-poly', 'Eyes'), ('brow', 'eyebrows', 'eyebrow001', 'Eyebrows'), ('lash', 'eyelashes', 'eyelashes02', 'Eyelashes'), ('hair_short', 'hair', 'short02', 'Hair'), ('hair_crop', 'hair', 'short04', 'Hair'), ('hair_curly', 'hair', 'afro01', 'Hair'), ('hair_long', 'hair', 'long01', 'Hair'), ('hair_ponytail', 'hair', 'ponytail01', 'Hair'), ('hair_bob', 'hair', 'bob01', 'Hair')]
if W_: HEADPARTS.append(('hair_braid', 'hair', 'braid01', 'Hair')); DETAIL = [BUILD] + [{}] * 4
def person(k):
    mac = TS.get_default_macro_info_dict(); mac.update(ATHLETE); mac.update(FACES[k])
    b = HS.create_human(mask_helpers=False, detailed_helpers=True, macro_detail_dict=mac, scale=.1)
    for n, v in DETAIL[k].items():
        try: TS.load_target(b, TS.target_full_path(n.split('/')[-1]), weight=v, name=n.split('/')[-1])
        except Exception as e: print('no target', n, repr(e)[:90])
    p = {}
    for key, kind, name, typ in HEADPARTS + ([('shoes', 'clothes', SHOE, 'Clothes')] if k == 0 and not W_ else []): p[key] = HS.add_mhclo_asset(find(kind, name), b, asset_type=typ, subdiv_levels=0, material_type='MAKESKIN')
    return b, p
SHOE = 'shoes06'
def freeze(o):
    active(o)
    if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    dep = C.evaluated_depsgraph_get()
    for m in list(o.modifiers):
        if m.type != 'ARMATURE': o.modifiers.remove(m)
    dep.update(); me = o.evaluated_get(dep).to_mesh(); a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', a); assert len(a) == len(o.data.vertices) * 3; setco(o, a.reshape(-1, 3))
    for m in list(o.modifiers): o.modifiers.remove(m)
    mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world = Matrix()
others = []
for k in range(1, len(FACES)):
    b, p = person(k); C.view_layer.update()
    for o in [b] + list(p.values()): freeze(o)
    others.append((b, p))
body, parts = person(0)
HS.add_builtin_rig(body, 'game_engine', import_weights=True); rig = body.parent
C.view_layer.update()

# ---- the hands stay open here: the game closes them, joint by joint ------------------------------
H = lambda n: rig.data.bones[n].head_local.copy()
grips = {}; flipv = lambda v: Vector((-v.x, v.y, v.z)); flipa = lambda a: Vector((a.x, -a.y, -a.z)) # a mirrored rotation axis
k = (H('index_01_r') - H('pinky_01_r')).normalized(); fwd = (H('middle_01_r') - H('hand_r')).normalized(); palm = k.cross(fwd).normalized()
bend = rig.data.bones['middle_03_r'].tail_local - H('middle_01_r'); palm = palm if palm.dot(bend - fwd * bend.dot(fwd)) > 0 else -palm
ax = fwd.cross(palm).normalized(); tx = (H('thumb_02_r') - H('thumb_01_r')).normalized(); ta = tx.cross(palm).normalized()
tf = fwd if fwd.cross(tx).dot(palm) > 0 else -fwd
FING = ('thumb', 'index', 'middle', 'ring', 'pinky')
fingers = {f: [[*H(f'{f}_0{i}_r')] for i in '123'] + [[*rig.data.bones[f'{f}_03_r'].tail_local]] for f in FING}
c = (H('index_01_r') + H('pinky_01_r')) / 2 + palm * .031 - fwd * .012
grips['r'] = dict(k=k, fwd=fwd, palm=palm, c=c); grips['l'] = {n: flipv(v) for n, v in grips['r'].items()}
C.view_layer.update()
for o in [body] + list(parts.values()): freeze(o)
joints = {b.name: [*b.head_local] for b in rig.data.bones}
def lean(top, end, marks): # a runner's leg, not a weightlifter's: thickness round the bone, by the place along it
    co = coords(body); a, b = Vector(joints[top]), Vector(joints[end]); d = np.array(b - a); L = np.linalg.norm(d); d /= L; q = co - np.array(a); t = q @ d / L; ax = np.array(a) + np.outer(np.clip(t, 0, 1) * L, d); near = (np.abs(co[:, 0]) < .4) & (np.sign(co[:, 0]) == np.sign(a.x)) & (t > -.05) & (t < 1.05) & (np.linalg.norm(co - ax, axis=1) < .16) & (co[:, 2] < 1.0)
    k = np.interp(t, *zip(*marks)); co[near] = ax[near] + (co[near] - ax[near]) * k[near][:, None]; setco(body, co)
for s in 'lr': f_ = .55 if W_ else 1.; m_ = lambda ps: [(u, 1 - (1 - k) * f_) for u, k in ps]; lean('calf_' + s, 'foot_' + s, m_([(0, 1), (.1, .97), (.2, .90), (.3, .87), (.45, .88), (.62, .92), (.8, .95), (1, 1)])); lean('thigh_' + s, 'calf_' + s, m_([(0, 1), (.4, 1), (.6, .955), (.78, .93), (.9, .95), (1, 1)]))
joints['hand'] = {'ax': [*ax], 'ta': [*ta], 'tf': [*tf], 'palm': [*palm], 'fingers': fingers}
for s in 'lr': joints['grip_' + s] = {k: [*v] for k, v in grips[s].items()}
if W_: # stretch and turn each limb so that every joint lands where the men's is; thickness and shape stay hers
    raw = open(MEN, 'rb').read(); JM = json.loads(raw[4:4 + int.from_bytes(raw[:4], 'little')])['joints']; JF = joints; tail = {}
    def nxt(n):
        s = n[-2:]; b = n[:-2]
        t = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot', 'foot': 'ball', 'hand': 'middle_01'}.get(b)
        if t: return t + s
        if b[-3:-1] == '_0' and b[-1] in '12' and 'ball' not in b and 'spine' not in b: return b[:-1] + str(int(b[-1]) + 1) + s
        return {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head'}.get(n)
    SC = (JM['neck_01'][2] - JM['foot_l'][2]) / (JF['neck_01'][2] - JF['foot_l'][2]); print('SCALE', SC, 'shoulders', JF['upperarm_l'][0] * SC, JM['upperarm_l'][0], 'hips', JF['thigh_l'][0] * SC, JM['thigh_l'][0])
    co = coords(body); acc = np.zeros_like(co); tot = np.zeros(len(co)); names = {g.index: g.name for g in body.vertex_groups}; M4 = {}
    for n in JF:
        if n in ('hand', 'grip_l', 'grip_r') or n not in JM: continue
        t = nxt(n); a, A = Vector(JF[n]), Vector(JM[n]); L = Matrix.Scale(SC, 3)
        if t in JF and t in JM and n not in ('foot_l', 'foot_r'):
            u, U = Vector(JF[t]) - a, Vector(JM[t]) - A; R = u.rotation_difference(U).to_matrix(); k = U.length / (u.length * SC); uh = u.normalized()
            L = R @ Matrix.Scale(SC, 3) @ Matrix.Scale(k, 3, uh)
        M4[n] = (np.array(L), np.array(a), np.array(A))
    print('bones without a match', [g for g in names.values() if g in JF and g not in M4][:6])
    for v in body.data.vertices:
        for g in v.groups:
            q = M4.get(names[g.group])
            if q and g.weight > 0: acc[v.index] += g.weight * (q[0] @ (co[v.index] - q[1]) + q[2]); tot[v.index] += g.weight
    ok = tot > .3; new = np.where(ok[:, None], acc / np.maximum(tot, 1e-9)[:, None], 0); hdM = M4['head'] if 'head' in M4 else M4['neck_01']; on = lambda c: (c - hdM[1]) @ hdM[0].T + hdM[2]
    new[~ok] = on(co[~ok]); setco(body, new)
    for o in parts.values(): setco(o, on(coords(o)))
    for b, p in others:
        for o in [b, *p.values()]: setco(o, coords(o) * SC)
    joints = {**JM}; fingers = JM['hand']['fingers']; grips = {s: {k: Vector(v) for k, v in JM['grip_' + s].items()} for s in 'lr'}; JF = None

# ---- the kit: real panels cut round the body, then draped -----------------------------------------
import bmesh
base = coords(body); isbody = group(body, 'body') > .5
full = body.copy(); full.data = body.data.copy(); C.collection.objects.link(full); full.name = 'collider'
bm = bmesh.new(); bm.from_mesh(full.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not isbody[v.index]], context='VERTS'); bm.to_mesh(full.data); bm.free()
full.modifiers.new('c', 'COLLISION'); full.collision.thickness_outer = .003; full.collision.cloth_friction = 9
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
SH, EL = Vector(joints['upperarm_l']), Vector(joints['lowerarm_l']); AD = (EL - SH).normalized(); AL = (EL - SH).length
def armT(co): return (np.stack([np.abs(co[:, 0]), co[:, 1], co[:, 2]], 1) - np.array(SH)) @ np.array(AD) / AL
NK = joints['neck_01']; skinco = coords(full)
def tube(z0, z1, ease, sel, n=72, step=.02): # rings that wrap the body's outline and let it out
    zs = np.arange(z0, z1 + 1e-6, step); rings = []
    for z in zs:
        p = skinco[(np.abs(skinco[:, 2] - z) < .022) & sel(skinco)][:, :2]; c = np.array([(p[:, 0].min() + p[:, 0].max()) / 2, (p[:, 1].min() + p[:, 1].max()) / 2]); a = np.arange(n) / n * math.tau; d = np.stack([np.cos(a), np.sin(a)], 1)
        h = np.array([(p - c) @ q for q in d]).max(1); hs = np.array([h[i] for i in range(n)]) # support function of the outline
        r = np.array([min(hs[(i + k) % n] / max(.2, math.cos(k / n * math.tau)) for k in range(-12, 13)) for i in range(n)]) # its convex hull, as radii
        rings.append((c, d, r + ease(z), z))
    vs = [(*(c + d[i] * r[i]), z) for c, d, r, z in rings for i in range(n)]; m = len(rings)
    fs = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(m - 1) for i in range(n)] + [tuple(range(n))[::-1], tuple((m - 1) * n + i for i in range(n))]
    return vs, fs
def solid(name, tubes, region, puff, voxel): # fuse body and tubes, then remesh into even cloth
    o = full.copy(); o.data = full.data.copy(); o.name = name; C.collection.objects.link(o); o.modifiers.clear(); o.vertex_groups.clear(); o.data.materials.clear()
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not region(v.co)], context='VERTS')
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bm.normal_update()
    for v, q in [(v, v.co + v.normal * puff) for v in bm.verts]: v.co = q
    for vs, fs in tubes:
        nv = [bm.verts.new(v) for v in vs]
        for f in fs: bm.faces.new([nv[i] for i in f])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free(); active(o)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 16; apply_mods(o); return o
def cut(o, planes): # (point, outward normal, which vertices this scissor may touch)
    bm = bmesh.new(); bm.from_mesh(o.data)
    for p, n, where in planes:
        p, n = Vector(p), Vector(n).normalized(); near = [f for f in bm.faces if where(f.calc_center_median())]; g = list({v for f in near for v in f.verts}) + list({e for f in near for e in f.edges}) + near
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=p, plane_no=n, dist=1e-5); bmesh.ops.delete(bm, geom=[v for v in bm.verts if where(v.co) and (v.co - p).dot(n) > 1e-4], context='VERTS')
    bm.to_mesh(o.data); bm.free()
def drape(o, pin, frames, bend=.25, slack=0.): # slack: how much more cloth there is than body to cover, which is what makes folds
    vg = o.vertex_groups.new(name='pin'); co = coords(o)
    for i, w in enumerate(pin(co)):
        if w > .01: vg.add([i], float(min(1, w)), 'REPLACE')
    c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = 8; s.mass = .14; s.tension_stiffness = 30; s.compression_stiffness = 18; s.shear_stiffness = 8; s.bending_stiffness = bend; s.air_damping = 2; s.shrink_min = -slack
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; k = c.collision_settings; k.collision_quality = 3; k.distance_min = .003; k.use_self_collision = False; c.point_cache.frame_end = frames + 2
    for f in range(1, frames + 1): C.scene.frame_set(f)
    apply_mods(o); C.scene.frame_set(1)
def relax(o, limit=24, rounds=30): # opens folds pinched so tight that they would read as dark cracks; broad folds stay
    bm = bmesh.new(); bm.from_mesh(o.data); moved = 0
    for r in range(rounds):
        bm.normal_update(); hot = {}
        for e in bm.edges:
            if len(e.link_faces) == 2:
                w = min(1., max(0., (math.degrees(e.link_faces[0].normal.angle(e.link_faces[1].normal, 0.)) - limit) / 30))
                if w > 0:
                    for v in e.verts: hot[v] = max(hot.get(v, 0), w)
        for v in list(hot):
            for e in v.link_edges: q = e.other_vert(v); hot[q] = max(hot.get(q, 0), hot[v] * .5)
        new = {v: v.co.lerp(sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges), .55 * w) for v, w in hot.items() if v.link_edges and not v.is_boundary}
        for v, c in new.items(): v.co = c
        if r in (0, rounds - 1): print('RELAX', o.name, 'round', r, 'pinched points', len(hot))
    bm.to_mesh(o.data); bm.free()
def even(o, rounds=26, tight=.32): # irons out pleats thinner than a finger without shrinking the shirt
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); co = np.array([v.co[:] for v in bm.verts]); free = np.array([not v.is_boundary for v in bm.verts]); I, J = np.array([(e.verts[a].index, e.verts[1 - a].index) for e in bm.edges for a in (0, 1)]).T; n = np.maximum(np.bincount(I, minlength=len(co)), 1)[:, None]
    for r in range(rounds):
        for k in (.6, -.61): d = np.stack([np.bincount(I, co[J, a], len(co)) for a in range(3)], 1) / n - co; co += d * k * free[:, None]
    bm.free(); setco(o, co)
def hang(o, top=(1.27, 1.36), low=1.2): # from the widest part of the back and chest a shirt falls straight; it does not follow the waist in
    co = coords(o); cy = float(np.median(co[(co[:, 2] > 1.1) & (co[:, 2] < 1.3) & (np.abs(co[:, 0]) < .1), 1])); dy = co[:, 1] - cy; th = np.arctan2(dy, co[:, 0]); r = np.hypot(co[:, 0], dy); trunk = (np.abs(co[:, 0]) < .215); B = 48
    ref = trunk & (co[:, 2] > top[0]) & (co[:, 2] < top[1]) & (np.abs(co[:, 0]) < .19); b = ((th + math.pi) / (2 * math.pi) * B).astype(int) % B; R = np.array([np.percentile(r[ref & (b == i)], 70) if (ref & (b == i)).sum() > 3 else np.nan for i in range(B)])
    ok = ~np.isnan(R); R = np.interp(np.arange(B), np.where(ok)[0], R[ok], period=B); 
    for _ in range(4): R = (np.roll(R, 1) + R * 2 + np.roll(R, -1)) / 4
    want = np.interp((th + math.pi) / (2 * math.pi) * B - .5, np.arange(B), R, period=B) * (.93 + .03 * ss(1.2, .95, co[:, 2])); k = np.maximum(0, want - r) * ss(top[0] + .03, low, co[:, 2]) * trunk; k = np.minimum(k, .055)
    co[:, 0] += np.cos(th) * k; co[:, 1] += np.sin(th) * k; setco(o, co); print('HANG', o.name, 'let out, mm: mean', round(float(k[k > 0].mean() * 1000), 1), 'most', round(float(k.max() * 1000), 1))
def finish(o, bands): # turned edges: extrude each opening a little, so hems and the collar have body
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); lay = bm.verts.layers.float.new('edge')
    for kind, where, steps in bands:
        ring = [e for e in bm.edges if e.is_boundary and where((e.verts[0].co + e.verts[1].co) / 2)]
        for up, inw in steps:
            vs = {v for e in ring for v in e.verts}; dirs = {}
            for v in vs:
                inner = [e.other_vert(v).co for e in v.link_edges if not e.is_boundary]; d = (v.co - sum(inner, Vector()) / max(1, len(inner))) if inner else v.normal.copy(); t = [e.other_vert(v).co for e in v.link_edges if e.is_boundary]
                if len(t) == 2: a = (t[0] - t[1]).normalized(); d = d - a * d.dot(a)
                dirs[v] = (d.normalized(), v.normal.copy())
            nbr = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary and e.other_vert(v) in dirs] for v in vs}
            for _ in range(6): dirs = {v: ((dirs[v][0] * 2 + sum((dirs[w][0] for w in nbr[v]), Vector())).normalized(), (dirs[v][1] * 2 + sum((dirs[w][1] for w in nbr[v]), Vector())).normalized()) for v in vs}
            r = bmesh.ops.extrude_edge_only(bm, edges=ring); nv = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]; old = {tuple(round(c, 6) for c in v.co): v for v in vs}
            for v in nv: v[lay] = {'neck': 1., 'sleeve': 2., 'hem': 3.}[kind]
            for v in nv: d, nn = dirs[old[tuple(round(c, 6) for c in v.co)]]; v.co += d * up - nn * inw
            ring = [e for e in r['geom'] if isinstance(e, bmesh.types.BMEdge) and e.verts[0] in set(nv) and e.verts[1] in set(nv)]
            bm.normal_update()
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth = True
    print('GARMENT', o.name, len(o.data.vertices))
def largest(o): # drop loose scraps: keep only the biggest connected piece
    bm = bmesh.new(); bm.from_mesh(o.data); left = set(bm.verts); best = []
    while left:
        st = [left.pop()]; got = list(st)
        while st:
            for e in st.pop().link_edges:
                for w in e.verts:
                    if w in left: left.discard(w); st.append(w); got.append(w)
        best = max(best, got, key=len)
    keep = set(best); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context='VERTS'); bm.to_mesh(o.data); bm.free()
def tidy(o, near=.0045, rounds=6): # weld slivers left by the scissors and even out each edge
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.is_boundary or any(e.other_vert(v).is_boundary for e in v.link_edges)], dist=near)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-4)
    for _ in range(rounds):
        q = {v: sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary), Vector()) / 2 for v in bm.verts if v.is_boundary and sum(e.is_boundary for e in v.link_edges) == 2}
        for v, c in q.items(): v.co = v.co.lerp(c, .5)
    bm.to_mesh(o.data); bm.free()
if not W_:
    # shorts first, then the shirt falls over them
    leg = lambda s: (lambda p: (p[:, 0] * s > .004) & (np.abs(p[:, 0]) < .36) & (p[:, 2] < .84)); hip = lambda p: np.abs(p[:, 0]) < .26
    shorts = solid('shorts', [tube(.86, 1.06, lambda z: .009, hip)] + [tube(.54, .82, lambda z: .012 + .012 * float(ss(.84, .66, z)), leg(s)) for s in (1, -1)], lambda c: .52 < c.z < 1.09 and abs(c.x) < .36 and not (c.z > .8 and abs(c.x) > .3), .011, .0095)
    cut(shorts, [((0, 0, 1.03), (0, 0, 1), lambda c: True), ((0, 0, .66), (0, -.05, -1), lambda c: True)])
    largest(shorts); tidy(shorts)
    drape(shorts, lambda co: ss(.965, 1.0, co[:, 2]), 44, .6, .03)
    relax(shorts); even(shorts, 14); tidy(shorts, .003, 4)
    finish(shorts, [('hem', lambda c: c.z < .75, [(.0, .0022), (-.014, .0004)])])
    shorts.modifiers.new('c', 'COLLISION'); shorts.collision.thickness_outer = .003
    trunk = lambda p: (np.abs(p[:, 0]) < .19 + .05 * ss(1.0, .9, p[:, 2]))
    shirt = solid('shirt', [tube(.80, 1.30, lambda z: .021 + .006 * float(ss(1.2, .98, z)), trunk)], lambda c: c.z > .78 and c.z < NK[2] + .1 and (abs(c.x) < .2 or c.z > 1.0 and armT(np.array([c[:]]))[0] < 1.02), .0135, .0078)
    co = coords(shirt); t = armT(co) # let the sleeves out
    nn = np.array([v.normal[:] for v in shirt.data.vertices]); setco(shirt, co + nn * (-.0045 * ss(.25, .8, t) * (np.abs(co[:, 0]) > .22))[:, None])
    P = SH + AD * AL * .76; q = lambda s: Vector((P.x * s, P.y, P.z))
    cut(shirt, [((0, 0, .898), (0, 0, -1), lambda c: abs(c.x) < .3), (q(1), (AD.x, AD.y, AD.z), lambda c: c.x > .25), (q(-1), (-AD.x, AD.y, AD.z), lambda c: c.x < -.25)])
    def collar(o): # a crew neck lies in one plane: high on the nape, low at the pit of the throat
        n = Vector((0, -math.sin(math.radians(28)), math.cos(math.radians(28)))); cut(o, [((0, NK[1], NK[2] + .014), n, lambda c: abs(c.x) < .13 and c.z > 1.38)])
    collar(shirt)
    neck = lambda co: co[:, 2] - (NK[2] - .028) + (co[:, 1] - NK[1]) * -.5
    largest(shirt); tidy(shirt)
    drape(shirt, lambda co: np.maximum(ss(-.05, -.012, (co[:, 2] - (NK[2] + .014)) * .883 - (co[:, 1] - NK[1]) * .469) * (np.abs(co[:, 0]) < .13) * (co[:, 2] > 1.36), .75 * ss(1.455, 1.475, co[:, 2])), 60, 3., .02)
    relax(shirt); hang(shirt); even(shirt, 90); tidy(shirt, .003, 4)
    finish(shirt, [('neck', lambda c: c.z > 1.36 and abs(c.x) < .17, [(.002, -.0022), (.015, .001), (.002, .0025), (-.012, .001)]), ('sleeve', lambda c: abs(c.x) > .24 and c.z > 1.05, [(0, .0022), (-.013, .0004)]), ('hem', lambda c: c.z < .95, [(0, .0022), (-.014, .0004)])])
else:
    # a pleated skirt over close shorts, and a tank top with a scooped neck
    skin3 = coords(full); q_ = skin3[(np.abs(skin3[:, 0]) < .3)]
    def ring(z, n=72):
        p = skin3[(np.abs(skin3[:, 2] - z) < .022) & (np.abs(skin3[:, 0]) < .34)][:, :2]; c = np.array([0., (p[:, 1].min() + p[:, 1].max()) / 2]); a_ = np.arange(n) / n * math.tau; d = np.stack([np.cos(a_), np.sin(a_)], 1); hs = ((p - c) @ d.T).max(0)
        return c, np.array([min(hs[(i + k) % n] / max(.2, math.cos(k / n * math.tau)) for k in range(-12, 13)) for i in range(n)])
    shorts = solid('briefs', [], lambda c: .60 < c.z < 1.04 and abs(c.x) < .36 and not (c.z > .8 and abs(c.x) > .3), .0045, .0085); cut(shorts, [((0, 0, .985), (0, 0, 1), lambda c: True), ((0, 0, .775), (0, -.05, -1), lambda c: True)]); largest(shorts); tidy(shorts); finish(shorts, [('hem', lambda c: c.z < .85, [(.0, .0016), (-.01, .0004)])]); briefs = shorts
    top, low, rows, n, pl = 1.0, .685, 26, 288, 24; C0, R0 = zip(*[ring(z) for z in np.linspace(top, low, rows)]); R0 = np.array(R0); C0 = np.array(C0)
    for i in range(1, rows): R0[i] = np.maximum(R0[i], R0[i - 1] + (.0012 if i > 5 else 0)) # hangs from the hips, never pulls in under them
    for _ in range(5): R0[1:-1] = (R0[:-2] + R0[1:-1] * 2 + R0[2:]) / 4
    C0[:, 1] = np.polyval(np.polyfit(np.arange(rows), C0[:, 1], 2), np.arange(rows)); vs = []
    for i in range(rows):
        t = i / (rows - 1); r = np.interp(np.arange(n) / n * 72, np.arange(73), np.append(R0[i], R0[i][0])); a_ = np.arange(n) / n * math.tau; ph = (np.arange(n) / n * pl) % 1; tri = np.where(ph < .78, ph / .78, (1 - ph) / .22) - .5 # knife pleats: a long face and a quick fold back
        r = r + .0125 + .026 * t ** 1.3 + tri * (.017 * ss(.12, 1, t)); tw = a_ + .02 * t; vs += [(C0[i, 0] + math.cos(x) * y, C0[i, 1] + math.sin(x) * y, top + (low - top) * t + .004 * math.sin(3 * x) * t) for x, y in zip(tw, r)]
    me = bpy.data.meshes.new('skirt'); me.from_pydata(vs, [], [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)[::-1] for i in range(rows - 1) for j in range(n)]); shorts = bpy.data.objects.new('skirt', me); C.collection.objects.link(shorts); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if sum(p.normal.dot(p.center - Vector((0, 0, p.center.z))) for p in me.polygons) < 0: me.flip_normals()
    finish(shorts, [('hem', lambda c: c.z < .72, [(.0, .0014), (-.010, .0003)])])
    trunk = lambda p: np.abs(p[:, 0]) < .17 + .05 * ss(1.0, .9, p[:, 2])
    shirt = solid('shirt', [tube(.83, 1.27, lambda z: .009 - .006 * float(ss(1.09, 1.0, z)), trunk)], lambda c: c.z > .8 and (c.z < NK[2] + .015 or abs(c.x) > .085) and (abs(c.x) < .2 or c.z > 1.0 and armT(np.array([c[:]]))[0] < .6), .0075, .0095)
    cut(shirt, [((0, 0, .925), (0, 0, -1), lambda c: abs(c.x) < .3), ((.150, 0, 1.46), (1, 0, .20), lambda c: c.x > .05 and c.z > 1.325), ((-.150, 0, 1.46), (-1, 0, .20), lambda c: c.x < -.05 and c.z > 1.325)])
    bm = bmesh.new(); bm.from_mesh(shirt.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(v.co.x) > .165 and v.co.z > 1.30], context='VERTS'); bm.to_mesh(shirt.data); bm.free()
    def scoop(o, rx=.092, fy=.118, by=.085): # deeper in front than behind
        bm = bmesh.new(); bm.from_mesh(o.data); cy = NK[1] - .004; f = lambda c: math.hypot(c.x / rx, (c.y - cy) / (fy if c.y < cy else by))
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.co.z > 1.37 and f(v.co) < 1.05) or (v.co.z > 1.55 and abs(v.co.x) < .09)], context='VERTS')
        for v in bm.verts:
            if v.is_boundary and v.co.z > 1.36 and abs(v.co.x) < .1 and f(v.co) < 1.4: k = f(v.co); v.co.x /= k; v.co.y = cy + (v.co.y - cy) / k
        bm.to_mesh(o.data); bm.free()
    scoop(shirt); largest(shirt); tidy(shirt)
    drape(shirt, lambda co: np.maximum(.9 * ss(1.40, 1.45, co[:, 2]), np.maximum(.35 * ss(1.24, 1.32, co[:, 2]), .9 * ss(1.03, .985, co[:, 2]))), 44, 1.5, .012); relax(shirt); even(shirt, 14); tidy(shirt, .003, 4)
    finish(shirt, [('neck', lambda c: c.z > 1.33 and abs(c.x) < .115 and math.hypot(c.x / .1, (c.y - NK[1]) / .125) < 1.12, [(.001, -.0012), (.009, .0008), (-.008, .001)]), ('sleeve', lambda c: abs(c.x) > .115 and c.z > 1.2, [(.001, .0010), (.007, .0006), (-.007, .0012)]), ('hem', lambda c: c.z < .96, [(0, .0018), (-.012, .0004)])])

# ---- skinning ------------------------------------------------------------------------------------
BONES = ['pelvis', 'spine', 'chest', 'uaR', 'faR', 'uaL', 'faL', 'thR', 'shR', 'thL', 'shL', 'head', 'handR', 'handL', 'footR', 'footL', 'twR', 'twL'] + [f + i + h + S for S in 'RL' for f in FING for i in '123' for h in ('', 'h')] # 'h': a half-bent helper inside every knuckle
SRC = {'Root': 'pelvis', 'pelvis': 'pelvis', 'spine_01': 'spine', 'spine_02': 'spine', 'spine_03': 'chest', 'neck_01': 'neck', 'head': 'head'}
for s, S in (('l', 'L'), ('r', 'R')):
    SRC.update({f'clavicle_{s}': 'chest', f'upperarm_{s}': 'ua' + S, f'lowerarm_{s}': 'fa' + S, f'hand_{s}': 'hand' + S, f'thigh_{s}': 'th' + S, f'calf_{s}': 'sh' + S, f'foot_{s}': 'foot' + S, f'ball_{s}': 'foot' + S})
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        for i in '123': SRC[f'{f}_0{i}_{s}'] = f + i + S
def weights(o):
    W = np.zeros((len(o.data.vertices), len(BONES))); co = coords(o); names = {g.index: SRC.get(g.name) for g in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups:
            n = names.get(g.group)
            if not n: continue
            if n == 'neck': k = float(ss(NK[2] + .02, NK[2] + .1, co[v.index][2])); W[v.index, 2] += g.weight * (1 - k); W[v.index, 11] += g.weight * k
            else: W[v.index, BONES.index(n)] += g.weight
    for s, S in (('l', 'L'), ('r', 'R')): # the outer half of the forearm turns with the hand
        e, w = np.array(joints[f'lowerarm_{s}']), np.array(joints[f'hand_{s}']); d = w - e; u = np.clip((co - e) @ d / (d @ d), 0, 1); i, t = BONES.index('fa' + S), BONES.index('tw' + S); k = ss(.15, 1, u); W[:, t] = W[:, i] * k; W[:, i] *= 1 - k
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
WB = weights(body)
from mathutils.kdtree import KDTree
idx = np.where(isbody & (WB.sum(1) > .5))[0]; kd = KDTree(len(idx))
for i in idx: kd.insert(base[i], int(i))
kd.balance()
def borrow(o, only=None, k=10, soft=8): # nearest-skin weights, softened so cloth bridges the joints
    co = coords(o); W = np.zeros((len(co), len(BONES)))
    for i, p in enumerate(co):
        for _, j, d in kd.find_n(p, k): W[i] += WB[j] / (d + .012) ** 2
    if only: 
        m = np.array([b in only for b in BONES]); W[:, ~m] = 0
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    nb = [[] for _ in co]
    for e in o.data.edges: a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    for _ in range(soft): W = np.stack([W[i] * .5 + W[n].mean(0) * .5 if n else W[i] for i, n in enumerate(nb)])
    return W

# ---- export: one binary with a JSON header -----------------------------------------------------------
blob, head = bytearray(), {'bones': BONES, 'joints': joints, 'women': W_, 'meshes': {}}
flip = lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1).astype('<f4') # Blender (faces -y, z up) to the game (faces -z, y up)
def put(a): 
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, len(a.ravel())]
def export(name, o, W=None, keep=None, drop=None):
    me = o.data; me.calc_loop_triangles(); uvl = me.uv_layers.active.data if me.uv_layers else None; co = coords(o)
    no = np.array([n.vector[:] for n in me.vertex_normals]) if hasattr(me, 'vertex_normals') else np.array([v.normal[:] for v in me.vertices])
    at = me.attributes.get('edge'); trim = [a.value for a in at.data] if at else [0.] * len(me.vertices)
    seen, vs, uv, tri = {}, [], [], []
    for t in me.loop_triangles:
        if keep is not None and not all(keep[i] for i in t.vertices): continue
        if drop is not None and all(drop[i] for i in t.vertices): continue
        q = []
        for li in t.loops:
            vi = me.loops[li].vertex_index; u = tuple(round(c, 5) for c in uvl[li].uv) if uvl else (trim[vi], 0.); k = (vi, u)
            if k not in seen: seen[k] = len(vs); vs.append(vi); uv.append(u)
            q.append(seen[k])
        tri += [q[0], q[1], q[2]]
    vs = np.array(vs); P = flip(co[vs]); lo = P.min(0); sp = np.maximum(P.max(0) - lo, 1e-6)
    d = {'n': len(vs), 'lo': [float(x) for x in lo], 'span': [float(x) for x in sp], 'pos': put(np.round((P - lo) / sp * 65535).astype('<u2')), 'nor': put(np.round(np.clip(flip(no[vs]), -1, 1) * 32767).astype('<i2')), 'uv': put(np.array(uv, '<f4')), 'idx': put(np.array(tri, '<u2'))}
    if W is not None:
        w = W[vs]; top = np.argsort(-w, 1)[:, :4]; tw = np.take_along_axis(w, top, 1); tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9)
        q8 = np.round(tw * 255); q8[:, 0] += 255 - q8.sum(1); d['ji'] = put(top.astype('u1')); d['jw'] = put(q8.astype('u1'))
    head['meshes'][name] = d; print('EXPORT', name, len(vs), 'verts', len(tri) // 3, 'tris')
# skin under the kit is never seen: drop it so it can never poke through
t = armT(base); z = base[:, 2]; ax = np.abs(base[:, 0])
torso = (z > .9) & (z < NK[2] - .06 + (base[:, 1] - NK[1]) * .42) & ~((ax > .2) & (t > .22)); legs = (z <= .95) & (z > .77) & (ax < .33)
hands = np.abs(base[:, 0]) > .47
if W_: # skin is dropped only where cloth lies right over it, two rings in from every edge
    from mathutils.bvhtree import BVHTree
    def under(o, reach): dg = C.evaluated_depsgraph_get(); T = BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons]); return np.array([T.ray_cast(v.co + v.normal * -.004, v.normal, reach)[0] is not None for v in body.data.vertices])
    clear = (z > 1.36) & (np.hypot(base[:, 0] / .1, (base[:, 1] - NK[1]) / .128) < 1); cov = under(shirt, .045) | under(briefs, .03); nb_ = [[] for _ in cov]
    for e in body.data.edges: a_, b_ = e.vertices; nb_[a_].append(b_); nb_[b_].append(a_)
    for _ in range(2): cov = np.array([cov[i] and all(cov[j] for j in nb_[i]) for i in range(len(cov))])
    cov &= (np.abs(base[:, 0]) < .34) & ~clear; torso = cov & (z > .7); legs = cov & (z > .7)
    print('HIDDEN', int(cov.sum()))
shoeco = coords(parts['shoes']) if 'shoes' in parts else np.zeros((1, 3)); foot = z < min(.085, shoeco[:, 2].max() - .02)
WT = borrow(shirt, {'pelvis', 'spine', 'chest', 'uaR', 'uaL'} | (set() if W_ else {'thR', 'thL'}), 26)
if W_: k_ = ss(1.09, 1.0, coords(shirt)[:, 2])[:, None]; WT *= 1 - k_; WT[:, BONES.index('pelvis')] += k_[:, 0] # tucked in: the waist moves with the skirt
if W_: k_ = ss(1.36, 1.43, coords(shirt)[:, 2])[:, None]; WT = WT * (1 - k_) + borrow(shirt, None, 4, 2) * k_ # the straps ride on the shoulder exactly as the skin does
if not W_: # the tail follows a lifted thigh in front, so no knee comes through, but hangs from the hips behind
    c_ = coords(shirt); keep_ = .75 - .7 * ss(-.03, .05, c_[:, 1])
    for b_ in ('thR', 'thL'): i_ = BONES.index(b_); WT[:, BONES.index('pelvis')] += WT[:, i_] * (1 - keep_); WT[:, i_] *= keep_
export('shirt', shirt, WT, drop=coords(shirt)[:, 2] < .95 if W_ else None); sc = coords(shorts)
if not W_: export('shorts', shorts, borrow(shorts, {'pelvis', 'spine', 'thR', 'thL', 'shR', 'shL'}, 26), drop=sc[:, 2] > .955) # the shirt hides the waist
else:
    export('briefs', briefs, borrow(briefs, {'pelvis', 'spine', 'thR', 'thL'}, 14)); WS = np.zeros((len(sc), len(BONES))); I_ = BONES.index; r_ = ss(-.13, .13, sc[:, 0]); dn = ss(.985, .87, sc[:, 2]) * (.95 - .12 * ss(-.02, .1, sc[:, 1])) # the skirt hangs from the hips and is carried by both thighs, more by the nearer one
    WS[:, I_('pelvis')] = 1 - dn; WS[:, I_('thL')] = dn * r_; WS[:, I_('thR')] = dn * (1 - r_); export('shorts', shorts, WS)
def exparts(ps, tag):
    for k, o in ps.items():
        W = np.zeros((len(o.data.vertices), len(BONES))); co = coords(o)
        if k == 'shoes': W[:, BONES.index('footL')] = co[:, 0] > 0; W[:, BONES.index('footR')] = co[:, 0] <= 0
        elif k in ('hair_long', 'hair_ponytail', 'hair_bob', 'hair_braid'): q = ss(NK[2] - .1, NK[2] + .06, co[:, 2]); W[:, 11] = q; W[:, 2] = 1 - q
        else: W[:, 11] = 1
        export(k + tag, o, W)
if not W_: exparts(parts, '0')
shown = isbody & ~torso & ~(legs & ~hands) & ~foot
hd = ss(NK[2] - .01, NK[2] + .07, base[:, 2])[:, None] * (np.abs(base[:, 0]) < .2)[:, None]
hm = hd[:, 0] > 0; ED = body.data; tri_head = None
if not W_: export('head0', body, WB, shown & hm)
def fine_hands(): # a finer mesh from the wrist down, slimmer fingers, and knuckles that bend round instead of pinching
    o = body.copy(); o.data = body.data.copy(); C.collection.objects.link(o); active(o); bm = bmesh.new(); bm.from_mesh(o.data); tag = bm.verts.layers.int.new('keep'); bm.verts.ensure_lookup_table()
    for v in bm.verts: v[tag] = int(shown[v.index]) + int(shown[v.index] and not hm[v.index])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v[tag]], context='VERTS')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v[tag] == 1 for v in f.verts)], context='FACES') # the faces that join body and head stay with the body
    wr = abs(joints['hand_r'][0])
    ed = [e for e in bm.edges if all(abs(v.co.x) > wr - .01 for v in e.verts)]; bmesh.ops.subdivide_edges(bm, edges=ed, cuts=1, use_grid_fill=True, smooth=0)
    limb = lambda c: wr - .01 > abs(c.x) > .24 and c.z > .95 or abs(c.x) < .4 and .1 < c.z < .74 # rounder elbows, knees and calves
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if all(limb(v.co) for v in e.verts) and not e.is_boundary], cuts=1, use_grid_fill=True, smooth=.6)
    near = [v for v in bm.verts if abs(v.co.x) > wr]; bmesh.ops.smooth_vert(bm, verts=near, factor=.35, use_axis_x=True, use_axis_y=True, use_axis_z=True); bm.to_mesh(o.data); bm.free(); o.data.update()
    W = weights(o); co = coords(o); ix = BONES.index
    for S, sg in (('R', 1), ('L', -1)):
        for f in FING:
            J = np.array([(v[0] * sg, v[1], v[2]) for v in fingers[f]]); B = [ix(f + i + S) for i in '123']; Hf = [ix(f + i + 'h' + S) for i in '123']; tot = W[:, B].sum(1); on = np.where(tot > .02)[0]; p = co[on]; w = tot[on]
            seg = J[1:] - J[:-1]; ln = np.linalg.norm(seg, axis=1); d = seg / ln[:, None]
            full = w > .98; ax = J[3] - J[0]; ax /= np.linalg.norm(ax); t = (p - J[0]) @ ax; c = np.empty_like(p)
            best = np.full(len(p), 9.)
            for i in range(3): # nearest point on the bones
                u = np.clip(((p - J[i]) @ d[i]) / ln[i], 0 if i else -.3, 1); q = J[i] + np.outer(u * ln[i], d[i]); r = np.linalg.norm(p - q, axis=1); c[r < best] = q[r < best]; best = np.minimum(best, r)
            off = p - c; mid = np.stack([np.polyval(np.polyfit(t[full], off[full][:, k], 2), t) for k in range(3)], 1); mid -= np.outer(mid @ ax, ax); axis = c + mid; r0 = np.linalg.norm(p - axis, axis=1)
            k = (.80 if f != 'thumb' else .86) + .05 * ss(.7, 1., t / (t.max() + 1e-9)); k = 1 - (1 - k) * ss(.1, .95, w); tip = ss(.0, 1., t / t.max()); np_ = axis + (p - axis) * k[:, None] + np.outer(tip * w * (.004 if f != 'thumb' else .0), ax); co[on] = np_
            print('FINGER', f, S, 'r mm', (r0[full].mean() * 1000).round(1), '->', (np.linalg.norm(np_ - axis, axis=1)[full].mean() * 1000).round(1), 'off-centre mm', (np.linalg.norm(mid[full], axis=1).mean() * 1000).round(1))
            W[np.ix_(on, B + Hf)] = 0; b1 = np.minimum(w, 1.); left = w.copy()
            def cross(i, h): n = d[i - 1] + d[i]; n /= np.linalg.norm(n); return ss(-h, h, (p - J[i] - mid * 0) @ n)
            b2, b3 = cross(1, .0085), cross(2, .007); chain = [w * (1 - b2), w * b2 * (1 - b3), w * b3]
            def split(x): return np.clip(2 * x, 0, 1) - np.clip(2 * x - 1, 0, 1), np.clip(2 * x - 1, 0, 1) # half bone, then the next bone
            h2, n2 = split(b2); h3, n3 = split(b3); hand = ix('hand' + S); rest = 1 - W[on].sum(1); f1 = 1 - np.clip(2 * b2, 0, 1)
            h1, n1 = split(np.clip(w, 0, 1)); W[on, hand] += (w - (h1 + n1)) * (w < 1) # the knuckle itself: palm, half, finger
            tail = w >= .5; tot1 = h1 + n1
            W[on, Hf[0]] += h1 * (f1 + 0 * h2); body_ = tot1 - h1 * f1
            seq = np.stack([f1 * n1 / np.maximum(n1 + (1 - f1), 1e-9), h2, np.minimum(n2, 1 - np.clip(2 * b3, 0, 1)), h3, n3], 1); seq[:, 0] = f1 * n1; seq[:, 1:] *= 1; sm = seq.sum(1); seq = np.where(sm[:, None] > 1e-6, seq / np.maximum(sm, 1e-9)[:, None], np.array([1., 0, 0, 0, 0]))
            for j, bi in enumerate((B[0], Hf[1], B[1], Hf[2], B[2])): W[on, bi] += seq[:, j] * body_
    W = np.maximum(W, 0); setco(o, co); o.data.update()
    for pl in o.data.polygons: pl.use_smooth = True
    return o, W / np.maximum(W.sum(1, keepdims=True), 1e-9)
fo, fw = fine_hands(); export('body', fo, fw)
for n, (b, p) in enumerate(others): # the head changes, the athlete's body stays
    v = coords(b); nk = isbody & (np.abs(base[:, 2] - NK[2] - .035) < .03) & (np.abs(base[:, 0]) < .1); off = base[nk].mean(0) - v[nk].mean(0); v += off # sit every head on the same neck
    for o in p.values(): setco(o, coords(o) + off)
    setco(body, base + (v - base) * hd); body.data.update(); n += not W_; export(f'head{n}', body, WB, shown & hm); exparts(p, str(n))
setco(body, base)
hj = json.dumps(head).encode(); hj += b' ' * (-(len(hj) + 4) % 4)
raw = len(hj).to_bytes(4, 'little') + hj + bytes(blob); open(os.path.join(OUT, 'women.bin' if W_ else 'people.bin'), 'wb').write(raw); import gzip; open(os.path.join(OUT, 'women.dat' if W_ else 'people.dat'), 'wb').write(gzip.compress(raw, 9)); print('WROTE', len(blob) // 1024, 'KB')
bpy.data.objects.remove(full); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(PACK.rstrip('/')), 'women.blend' if W_ else 'people.blend'))
