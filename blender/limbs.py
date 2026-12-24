"""Draws the skin of arms and legs as if unrolled from round the bone: muscle, tendons, veins, creases, hair, freckles and a tan line.
Four strips, from the bottom: forearm, upper arm, thigh, calf. Across: once round the limb (0 front or thumb side, a quarter outer side or back of the hand, half the back). Up: from a little before the first joint to a little past the second.
limb_n.webp: slope round the limb (lower half) and along it (upper half), mid grey is flat. limb_c.webp: colour to multiply the skin with, 170 leaves it alone.
Usage: blender -b -P limbs.py -- <out folder>"""
import bpy, numpy as np, sys, os, math, subprocess, tempfile
OUT = sys.argv[-1]; T = tempfile.mkdtemp(); rng = np.random.default_rng(11); W, H, M = 1024, 512, .12
LEN = [.276, .268, .454, .456]; RAD = [.041, .052, .074, .052] # metres
P = np.arange(W) / W * 2 * np.pi; U = -M + (np.arange(H) + .5) / H * (1 + 2 * M); PH, UU = np.meshgrid(P, U); D = math.pi / 180
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
bump = lambda a, b, c, d, x: ss(a, b, x) * (1 - ss(c, d, x))
wrap = lambda a: (a + np.pi) % (2 * np.pi) - np.pi
def noise(fx, fy, seed, oct=3): # seamless round the limb
    r = np.random.default_rng(seed); out = np.zeros((H, W)); amp = 1.; tot = 0
    for o in range(oct):
        nx, ny = int(fx * 2 ** o), int(fy * 2 ** o) + 2; g = r.random((ny + 1, nx)); x = PH / (2 * np.pi) * nx; y = (UU + M) / (1 + 2 * M) * (ny - 1); i, j = np.floor(x).astype(int), np.floor(y).astype(int); a, b = x - i, y - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        out += amp * ((g[j, i % nx] * (1 - a) + g[j, (i + 1) % nx] * a) * (1 - b) + (g[j + 1, i % nx] * (1 - a) + g[j + 1, (i + 1) % nx] * a) * b); tot += amp; amp *= .5
    return out / tot - .5
