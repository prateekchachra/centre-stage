"""Cuts the game's court sounds out of the Freesound recordings credited in the README.
Usage: python3 sounds.py <folder of recordings> <first match recording> <out folder>   (needs numpy and ffmpeg)"""
import numpy as np, subprocess, sys, os, glob
SR = 44100; SRC, OLD, OUT = sys.argv[1:4]; memo = {}
def load(k, af=''):
    if (k, af) not in memo:
        f = OLD if k == 'old' else glob.glob(os.path.join(SRC, k + '_*'))[0]
        memo[k, af] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, *(['-af', af] if af else []), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, '<f4').copy()
    return memo[k, af]
def cut(k, t, d, lo=60, hi=16000, pre=.004, tail=.06, af='', snap=True, at=.12):
    x = load(k, af); i = int(t * SR)
    if snap: # start right on the sound, so it is heard the moment it happens
        j = max(0, i - 1500); s = np.abs(x[j:i + 3500]); i = j + int(np.argmax(s > s.max() * at))
    y = x[max(0, i - int(pre * SR)):i + int((d + tail) * SR)].astype(float).copy(); f = np.fft.rfft(y, len(y) * 2); q = np.fft.rfftfreq(len(y) * 2, 1 / SR)
    y = np.fft.irfft(f / (1 + (lo / np.maximum(q, 1)) ** 6) / (1 + (q / hi) ** 6))[:len(y)]
    a, b = max(2, int(pre * SR)), min(int(tail * SR), len(y) // 2); y[:a] *= np.linspace(0, 1, a); y[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2; return y
def save(name, y, rms=.16, peak=.92, kbps='112k'): # the same loudness for every take of one sound, never clipped
    h = 882; e = np.sqrt((y[:len(y) // h * h].reshape(-1, h) ** 2).mean(1)); y = y * min(rms / np.sort(e)[-max(1, len(e) // 5):].mean(), 4 * peak / np.abs(y).max()); k = peak * .7
    y = np.where(np.abs(y) > k, np.sign(y) * (k + peak * .3 * np.tanh((np.abs(y) - k) / (peak * .3))), y); p = os.path.join(OUT, name + '.mp3'); os.makedirs(os.path.dirname(p), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', kbps, p], input=y.astype('<f4').tobytes(), check=True)
def ring(y, d): return y * np.exp(-np.arange(len(y)) / SR / d)

# strings
for i, (k, t) in enumerate([('662266', 1.04), ('662266', 7.64), ('662266', 10.88), ('662266', 13.99), ('662266', 5.72), ('418547', .56)]): save(f'hit{i}', ring(cut(k, t, .2, 90, pre=.001, at=.4), .11), .3)
# voices
M = [('511023', 21.27, .39), ('511023', 22.23, .51), ('511023', 23.49, .40), ('511023', 27.49, .30), ('511023', 27.91, .26), ('511023', 28.64, .46), ('803168', 1.54, .39), ('803168', 2.91, .39)]
F = [('368843', .13, .47), ('368843', .92, .43), ('368843', 1.70, .40), ('368843', 2.54, .42), ('368843', 3.38, .5), ('536750', .37, .48)]
for n, L in (('m', M), ('f', F)):
    for i, (k, t, d) in enumerate(L): save(f'grunt{n}{i}', cut(k, t, d, 130 if n == 'm' else 170, 11000, tail=.09), .2)
# shoes, racquet, clothes
for i, (k, t, d) in enumerate([('88502', 2.09, .17), ('88502', 3.37, .25), ('88502', 4.64, .25), ('88502', 6.97, .26), ('71224', 3.61, .11), ('71224', 4.58, .13), ('71224', 4.99, .3), ('68247', 4.52, .21), ('68247', 28.81, .18), ('68247', 32.97, .21)]): save(f'shoe/squeak{i}', cut(k, t, d, 500, 11000), .15)
for i, (t, d) in enumerate([(83.2, .14), (85.03, .08), (9.46, .06), (35.51, .1), (48.75, .11), (100.55, .06), (42.4, .09), (15.27, .09), (89.58, .09), (5.59, .12)]): save(f'shoe/scuff{i}', cut('479289', t, d, 350, 12000, pre=.008, tail=.06, snap=False), .14)
SLIDES = [(98.84, .55), (101.12, .35), (82.89, .42), (40.23, .45), (85.99, .31), (12.81, .27)]
for i, (t, d) in enumerate(SLIDES): save(f'shoe/slideclay{i}', cut('479289', t, d + .08, 300, 13000, pre=.03, tail=.12, snap=False), .14)
save(f'shoe/slideclay{len(SLIDES)}', cut('504383', .07, .55, 200, 13000, pre=.02, tail=.18), .14)
for i, (t, d) in enumerate([(1.75, .22), (3.17, .17), (4.71, .19), (8.69, .17), (9.94, .18), (11.86, .25)]): save(f'swish{i}', cut('651857', t - .03, d + .05, 260, 9000, pre=.03, tail=.09, snap=False), .14)
for i, (t, d) in enumerate([(.31, .5), (3.15, .4), (10.49, .5), (14.07, .55), (18.25, .23), (22.02, .5)]): save(f'cloth{i}', cut('481075', t, d, 500, 12000, pre=.03, tail=.12, af='afftdn=nr=14:nf=-50', snap=False), .1)
# the umpire: whole scores where the recording has them, the rest joined from the same person's words
A = 'highpass=f=150,lowpass=f=7000,afftdn=nr=14:nf=-38'
def say(t0, t1, k='819358', tail=.14): return cut(k, t0, t1 - t0, 170, 6500, pre=.03, tail=tail, af=A, snap=False)
def lvl(y): return y / np.sqrt((y ** 2).mean())
FIRST = dict(love=(21.93, 22.28), fifteen=(92.86, 93.31), thirty=(629.52, 629.84), forty=(125.92, 126.42)); LAST = dict(love=(21.93, 22.3), fifteen=(629.86, 630.42), thirty=(93.33, 94.0), forty=(173.92, 174.55), all=(687.0, 687.45))
WHOLE = {'fifteen-all': (54.26, 55.5), 'fifteen-thirty': (92.86, 94.0), 'fifteen-forty': (125.34, 126.6), 'thirty-forty': (173.5, 174.6), 'thirty-fifteen': (629.52, 630.42), 'thirty-all': (686.75, 687.45), 'fifteen-love': (558.0, 558.98), 'love-fifteen': (21.93, 22.75)}
for a in FIRST:
    for b in LAST:
        n = f'{a}-{b}'
        if a == b or (b == 'all' and a in ('love', 'forty')): continue
        if n in WHOLE: save(f'ump/en-m/{n}', say(*WHOLE[n]), .17); continue
        p, q = lvl(say(*FIRST[a], tail=.05)), lvl(say(*LAST[b])); g = int(.06 * SR); y = np.zeros(len(p) + len(q) + g); y[:len(p)] += p; y[len(p) + g:] += q; save(f'ump/en-m/{n}', y, .17)
# line judges
save('ump/out0', say(242.27, 242.84, 'old', .05), .25)

# --- everything else in the Cincinnati match, 819358: heard from the stands of a hard court ---
C = '819358'
def far(t, d, lo=250, hi=7500, nr=12, pre=.012, tail=.08, snap=False, at=.4): return cut(C, t, d, lo, hi, pre=pre, tail=tail, af=f'highpass=f=200,afftdn=nr={nr}:nf=-40', snap=snap, at=at)
# strokes across the court (far0-3 come from the first match)
for i, t in enumerate([18.96, 44.94, 116.32, 148.87, 161.55, 164.26, 193.97, 235.11, 269.92, 293.44, 319.37, 362.19, 376.2, 387.48, 423.34, 453.36, 488.85, 544.8, 546.02, 550.0, 577.26, 578.58, 579.96, 622.28, 675.01, 677.82, 720.36, 747.74, 786.62, 789.51, 790.96, 792.42, 794.83, 797.78, 798.98, 800.34, 802.96]): save(f'far{i + 4}', ring(far(t, .16, tail=.05, pre=.002, snap=True), .09), .22, kbps='80k')
# a player's grunts, and the line judge on missed serves
for i, (t, d) in enumerate([(45.04, .3), (235.2, .34), (293.55, .34), (319.47, .34), (362.27, .3), (376.3, .32), (451.5, .36), (488.97, .36), (74.25, .4), (194.02, .45)]): save(f'gruntf{i + 6}', far(t, d, 420, 6500, 20, tail=.1), .17)
for i, (t, d) in enumerate([(3.74, .3), (74.94, .3), (149.61, .32), (194.82, .4), (320.19, .32), (363.21, .34), (489.72, .32)]): save(f'ump/fault{i}', far(t, d, 300, 6500, 14, tail=.3), .24)
for i, (t, d) in enumerate([(776.62, .06), (841.5, .07), (663.51, .09), (802.07, .06)]): save(f'shoe/squeak{i + 10}', far(t, d, 900, 9000, 16, pre=.01, tail=.06), .15)
# the umpire's other words; ~2, ~3 are further takes of the same call
for n, a, b in [('deuce', 429.52, 429.98), ('deuce~2', 750.93, 751.45), ('deuce~3', 271.78, 272.28), ('advantage', 244.64, 245.2), ('thirty-love', 589.02, 589.82)]: save(f'ump/en-m/{n}', say(a, b), .13)
# the stands: big points, and polite ones. Each ends in a fade before anybody speaks
def crowd(name, t, d, rms, tail=1.3): save(name, cut(C, t, d - tail, 140, 12000, pre=.08, tail=tail, snap=False), rms, kbps='80k')
for i, (t, d) in enumerate([(679.4, 7.0), (804.5, 6.9), (454.4, 5.5), (391.0, 4.9), (168.5, 4.8), (623.5, 5.7)]): crowd(f'roar{i}', t, d, .11)
for i, (t, d) in enumerate([(49.5, 4.6), (272.5, 4.8), (552.6, 5.0), (585.3, 3.6), (508.2, 3.8)]): crowd(f'clap{i + 3}', t, d, .15)
crowd('ooh0', 583.9, 1.9, .16, .6)
# a quiet stretch between points, joined end to start: the air of a hard-court stadium
x = cut(C, 690.6, 17.6, 110, 9000, pre=.02, tail=.02, snap=False); k = 2 * SR; w = np.linspace(0, np.pi / 2, k); y = x[:-k].copy(); y[:k] = x[:k] * np.sin(w) + x[-k:] * np.cos(w); y *= .032 / np.sqrt((y ** 2).mean())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '64k', os.path.join(OUT, 'bedhard.mp3')], input=y.astype('<f4').tobytes(), check=True)
# single words, a player's shout of joy, one person clapping in time, and two rough skids
save('ump/en-m/game', say(506.95, 507.6), .13)
for i, (a, b) in enumerate([(336.62, 337.05), (295.84, 296.2), (426.38, 426.72), (723.93, 724.35)]): save(f'ump/out{i + 1}', say(a, b), .22)
save('joy0', far(748.42, 1.0, 350, 8000, 12, tail=.3), .18)
for i, t in enumerate([341.23, 341.49, 341.76, 342.29, 342.55, 342.85]): save(f'tap{i}', ring(far(t, .1, 250, 9000, tail=.05, pre=.002, snap=True), .06), .2, kbps='80k')
for i, (t, d) in enumerate([(608.72, .12), (119.86, .2)]): save(f'shoe/skid{i}', far(t, d, 400, 9000, 14, pre=.02, tail=.1), .15)
