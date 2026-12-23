"""Models small tiles of real material (clay grit, grass, painted acrylic, knitted jersey, woven shorts, skin) and renders each
straight down in Cycles as three maps: colour, surface slope, and how much sky every point sees.
Packed for the game as <name>_n.webp (RG slope, B sky light) and <name>_c.webp (colour around mid grey).
Usage: blender -b -P surfaces.py -- <out folder> <name>"""
import bpy, numpy as np, sys, os, math, subprocess, tempfile
OUT, NAME = sys.argv[-2:]; os.makedirs(OUT, exist_ok=True); T = tempfile.mkdtemp(); rng = np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
def noise(n, lo, hi, p=1.0, seed=1, sx=1, sy=1): # seamless noise with features between two sizes (cycles per tile)
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((n, n))); fy, fx = np.meshgrid(np.fft.fftfreq(n, 1 / n), np.fft.fftfreq(n, 1 / n), indexing='ij'); k = np.hypot(fx * sx, fy * sy); f *= np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1) ** p, 0); a = np.real(np.fft.ifft2(f)); return a / a.std()
def mesh(name, v, f, col):
    m = bpy.data.meshes.new(name); m.vertices.add(len(v)); m.vertices.foreach_set('co', v.astype('f4').ravel()); k = f.shape[1]
    m.loops.add(f.size); m.loops.foreach_set('vertex_index', f.astype('i4').ravel()); m.polygons.add(len(f)); m.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype='i4')); m.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); m.update()
    a = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([col, np.ones((len(v), 1))], 1).astype('f4').ravel()); m.materials.append(mat); o = bpy.data.objects.new(name, m); S.collection.objects.link(o); return o
def ground(h, size, col, over=.12): # height field, repeated a little past the edge so light at the border is right
    n = h.shape[0]; e = int(n * over); i = np.arange(-e, n + e + 1); x = i / n * size; X, Y = np.meshgrid(x, x); H = h[np.ix_(i % n, i % n)]; C = col[np.ix_(i % n, i % n)]; m = len(i)
    a = np.arange(m * m).reshape(m, m); return mesh('ground', np.stack([X, Y, H], 2).reshape(-1, 3), np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, 1:], a[1:, :-1]], 2).reshape(-1, 4), C.reshape(-1, 3))
def scatter(base, faces, pos, rot, scale, col, size, r): # many copies of one shape, wrapped round the tile edge
    keep = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            q = pos + np.array([dx * size, dy * size, 0]); k = (q[:, 0] > -r) & (q[:, 0] < size + r) & (q[:, 1] > -r) & (q[:, 1] < size + r); keep.append((q[k], np.where(k)[0]))
    P = np.concatenate([k[0] for k in keep]); I = np.concatenate([k[1] for k in keep]); v = np.einsum('nij,nvj->nvi', rot[I], base[I] * scale[I][:, None, :]) + P[:, None, :]; nv = base.shape[1]
    f = (faces[None] + np.arange(len(P))[:, None, None] * nv).reshape(-1, faces.shape[1]); return mesh('bits', v.reshape(-1, 3), f, np.repeat(col[I], nv, 0) if col.ndim == 2 else col[I].reshape(-1, 3))
def euler(a, b, c):
    ca, sa, cb, sb, cc, sc = np.cos(a), np.sin(a), np.cos(b), np.sin(b), np.cos(c), np.sin(c); z = np.zeros_like(a); o = z + 1
    Z = np.stack([np.stack([ca, -sa, z], 1), np.stack([sa, ca, z], 1), np.stack([z, z, o], 1)], 1); X = np.stack([np.stack([o, z, z], 1), np.stack([z, cb, -sb], 1), np.stack([z, sb, cb], 1)], 1); W = np.stack([np.stack([cc, -sc, z], 1), np.stack([sc, cc, z], 1), np.stack([z, z, o], 1)], 1); return Z @ X @ W