class Strip:
    def __init__(s, k): s.k = k; s.L, s.R = LEN[k], RAD[k]; s.h = np.zeros((H, W)); s.c = np.ones((H, W, 3))
    def dist(s, pts): # metres to a curve given as (u, degrees), measured round the limb
        u, a = np.array(pts, float).T; return wrap(PH - np.interp(UU, u, a * D)) * s.R
    def cord(s, pts, w, h, a=.05, soft=2.): # a muscle belly, tendon or groove running along the limb
        u = [p[0] for p in pts]; s.h += h * np.exp(-np.abs(s.dist(pts) / w) ** soft) * bump(u[0], u[0] + a, u[-1] - a, u[-1], UU)
    def belly(s, u0, a0, lu, la, h, tilt=0.): # an oval swelling; lu, la half sizes in metres
        x = wrap(PH - a0 * D) * s.R; y = (UU - u0) * s.L; c, d = math.cos(tilt), math.sin(tilt); x, y = x * c + y * d, y * c - x * d; r = np.hypot(x / la, y / lu); s.h += h * np.exp(-(r / .85) ** 2.4)
    def line(s, pts, w, h, tint=None, seed=0, wander=.004): # a vein or a crease, drawn as a wandering stroke
        pts = np.array(pts, float); n = 240; t = np.linspace(0, len(pts) - 1, n); i = np.minimum(t.astype(int), len(pts) - 2); f = (t - i)[:, None]; p0, p1, p2, p3 = pts[np.maximum(i - 1, 0)], pts[i], pts[i + 1], pts[np.minimum(i + 2, len(pts) - 1)]; q = .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3) # one smooth curve
        r = np.random.default_rng(seed); wob = sum(np.sin(np.linspace(0, 2 * np.pi * k, n) + r.uniform(0, 6.3)) * r.uniform(.5, 1) / k ** .7 for k in (2, 3, 5, 8)) * wander * .6; q = np.stack([q[:, 0] * s.L, q[:, 1] * D * s.R + wob], 1); best = np.full((H, W), 9.); at = np.zeros((H, W)); y = UU * s.L
        for j in range(0, n):
            dx = wrap(PH - q[j, 1] / s.R) * s.R; d = np.hypot(dx, y - q[j, 0]); m = d < best; best[m] = d[m]; at[m] = j / n
        a = np.exp(-(best / w) ** 2) * bump(0, .12, .82, 1, at); s.h += h * a
        if tint is not None: s.c *= 1 - np.exp(-(best / (w * 1.25)) ** 2)[..., None] * bump(0, .12, .82, 1, at)[..., None] * (1 - np.array(tint))
    def patch(s, u0, a0, ru, ra, tint, k=1.): r = np.hypot((UU - u0) * s.L / ru, wrap(PH - a0 * D) * s.R / ra); s.c *= 1 - ((1 - ss(.2, 1.2, r + noise(9, 9, 40 + int(u0 * 9)) * .5)) * k)[..., None] * (1 - np.array(tint))
    def hair(s, n, where, lean, seed, dark=.42, long=(.007, .015)): # single hairs, laid down along the limb and to one side
        r = np.random.default_rng(seed); a = np.zeros((H * 2, W * 2)); px = (W * 2) / (2 * np.pi * s.R); py = (H * 2) / (s.L * (1 + 2 * M)); k = 0
        while k < n:
            u, ph = r.uniform(-.05, 1.05), r.uniform(-180, 180)
            if r.random() > where(u, ph): k += .25; continue
            k += 1; ln = r.uniform(*long); an = lean(ph) + r.normal(0, .3); cv = r.normal(0, .5); m = int(ln * px * 1.1) + 2; t = np.linspace(0, 1, m); g = an + cv * t; x = (ph * D % (2 * np.pi)) / (2 * np.pi) * W * 2 + np.cumsum(np.sin(g)) * ln / m * px; y = (u + M) / (1 + 2 * M) * H * 2 + np.cumsum(np.cos(g)) * ln / m * py
            ok = (y >= 0) & (y < H * 2 - 1); np.maximum.at(a, (y[ok].astype(int), x[ok].astype(int) % (W * 2)), r.uniform(.4, 1) * (1 - t[ok] ** 2 * .8))
        a = a.reshape(H, 2, W, 2).mean((1, 3)) * 2.1; s.c *= 1 - np.clip(a, 0, 1)[..., None] * (1 - dark * np.array([1., .86, .74]))
    def specks(s, n, seed, dense): # freckles and a few moles
        r = np.random.default_rng(seed)
        for _ in range(n):
            u, a = r.uniform(-.1, 1.1), r.uniform(-180, 180)
            if r.random() > dense(u, a): continue
            big = r.random() < .035; rad = r.uniform(.0011, .0017) if big else r.uniform(.0004, .0011); d = np.hypot((UU - u) * s.L, wrap(PH - a * D) * s.R); s.c *= 1 - (np.exp(-(d / rad) ** 2) * (.55 if big else r.uniform(.08, .26)))[..., None] * np.array([.75, .95, 1.])
    def done(s):
        s.h += .00022 * noise(60, 40, 3 + s.k, 2) + .0007 * noise(9, 7, 23 + s.k) # skin is never quite even
        s.c *= 1 + noise(14, 10, 5 + s.k, 4)[..., None] * np.array([.16, .24, .26]) + noise(70, 60, 9 + s.k, 2)[..., None] * np.array([.05, .08, .09])
        gx = (np.roll(s.h, -1, 1) - np.roll(s.h, 1, 1)) / (2 * 2 * np.pi * s.R / W); gy = np.gradient(s.h, s.L * (1 + 2 * M) / H, axis=0)
        def blur(a, n):
            for _ in range(n): a = (np.roll(a, 1, 1) + np.roll(a, -1, 1) + a * 2) / 4; b = np.pad(a, ((1, 1), (0, 0)), 'edge'); a = (b[:-2] + b[2:] + a * 2) / 4
            return a
        low = s.h - blur(blur(s.h, 60), 60); s.c *= (1 + np.clip(low / .0012, -1, .4) * .13)[..., None] # hollows are darker
        return gx, gy, s.c
