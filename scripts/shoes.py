"""Tennis shoes on three courts, built from the way each sound is made: thousands of separate grit impacts for clay,
rubber and hollow court for hard, bending leaves over soil for grass, stick-slip for a squeak.
Usage: python3 shoes.py <court recording> <out folder>   (needs numpy and ffmpeg)"""
import numpy as np, subprocess, sys, os
SR = 44100; r = np.random.default_rng(11); REC, OUT = sys.argv[1:3]
def band(x, lo, hi): f = np.fft.rfft(x); k = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(f / (1 + (lo / np.maximum(k, 1)) ** 4) / (1 + (k / hi) ** 4), len(x))
def grit(n, dens, lo, hi, heavy=1.4): # dens(t): impacts per second; each grain rings for a millisecond or less
    x = np.zeros(n + 400); t = np.arange(n) / SR; hits = np.where(r.random(n) < dens(t) / SR)[0]
    for h in hits: L = 40 + r.integers(260); f = np.exp(r.uniform(np.log(lo), np.log(hi))); a = min(9, r.pareto(heavy) + .15); s = np.arange(L) / SR; x[h:h + L] += a * np.sin(6.283 * f * s + r.random() * 6) * np.exp(-s * r.uniform(1500, 6000))
    return x[:n]
def ring(n, at, modes): # damped resonances of the sole and what is under it
    x = np.zeros(n); i = int(at * SR); s = np.arange(n - i) / SR
    for f, d, a in modes: x[i:] += a * np.sin(6.283 * f * r.uniform(.94, 1.06) * s) * np.exp(-s * d) * np.minimum(1, s * 1800)
    return x
def save(name, x, g=.8, lo=60, hi=15000):
    x = band(x, lo, hi); x = np.tanh(x / np.abs(x).max() * 1.5); x *= g / np.abs(x).max(); k = int(.004 * SR); x[-k:] *= np.linspace(1, 0, k); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '96k', os.path.join(OUT, name + '.mp3')], input=x.astype('<f4').tobytes(), check=True)
bell = lambda t, a, w: np.exp(-((t - a) / w) ** 2)
for i in range(5):
    toe = r.uniform(.028, .055); n = int(.24 * SR) # heel (or outside edge) first, then the ball of the foot
    save(f'clay{i}', .55 * grit(n, lambda t: 9000 * bell(t, .012, .012) + 6500 * bell(t, toe + .01, .022) + 900 * np.exp(-t * 16), 1800, 9500) / 3 + ring(n, .004, [(92, 48, 1.1), (170, 70, .5)]) + ring(n, toe, [(118, 55, .8)]), .7)
    save(f'hard{i}', ring(n, .002, [(185, 75, .9), (430, 120, .55), (980, 230, .4), (2300, 420, .22)]) + ring(n, toe, [(240, 85, .8), (620, 150, .5), (1500, 300, .3)]) + .16 * grit(n, lambda t: 5000 * bell(t, .006, .006) + 4200 * bell(t, toe + .004, .01), 1500, 7000), .7)
    save(f'grass{i}', ring(n, .003, [(74, 42, 1.1), (128, 60, .5)]) + ring(n, toe, [(96, 50, .7)]) + .3 * band(grit(n, lambda t: 15000 * bell(t, .02, .02) + 9000 * bell(t, toe + .02, .03) + 1500 * np.exp(-t * 14), 700, 4200, 2.2), 400, 5000) / 2, .6, 45, 9000)
for i in range(3):
    n = int(r.uniform(.5, .68) * SR); T = n / SR; env = lambda t: np.minimum(1, t * 26) * (1 - t / T) ** 1.25 * (1 + .4 * np.sin(t * r.uniform(50, 80)))
    save(f'slideclay{i}', grit(n, lambda t: 26000 * np.maximum(0, env(t)), 1100, 8200, 1.8) + .5 * band(r.standard_normal(n), 250, 900) * env(np.arange(n) / SR), .75, 180, 11000)
    save(f'slidegrass{i}', .4 * grit(n, lambda t: 17000 * np.maximum(0, env(t)), 500, 3300, 2.6) + 1.3 * band(r.standard_normal(n), 350, 2300) * env(np.arange(n) / SR), .55, 160, 5200)
def squeak(i): # rubber sticks and slips: a rough tone whose pitch slides as the load comes off
    n = int(r.uniform(.09, .24) * SR); t = np.arange(n) / SR; u = t * SR / n; f0 = r.uniform(900, 1500); f = f0 * (1 + r.uniform(-.25, .5) * u + .035 * np.cumsum(r.standard_normal(n)) / np.sqrt(n)); ph = np.cumsum(f) / SR; rough = 1 + .55 * np.sign(np.sin(6.283 * np.cumsum(r.uniform(70, 130) * (1 + .25 * np.sin(t * 60))) / SR)); saw = sum(np.sin(6.283 * k * ph + k * k) * a for k, a in ((1, .5), (2, 1), (3, .75), (4, .4), (5, .3), (7, .15)))
    e = np.minimum(1, t * 220) * np.minimum(1, (1 - u) * 9) * (.7 + .3 * np.sin(u * 3.1)); save(f'squeak{i}', saw * band(rough, 1, 2500) * e + .12 * band(r.standard_normal(n), 2000, 9000) * e, .6, 700, 11000)
for i in range(4): squeak(i)
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-ss', '278.03', '-t', '0.3', '-i', REC, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').copy(); k = int(.02 * SR); x[:k] *= np.linspace(0, 1, k); x[-3 * k:] *= np.linspace(1, 0, 3 * k); save('squeak4', x, .6, 1500, 9000) # a real one, from the match recording