def ico():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1); o = bpy.context.object; m = o.data; v = np.array([p.co[:] for p in m.vertices]); f = np.array([p.vertices[:] for p in m.polygons]); bpy.data.objects.remove(o); return v, f
mat = bpy.data.materials.new('m'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); out = nt.nodes.new('ShaderNodeOutputMaterial'); em = nt.nodes.new('ShaderNodeEmission'); at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'col'; geo = nt.nodes.new('ShaderNodeNewGeometry')
ma = nt.nodes.new('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = ma.inputs[2].default_value = (.5, .5, .5); nt.links.new(geo.outputs['Normal'], ma.inputs[0]); ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 16
def shot(size, res, kind, spp, reach=0):
    nt.links.new({'n': ma.outputs[0], 'c': at.outputs[0], 'a': ao.outputs['AO']}[kind], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0]); ao.inputs['Distance'].default_value = reach or size
    if not S.camera: c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; o = bpy.data.objects.new('c', c); S.collection.objects.link(o); S.camera = o
    S.camera.data.ortho_scale = size; S.camera.location = (size / 2, size / 2, size); S.camera.data.clip_end = 100; S.camera.data.clip_start = size * .001
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = spp; S.cycles.use_denoising = False; S.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; S.render.resolution_x = S.render.resolution_y = res; S.render.resolution_percentage = 100; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '32'; S.render.filepath = os.path.join(T, kind + '.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(S.render.filepath); im.colorspace_settings.name = 'Non-Color'; a = np.empty(res * res * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(res, res, 4)[..., :3]
def save(a, name, q):
    h = a.shape[0]; im = bpy.data.images.new(name, h, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((h, h, 1))], 2).astype('f4').ravel()); p = os.path.join(T, name + '.png'); im.filepath_raw = p; im.file_format = 'PNG'; im.save(); subprocess.run(['cwebp', '-quiet', '-q', str(q), '-sharp_yuv', p, '-o', os.path.join(OUT, name + '.webp')], check=True)
def bake(size, res=1024, reach=.02, color=True, gain=1., spp=24):
    n = shot(size, res, 'n', spp); a = shot(size, res, 'a', spp * 2, reach).mean(2); x = (n[..., :2] - .5) * gain + .5; print('SLOPE', np.abs(x - .5).mean() * 2, 'SKY', a.mean(), a.std())
    save(np.dstack([x, a]), NAME + '_n', 88)
    if color: c = shot(size, res, 'c', spp); m = c.reshape(-1, 3).mean(0); print('MEAN', m); save(c / m * .5, NAME + '_c', 86)

if NAME == 'clay': # brushed brick dust over a rolled base: ripples from the drag net, loose crushed grains on top
    size = .6; n = 900; h = noise(n, 2, 26, 1.3, 1) * .0009 + noise(n, 20, 200, .7, 2) * .00042 + noise(n, 14, 90, .7, 3, 1, 7) * .00034
    tone = 1 + .055 * noise(n, 2, 30, 1., 4) + .05 * noise(n, 60, 440, .2, 5); warm = .03 * noise(n, 3, 40, 1, 6); ground(h, size, np.clip(np.stack([.5 * tone + warm * .2, .5 * tone - warm * .2, .5 * tone - warm * .35], 2), .1, .95))
    v, f = ico(); N = 52000; r = .00042 * np.exp(rng.standard_normal(N) * .5); r = np.minimum(r, .0021); dens = noise(n, 3, 18, 1.2, 9); x = rng.random((N * 3, 2)) * size; ix = (x / size * n).astype(int) % n; x = x[rng.random(N * 3) < .33 * np.clip(1 + .6 * dens[ix[:, 1], ix[:, 0]], .15, 2)][:N]; N = len(x); r = r[:N]; ix = (x / size * n).astype(int) % n
    base = v[None] * (1 + .5 * (rng.random((N, len(v), 1)) - .5)); t = np.exp(rng.standard_normal(N) * .2); c = np.stack([.52 * t, .5 * t * (1 + .1 * rng.standard_normal(N)), .49 * t * (1 + .14 * rng.standard_normal(N))], 1); pale = rng.random(N) < .05; c[pale] *= [1.35, 1.6, 1.8]; dark = rng.random(N) < .08; c[dark] *= .6
    scatter(base, f, np.column_stack([x, h[ix[:, 1], ix[:, 0]] + r * .25]), euler(*(rng.random((3, N)) * 6.28)), np.column_stack([r, r * (.7 + .5 * rng.random(N)), r * .75]), np.clip(c, .05, 1), size, .004); bake(size, reach=.005)