VEIN = (.86, .945, .97); fore, up, thigh, calf = (Strip(k) for k in range(4))
s = fore
s.belly(.24, 38, .085, .020, .0030, -.12); s.belly(.30, -62, .085, .022, .0024, .10); s.belly(.26, 108, .080, .013, .0022, -.05); s.belly(.30, 150, .080, .012, .0016)
s.cord([(.02, 72), (.6, 78), (1., 84)], .0032, -.0015, .15); s.cord([(.03, 132), (.7, 122), (1., 112)], .0028, -.0012, .15); s.cord([(.02, 0), (.55, -18), (.95, -32)], .0040, -.0016, .15); s.cord([(-.05, 178), (.9, 168)], .0036, .0010, .15)
s.cord([(.58, -84), (1.1, -86)], .0021, .0016, .16); s.cord([(.60, -62), (1.1, -58)], .0024, .0014, .16); s.cord([(.66, 26), (1.1, 34)], .0022, .0012, .14); s.cord([(.7, 70), (1.1, 74)], .0018, .0009, .14); s.cord([(.7, 100), (1.1, 100)], .0018, .0009, .14)
s.belly(.95, 150, .010, .009, .0024) # the knob of the wrist
for i, (p, w, h) in enumerate([([(-.08, 22), (.18, 14), (.45, 30), (.72, 18), (1.05, 42)], .0017, .00090), ([(-.05, -44), (.2, -52), (.5, -40), (.75, -52)], .0014, .00060), ([(.36, 24), (.5, 52), (.68, 62), (1.06, 78)], .0014, .00075), ([(.68, 62), (.82, 92), (1.06, 112)], .0012, .00060), ([(.2, 14), (.33, -14), (.46, -40)], .0013, .00055), ([(.5, 100), (.68, 118), (.9, 104)], .0011, .00045)]): s.line(p, w, h, VEIN, i + 1, .0022)
for i, (u, a, b, h) in enumerate([(.012, -48, 46, .0010), (.045, -34, 40, .0006), (-.028, -40, 36, .0006), (.965, -140, -30, .0008), (.985, -145, -25, .0006)]): s.line([(u, a), (u + .01, (a + b) / 2), (u - .006, b)], .0011, -h, (.90, .82, .80), 20 + i, .0008)
s.patch(-.02, 180, .034, .034, (1.02, .86, .82)); s.patch(.0, 0, .02, .03, (1.0, .93, .90)); s.patch(.5, -88, .2, .045, (1.10, 1.09, 1.08))
s.hair(2200, lambda u, a: float(np.clip(math.cos((a - 112) * D) * 1.1 + .15, 0, 1) * np.clip((u + .02) * 5, 0, 1)), lambda a: .75, 1); s.specks(420, 2, lambda u, a: .35 + .6 * (math.cos((a - 90) * D) > 0))
s = up
s.belly(.56, -4, .088, .024, .0040); s.belly(.42, 168, .080, .022, .0030, .08); s.belly(.52, 124, .072, .017, .0028, -.10); s.belly(.14, 84, .090, .040, .0030); s.belly(.92, 58, .055, .013, .0020, -.2)
s.cord([(.22, 62), (.6, 66), (.95, 48)], .0042, -.0022, .15); s.cord([(.2, -76), (.95, -84)], .0045, -.0020, .15); s.line([(.10, 38), (.32, 58), (.47, 84), (.32, 112), (.10, 138)], .0042, -.0020, None, 3, .001); s.cord([(.7, 150), (1.05, 176)], .008, -.0014, .12); s.cord([(.82, -6), (1.03, -8)], .0036, .0016, .08)
s.line([(.12, 48), (.4, 46), (.72, 34), (1.06, 18)], .0016, .00080, VEIN, 4, .0025); s.line([(.5, -70), (.8, -60), (1.06, -46)], .0014, .00050, VEIN, 5, .0025)
for i, (u, a, b, h) in enumerate([(1.0, -46, 46, .0010), (.965, -36, 40, .0006)]): s.line([(u, a), (u + .008, 0), (u, b)], .0012, -h, (.90, .82, .80), 30 + i, .0008)
for i in range(6): s.line([(.955 + i * .018, 158 - i), (.95 + i * .018, 180), (.955 + i * .018, 203 + i)], .0010, -.0007, (.9, .82, .8), 50 + i, .001) # wrinkles on the point of the elbow
s.patch(1.0, 180, .034, .034, (1.02, .85, .81)); tan = ss(.40, .60, UU + noise(7, 4, 77) * .05); s.c *= (1.13 - .13 * tan)[..., None] * np.stack([1 + 0 * tan, 1 + .02 * (1 - tan), 1 + .05 * (1 - tan)], 2)
s.hair(420, lambda u, a: float(np.clip(math.cos((a - 100) * D), 0, 1) * np.clip((u - .45) * 2, 0, 1)), lambda a: .5, 3, .6, (.004, .009)); s.specks(420, 4, lambda u, a: .3 + .7 * (math.cos((a - 100) * D) > 0))
s = thigh
s.belly(.48, 2, .165, .024, .0042); s.belly(.52, 58, .160, .030, .0040, -.06); s.belly(.80, -44, .068, .025, .0062, .22); s.belly(.50, 150, .150, .026, .0032); s.belly(.50, -152, .150, .026, .0032)
s.cord([(.2, 30), (.8, 26), (.98, 14)], .0065, -.0026, .2); s.cord([(.3, -22), (.78, -18), (.95, -10)], .0060, -.0026, .15); s.cord([(.2, 98), (1.0, 92)], .0085, -.0030, .2); s.cord([(.74, 128), (1.1, 118)], .0050, .0032, .1); s.cord([(.74, -140), (1.1, -126)], .0050, .0030, .1); s.cord([(.3, 180), (.95, 180)], .009, -.0022, .2)
s.belly(1.0, 0, .026, .024, .0050); s.belly(.945, -34, .018, .010, -.0026); s.belly(.945, 34, .018, .010, -.0026) # the kneecap and the hollows beside it
s.line([(.4, -70), (.62, -84), (.85, -96), (1.05, -100)], .0017, .00050, VEIN, 6, .004)
for i in range(5): s.line([(.945 + i * .013, -26 + i * 2), (.94 + i * .013, 0), (.946 + i * .013, 27 - i * 2)], .0012, -.0006, (.93, .87, .85), 60 + i, .0012)
s.patch(.985, 0, .036, .036, (1.0, .88, .84)); s.hair(1500, lambda u, a: float(np.clip(u * 1.3 - .25, 0, 1) * (.75 - .35 * abs(a) / 180)), lambda a: .35, 5, .5, (.007, .014)); s.specks(260, 6, lambda u, a: .6)
s = calf
s.belly(.27, 150, .100, .030, .0058, .05); s.belly(.30, -146, .110, .031, .0062, -.05); s.belly(.30, 24, .120, .012, .0030); s.belly(.36, 72, .130, .011, .0024); s.belly(.60, 112, .080, .012, .0020)
s.cord([(.05, 180), (.5, 180)], .0065, -.0034, .15); s.cord([(.12, 0), (.95, -6)], .0050, .0016, .15); s.cord([(.12, 48), (.85, 46)], .0042, -.0020, .2); s.cord([(.16, 94), (.8, 100)], .0048, -.0026, .2); s.cord([(.62, 180), (1.1, 180)], .0062, .0040, .15); s.cord([(.12, -52), (.9, -44)], .0060, -.0018, .2)
s.line([(.44, 128), (.50, 150), (.47, 178), (.54, 208), (.47, 238)], .0060, -.0024, None, 7, .001) # where the calf muscle ends
s.belly(.055, 0, .016, .012, .0034)
for i, (p, h) in enumerate([([(.0, -92), (.25, -100), (.5, -84), (.75, -62), (1.05, -40)], .00070), ([(.32, -98), (.44, -122), (.6, -132)], .00055), ([(.4, 60), (.6, 48), (.85, 30)], .00045)]): s.line(p, .0017, h, VEIN, 70 + i, .0035)
s.patch(.0, 0, .03, .034, (1.0, .89, .85)); s.hair(2100, lambda u, a: float(np.clip(u * 6, 0, 1) * np.clip(1.4 - u, 0, 1) * (.95 - .5 * abs(a) / 180)), lambda a: .3, 7, .46, (.007, .015)); s.specks(260, 8, lambda u, a: .6)
G = [x.done() for x in (fore, up, thigh, calf)]
def save(a, name, q):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; px = np.ones((h, w, 4), 'f4'); px[..., :3] = np.clip(a if a.ndim == 3 else a[..., None], 0, 1); im.pixels.foreach_set(px.ravel()); p = os.path.join(T, name + '.png'); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-sharp_yuv', p, '-o', os.path.join(OUT, name + '.webp')], check=True); print(name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')
half = lambda a: a.reshape(H // 2, 2, W).mean(1)
print('slopes', [np.percentile(np.abs(g[0]), 99).round(2) for g in G], [np.percentile(np.abs(g[1]), 99).round(2) for g in G])
save(.5 + np.concatenate([half(g[0]) for g in G] + [half(g[1]) for g in G]) / 1.6, 'limb_n', 92); save(np.concatenate([g[2] for g in G]) * 170 / 255, 'limb_c', 86)
