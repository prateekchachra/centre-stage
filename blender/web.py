# Turns the CC0 MakeHuman pictures into small web textures. Usage: blender -b -P web.py -- <pack folder> <out folder>
# Hair and shoes become neutral detail maps so any colour can be applied in the game; every logo on the shoe photo is painted out.
import bpy, numpy as np, os, sys, glob, subprocess, tempfile
PACK, OUT = sys.argv[-2:]; os.makedirs(OUT, exist_ok=True); T = tempfile.mkdtemp()
def load(p, size=None):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'
    if size and im.size[0] != size: im.scale(size, size)
    w, h = im.size; a = np.empty(w * h * 4, 'f4'); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[::-1].copy() # row 0 on top
def save(a, name, q=84):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(np.clip(a[::-1], 0, 1).astype('f4').ravel()); p = os.path.join(T, name + '.png'); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-alpha_q', '90', '-exact', p, '-o', os.path.join(OUT, name + '.webp')], check=True)
def blur(a, r):
    for ax in (0, 1):
        for _ in range(2):
            p = np.concatenate([np.repeat(a.take([0], ax), r + 1, ax), a, np.repeat(a.take([-1], ax), r, ax)], ax).cumsum(ax, dtype='f8'); n = a.shape[ax]; a = (p.take(np.arange(2 * r + 1, n + 2 * r + 1), ax) - p.take(np.arange(0, n), ax)) / (2 * r + 1)
    return a
lum = lambda a: a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
first = lambda d: [p for p in sorted(glob.glob(os.path.join(PACK, d, '*.png'))) if 'normal' not in p][0]
for i, n in enumerate(['young_caucasian_male', 'young_african_male', 'young_asian_male', 'young_caucasian_female', 'old_caucasian_male', None, 'young_african_female', 'young_asian_female', 'young_caucasian_female2']):
    if not n: continue # the first woman shares skin 3
    a = load(first('skins/' + n), 2048); a[..., 3] = 1; save(a, f'skin{i}', 82)
for k, n in dict(short='short02', crop='short04', curly='afro01', long='long01', ponytail='ponytail01', bob='bob01', braid='braid01').items():
    a = load(first('hair/' + n), 1024); l = lum(a); m = a[..., 3] > .5; l = l / max(1e-3, l[m].mean()) * .42; l[~m & (a[..., 3] < .05)] = .3; save(np.stack([l, l, l, a[..., 3]], 2), 'hair_' + k, 80)
a = load(first('eyebrows/eyebrow001')); a[..., :3] = .5; save(a, 'brow', 70)
a = load(first('eyelashes/eyelashes02')); a[..., :3] = .02; save(a, 'lash', 70)
for k in ('brown', 'blue', 'green'): save(load(os.path.join(PACK, f'eyes/materials/{k}_eye.png'), 512), 'eye_' + k, 88)
# the shoe: R detail, G upper cloth, B brand mark
a = load(first('clothes/shoes06')); Y, X = np.mgrid[0:1024, 0:1024].astype('f4')
def clone(x0, y0, x1, y1, dx, dy): # cover a rectangle with nearby material, feathered
    w = np.clip(np.minimum.reduce([X - x0, x1 - X, Y - y0, y1 - Y]) / 6, 0, 1)[..., None]; s = np.roll(np.roll(a, -dy, 0), -dx, 1); a[:] = a * (1 - w) + s * w
clone(462, 800, 545, 852, 0, 52); clone(462, 800, 545, 852, 78, 0); clone(496, 78, 552, 128, 0, 60); clone(455, 390, 590, 475, 0, -85); clone(500, 525, 548, 562, 0, 40)
L = lum(a); D = np.clip(L / np.maximum(blur(L, 26), .04), .35, 1.7)
r_, g_, b_ = a[..., 0], a[..., 1], a[..., 2]; blue = np.clip((b_ - r_ - .06) / .08, 0, 1)
sock = (X > 778) & (Y > 866); sole = (Y < 292) & (X > 240) & ((Y < 246) | (X < 560)) & ~((X > 232) & (Y > 246) & (L > .45)); shoe = ~sock & (L > .012)
side = np.zeros_like(L)
for s in (-1, 1): # two tramlines and a ball, each flank
    x = (X - 512) * s
    for k in (0, 1):
        c = 262 - k * 44 - (Y - 560) * .55; side = np.maximum(side, np.clip((11 - np.abs(x - c)) / 2, 0, 1) * (Y > 470) * (Y < 690))
    side = np.maximum(side, np.clip((17 - np.hypot(x - 150, Y - 660)) / 2, 0, 1))
G = np.clip(blur(blue, 3), 0, 1) * ~sole * ~sock; R = np.where(sock, np.clip(L / max(.01, L[sock & (X > 796)].mean()) * .56, 0, 1), D * .56)
B = side * ~sock * ~sole; 
for y in (884, 902): B = np.maximum(B, sock * (np.abs(Y - y) < 5)) # sock stripes
C = np.stack([R, G, B, np.ones_like(L)], 2); C[sole] = np.stack([D * .56 * .35, D * 0, D * 0, D * 0 + 1], 2)[sole]; save(C, 'shoe', 90)
print('TEXTURES', sum(os.path.getsize(p) for p in glob.glob(OUT + '/*.webp')) // 1024, 'KB')