if NAME == 'hard': # sand mixed into acrylic paint, squeegeed on in one direction
    size = .3; n = 1000; h = noise(n, 2, 14, 1.2, 1) * .00012 + noise(n, 40, 300, .3, 2) * .00008 + noise(n, 30, 200, .4, 3, 1, 5) * .00005; tone = 1 + .03 * noise(n, 2, 20, 1, 4) + .025 * noise(n, 60, 400, .2, 5); ground(h, size, np.repeat(.5 * tone[..., None], 3, 2))
    v, f = ico(); N = 60000; r = .00034 * np.exp(rng.standard_normal(N) * .38); x = rng.random((N, 2)) * size; ix = (x / size * n).astype(int) % n; base = v[None] * (1 + .4 * (rng.random((N, len(v), 1)) - .5)); t = .5 * (1.06 + .08 * rng.standard_normal(N)); scatter(base, f, np.column_stack([x, h[ix[:, 1], ix[:, 0]] - r * .25]), euler(*(rng.random((3, N)) * 6.28)), np.column_stack([r, r, r * .8]), np.repeat(t[:, None], 3, 1), size, .003); bake(size, reach=.003)
if NAME == 'grass': # perennial ryegrass cut at 8 mm, leaves lying over each other in the direction of the mower
    size = .36; n = 300; ground(noise(n, 2, 30, 1.2, 1) * .0008, size, np.stack([.22 + 0 * noise(n, 2, 9), .17 + .02 * noise(n, 6, 90, .4, 2), .09 + 0 * noise(n, 2, 9)], 2)); N = 46000; seg = 5; u = np.linspace(0, 1, seg); L = .02 + .012 * rng.random(N); w = .0011 + .0006 * rng.random(N); lean = .75 + .5 * rng.random(N); az = rng.standard_normal(N) * 1.15 + math.pi / 2; wild = rng.random(N) < .3; az[wild] = rng.random(wild.sum()) * 6.28
    a = u[None] * lean[:, None]; y = np.cumsum(np.column_stack([np.zeros(N), np.sin(a[:, 1:])]), 1) * L[:, None] / (seg - 1); z = np.minimum(np.cumsum(np.column_stack([np.zeros(N), np.cos(a[:, 1:])]), 1) * L[:, None] / (seg - 1), .0085 + .003 * rng.random(N)[:, None]); wd = w[:, None] * (1 - u[None] ** 3 * .75); k = np.zeros((N, seg * 3, 3)); k[:, 0::3] = np.stack([-wd, y, z + wd * .35], 2); k[:, 1::3] = np.stack([0 * wd, y, z - wd * .1], 2); k[:, 2::3] = np.stack([wd, y, z + wd * .35], 2)
    f = np.array([[i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3] for i in range(seg - 1) for j in range(2)]); hue = rng.standard_normal(N); t = np.exp(rng.standard_normal(N) * .2); c = np.stack([.30 * t * (1 + .14 * hue), .47 * t, .13 * t * (1 - .1 * hue)], 1); dry = rng.random(N) < .07; c[dry] = np.stack([.62 * t[dry], .55 * t[dry], .27 * t[dry]], 1); C = np.repeat(c[:, None], seg * 3, 1) * (.45 + .65 * np.repeat(u, 3))[None, :, None]; C[:, 1::3] *= 1.16; tip = np.repeat(u, 3) > .9; C[:, tip] = C[:, tip] * .75 + np.array([.5, .46, .25]) * .25
    scatter(k, f, np.column_stack([rng.random((N, 2)) * size, np.zeros(N)]), euler(az - math.pi / 2, 0 * az, 0 * az), np.ones((N, 3)), np.clip(C, 0, 1), size, .035); bake(size, reach=.008)
def yarn(paths, r, col, size, sides=8): # round threads swept along curves
    V, F, C = [], [], []; b = 0; th = np.arange(sides) / sides * math.tau
    for p, c in paths:
        t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); up = np.array([0, 0, 1.]); s = np.cross(t, up); s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-9; q = np.cross(s, t); m = len(p); rr = r * (1 + .1 * np.sin(np.arange(m) * 1.9))[:, None, None]; v = p[:, None] + rr * (np.cos(th)[None, :, None] * s[:, None] + np.sin(th)[None, :, None] * q[:, None]); V.append(v.reshape(-1, 3)); i = np.arange(m - 1)[:, None] * sides + np.arange(sides)[None]; j = np.arange(m - 1)[:, None] * sides + (np.arange(sides)[None] + 1) % sides; F.append(np.stack([i, j, j + sides, i + sides], 2).reshape(-1, 4) + b); b += m * sides; C.append(np.full((m * sides, 3), c))
    mesh('yarn', np.concatenate(V), np.concatenate(F), np.concatenate(C))
if NAME == 'knit': # performance pique: jersey loops with an open tuck stitch every other course
    n = 14; size = 1.; g = size / n; paths = []; t = np.linspace(0, 1, 26)
    for row in range(-2, n + 2):
        p = []
        for c in range(-2, n + 2):
            a = t[:-1] * math.tau; tuck = ((row + c) % 2) * .28; x = (c + t[:-1] - .26 * np.sin(2 * a)) * g; y = (row + (.62 + tuck * .3) * (1 - np.cos(a))) * g; z = (.13 * np.cos(2 * a) + .05 * tuck) * g; p.append(np.stack([x, y, z], 1))
        paths.append((np.concatenate(p), .5 * (1 + .04 * rng.standard_normal())))
    yarn(paths, g * .185, None, size); mesh('back', np.array([[-1, -1, -.3 * g], [2, -1, -.3 * g], [2, 2, -.3 * g], [-1, 2, -.3 * g]]), np.array([[0, 1, 2, 3]]), np.full((4, 3), .2)); bake(size, 512, g * 1.2, False)
if NAME == 'weave': # fine ripstop for the shorts
    n = 24; size = 1.; g = size / n; paths = []; s = np.arange(-2 * 8, (n + 2) * 8 + 1) / 8
    for i in range(-1, n + 1):
        fat = 1.0; z = np.cos(math.pi * (s + .5 + i)) * .24 * g
        paths.append((np.stack([s * g, np.full_like(s, (i + .5) * g), z], 1), .5)); paths.append((np.stack([np.full_like(s, (i + .5) * g), s * g, -z], 1), .46))
    yarn(paths, g * .36, None, size); bake(size, 512, g, False)
if NAME == 'skin': # pores, the fine diamond lines between them, and short soft hair shadows
    size = .05; n = 1000; N = 620; p = rng.random((N, 2)); 
    for _ in range(14): # relax to an even spread
        d = p[:, None] - p[None]; d -= np.round(d); q = (d ** 2).sum(2) + np.eye(N); p = (p + (d / (q ** 1.5)[..., None]).sum(1) * 2.2e-6) % 1
    Y, X = np.mgrid[0:n, 0:n] / n; d1 = np.full((n, n), 9.); d2 = np.full((n, n), 9.)
    for a, b in p:
        dx = X - a; dy = (Y - b); dx -= np.round(dx); dy -= np.round(dy); q = np.hypot(dx * .9, dy * 1.1); d2 = np.where(q < d1, d1, np.minimum(d2, q)); d1 = np.minimum(d1, q)
    s = 1 / math.sqrt(N); line = np.exp(-((d2 - d1) / (s * .13)) ** 2); pore = np.exp(-(d1 / (s * .15)) ** 2); h = -line * .00005 - pore * .00011 + noise(n, 3, 40, 1, 3) * .000035 + noise(n, 40, 260, .4, 4) * .000008; ground(h, size, np.full((n, n, 3), .5)); bake(size, 512, .0012, False, 2.2)
if NAME == 'concrete': # cast concrete: trowel marks, sand, air holes and hairline cracks, for the stands
    size = 1.6; n = 1024; h = noise(n, 2, 20, 1.4, 1) * .0009 + noise(n, 40, 420, .4, 2) * .00022 + noise(n, 8, 60, .9, 3, 1, 5) * .0004; Y, X = np.mgrid[0:n, 0:n] / n; hole = np.zeros((n, n))
    for a, b, r in np.column_stack([rng.random((260, 2)), .0012 + .0035 * rng.random(260) ** 3]): i0, j0 = int(b * n), int(a * n); k = int(r * n * 1.6) + 2; yy, xx = np.mgrid[-k:k + 1, -k:k + 1]; hole[(i0 + yy) % n, (j0 + xx) % n] = np.maximum(hole[(i0 + yy) % n, (j0 + xx) % n], np.clip(1.2 - np.hypot(xx, yy) / (r * n), 0, 1))
    ridge = np.abs(noise(n, 2, 14, 1.3, 11)); crack = np.exp(-(ridge / .012) ** 2) * (noise(n, 1, 5, 1, 12) > .7); h = h - hole * .003 - crack * .0014; stain = noise(n, 1, 8, 1.4, 4) * .055 + noise(n, 3, 40, .9, 5, 1, .2) * .04 + noise(n, 90, 450, .1, 6) * .045; t = np.clip(.5 * (1 + stain) * (1 - .45 * hole) * (1 - .4 * crack), .08, .9); ground(h, size, np.stack([t * 1.02, t, t * .97], 2)); bake(size, reach=.012)
if NAME == 'terry': # towelling loops for headbands and wristbands
    n = 15; size = 1.; g = size / n; paths = []; t = np.linspace(0, 1, 9)[:, None]
    for i in range(n * n):
        x, y = (i % n + .5 + .5 * ((i // n) % 2)) * g, (i // n + .5) * g; x += rng.normal() * g * .14; y += rng.normal() * g * .14; a = rng.random() * 6.28; b = rng.random() * 6.28; hh = g * (1.0 + .5 * rng.random()); w = g * (.34 + .16 * rng.random()); lean = g * .55 * rng.random(); c = .5 * (1 + .05 * rng.standard_normal())
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if -.1 < x + dx < 1.1 and -.1 < y + dy < 1.1: q = t * math.pi; paths.append((np.column_stack([x + dx - np.cos(q) * w * math.cos(a) + np.sin(q) * lean * math.cos(b), y + dy - np.cos(q) * w * math.sin(a) + np.sin(q) * lean * math.sin(b), np.sin(q) * hh]), c))
    yarn(paths, g * .15, None, size); mesh('back', np.array([[-1, -1, 0], [2, -1, 0], [2, 2, 0], [-1, 2, 0.]]), np.array([[0, 1, 2, 3]]), np.full((4, 3), .3)); bake(size, 512, g, False)
if NAME == 'felt': # tennis ball nap: short curled fibres raised off a woven back
    size = .02; N = 9000; seg = 7; paths = []; t = np.linspace(0, 1, seg); hgt = .0011
    for i in range(N):
        x, y = rng.random(2) * size; a, b = rng.random(2) * 6.28; L = .0014 + .0016 * rng.random(); p = np.column_stack([x + np.cos(a + b * .4 * t) * L * t, y + np.sin(a + b * .4 * t) * L * t, np.sin(t * math.pi * (.5 + .4 * rng.random())) * hgt * (.4 + .8 * rng.random())]); c = np.clip(.5 * (1 + .13 * rng.standard_normal()), .2, .9)
        for dx in (-size, 0, size):
            for dy in (-size, 0, size):
                q = p + [dx, dy, 0]
                if (q[:, :2].max(0) > -.001).all() and (q[:, :2].min(0) < size + .001).all(): paths.append((q, c))
    yarn(paths, .000035, None, size, 4); mesh('back', np.array([[-size, -size, 0], [2 * size, -size, 0], [2 * size, 2 * size, 0], [-size, 2 * size, 0.]]), np.array([[0, 1, 2, 3]]), np.full((4, 3), .3)); bake(size, 512, .0008)
