// Real court recordings (public/sound, credits in README) for strings, bounces, grunts, applause and cheers.
// Gasps, groans and the slow handclap are synthesised, as is everything until the recordings arrive.
import { pieces, slug } from './umpire.js'
const FILES = { hit: 6, far: 41, bounce: 3, gruntm: 8, gruntf: 16, swish: 6, cloth: 6, clap: 8, cheer: 0, roar: 6, ooh: 1, bed: 0, bedhard: 0, 'shoe/scuff': 10, 'shoe/slideclay': 7, 'shoe/squeak': 14, 'ump/seats': 0, 'ump/out': 5, joy: 1, tap: 6, 'shoe/skid': 2, 'ump/fault': 7 }
const any = a => a[Math.random() * a.length | 0]
export class Sound {
  constructor() { this.support = .7; this.voice = true; this.volume = 1 }
  init() {
    if (this.ctx) return this.ctx.resume()
    const c = this.ctx = new AudioContext(), sr = c.sampleRate
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -12; this.main = c.createGain(); this.main.gain.value = this.volume; this.ear = c.createAnalyser(); this.ear.fftSize = 1024; this.out.connect(this.main); this.main.connect(this.ear).connect(c.destination)
    const buf = (s, f, ch = 2) => { const b = c.createBuffer(ch, s * sr | 0, sr); for (let k = 0; k < ch; k++) f(b.getChannelData(k), k); return b }
    const verb = c.createConvolver(); verb.buffer = buf(2.2, d => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / sr * 3.1) * (i < sr * .03 ? .2 : 1) })
    this.wet = c.createGain(); this.wet.gain.value = .3; this.wet.connect(verb).connect(this.out)
    this.noise = buf(1, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }, 1)
    const claps = rate => buf(5, d => {
      const n = rate * 5, people = Array.from({ length: Math.max(6, rate / 5) }, () => [Math.random(), .2 + Math.random() * .09, 900 + Math.random() * 1700, .25 + Math.random() ** 2])
      for (let k = 0; k < n; k++) {
        const [o, p, f, g] = people[k % people.length], at = ((o + Math.floor(k / people.length) * p + Math.random() * .025) % 5) * sr | 0
        let lp = 0, bp = 0; const w = 2 * Math.sin(Math.PI * f / sr), L = sr * .016
        for (let i = 0; i < L && at + i < d.length; i++) { const x = (Math.random() * 2 - 1) * Math.exp(-i / sr * 330); const hp = x - lp - .45 * bp; bp += w * hp; lp += w * bp; d[at + i] += bp * g * .42 / Math.sqrt(rate / 40) }
      }
    })
    this.dense = claps(1500); this.thin = claps(42)
    // voices: glottal pulse through two moving formants
    const choir = (n, len, contour, vow, gain) => buf(len, d => {
      for (let v = 0; v < n; v++) {
        const f0 = (Math.random() < .5 ? 130 + Math.random() * 90 : 230 + Math.random() * 170), st = Math.random() * len * .35, du = len * (.35 + Math.random() * .5), [F1, F2] = vow[Math.random() * vow.length | 0], g = gain * (.3 + Math.random() ** 2) / Math.sqrt(n), sh = .9 + Math.random() * .25
        let ph = Math.random(), a1 = 0, b1 = 0, a2 = 0, b2 = 0; const w1 = 2 * Math.sin(Math.PI * F1 * sh / sr), w2 = 2 * Math.sin(Math.PI * F2 * sh / sr), vib = 4 + Math.random() * 3
        for (let i = 0; i < du * sr; i++) {
          const j = st * sr + i | 0; if (j >= d.length) break
          const u = i / (du * sr); ph += f0 * contour(u) * (1 + .015 * Math.sin(i / sr * vib * 6.28)) / sr; if (ph > 1) ph -= 1
          const x = (ph < .4 ? 1 - ph * 5 : 0) + (Math.random() - .5) * .5, h1 = x - a1 - .14 * b1; b1 += w1 * h1; a1 += w1 * b1
          const h2 = x - a2 - .12 * b2; b2 += w2 * h2; a2 += w2 * b2
          d[j] += (b1 + b2 * .55) * g * Math.min(1, u * 12) * (1 - u) ** .7
        }
      }
    })
    const AH = [[780, 1250], [700, 1150], [640, 1700], [560, 1900]]
    this.gasp = choir(30, 1.5, u => 1.15 - .1 * u, [[430, 850], [400, 900]], .12)
    this.groan = choir(34, 2, u => 1.2 - .42 * u, [[600, 950], [520, 900]], .13)
    this.ump = {}; fetch('sound/ump/index.json').then(q => q.json()).then(i => this.umpIx = i).catch(() => {}); fetch('sound/com/index.json').then(q => q.json()).then(i => this.comIx = i).catch(() => {})
    this.S = {}; this.bed = c.createGain(); this.bed.gain.value = .5; this.bed.connect(this.out)
    for (const [k, n] of Object.entries(FILES)) Promise.all(Array.from({ length: n || 1 }, async (_, i) => c.decodeAudioData(await (await fetch(`sound/${k}${n ? i : ''}.mp3`)).arrayBuffer()))).then(b => {
      this.S[k] = b; if (!k.startsWith('bed')) return; const air = c.createGain(); air.gain.value = 0; air.connect(this.bed); (this.airs ??= {})[k] = air; this.court()
      const m = c.createBufferSource(); m.buffer = b[0]; m.loop = true; m.loopStart = .05; m.loopEnd = b[0].duration - .05; m.connect(air); m.start()
    }).catch(() => {})
  }
  /** How loud everything is, 0 to 1 on the slider; ears hear in steps, not in sums, so it is squared. A spoken line already under way keeps its volume, unless it has to stop. */
  loud(v) { this.volume = v * v; this.main?.gain.setTargetAtTime(this.volume, this.ctx.currentTime, .02); if (!v) window.speechSynthesis?.cancel() }
  /** How loud it is right now, 0 to 1, falling back slowly as a meter does. */
  level(dt) {
    let p = 0; if (this.ear) { const d = this.wave ??= new Float32Array(1024); this.ear.getFloatTimeDomainData(d); for (const x of d) p = Math.max(p, Math.abs(x)) }
    const v = Math.max(0, Math.min(1, 1 + Math.log10(Math.max(1e-4, p)) / 2.2)); return this.shown = Math.max(v, (this.shown || 0) - dt * 1.6)
  }
  /** Has the racquet hit for buttons ready before the first press, long before the match sounds are. */
  ready() { for (const i of [0, 2, 3]) fetch(`sound/hit${i}.mp3`).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then(b => (this.taps ??= []).push(b)).catch(() => {}) }
  /** A clean hit for a pressed button. It has its own line out, so it never waits for the stadium to be set up. */
  click() {
    const now = performance.now(); if (!this.taps?.length || now - this.tapped < 80) return false; this.tapped = now // a label presses its box too: one hit, not two
    const c = this.ui ??= new AudioContext({ latencyHint: 'interactive' }), s = c.createBufferSource(), a = c.createGain(); if (c.state !== 'running') c.resume()
    s.buffer = this.fresh(this.taps); s.playbackRate.value = .97 + Math.random() * .1; a.gain.value = .55 * this.volume; s.connect(a).connect(c.destination); s.start(); return true
  }
  /** The air of the place: a big hard-court stadium has its own. kind: 0 hard, 1 clay, 2 grass. */
  court(kind = this.kind) { this.kind = kind; const A = this.airs || {}, own = kind === 0 && A.bedhard ? 'bedhard' : 'bed'; for (const k in A) A[k].gain.setTargetAtTime(k === own ? 1 : 0, this.ctx.currentTime, .8) }
  play(b, g = 1, { dur, rate = 1, wet = .4, at = 0 } = {}) {
    if (!this.ctx || g < .01) return
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (.97 + Math.random() * .06)
    a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .12); if (dur > 1) a.gain.setValueAtTime(g, t + dur * .4); if (dur) a.gain.exponentialRampToValueAtTime(.001, t + dur)
    const w = c.createGain(); w.gain.value = wet; s.connect(a); a.connect(this.out); a.connect(w).connect(this.wet); s.start(t, dur ? Math.random() * .5 : 0); if (dur) s.stop(t + dur)
  }
  tick(f, q, g, d, pan = 0) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(), p = c.createStereoPanner(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q
    a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0005, t + d); p.pan.value = pan; s.connect(b).connect(a).connect(p); p.connect(this.out); p.connect(this.wet); s.start(t, Math.random() * .5, d + .02)
  }
  tone(f0, f1, g, d, pan = 0) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), a = c.createGain(), p = c.createStereoPanner(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.0005, t + d); p.pan.value = pan; o.connect(a).connect(p); p.connect(this.out); p.connect(this.wet); o.start(); o.stop(t + d)
  }
  /** One short recording: strings, bounce or voice. */
  shot(b, g, rate, pan = 0, wet = .5, cut) {
    const c = this.ctx, s = c.createBufferSource(), a = c.createGain(), p = c.createStereoPanner(), w = c.createGain(); s.buffer = b; s.playbackRate.value = rate; a.gain.value = g; p.pan.value = pan; w.gain.value = wet
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; s.connect(f).connect(a) } else s.connect(a)
    a.connect(p); p.connect(this.out); p.connect(w).connect(this.wet); s.start()
  }
  /** Any of these, but not the one just heard. */
  fresh(L) { let i = Math.random() * L.length | 0; if (L[i] === L.last) i = (i + 1) % L.length; return L.last = L[i] }
  hit(pow, far, pan) {
    if (!this.ctx) return; const L = this.S?.[far ? 'far' : 'hit'], v = .96 + Math.random() * .09
    if (L) { this.shot(this.fresh(L), (far ? .5 : 1) * (.42 + pow * .8), v * (1.05 - pow * .08), pan, far ? .9 : .28, 4200 + pow * 11000); if (!far) this.tone(150 + pow * 40, 80, .08 + .15 * pow, .06, pan); return }
    const g = (far ? .4 : 1) * (.45 + pow * .75); this.tick(far ? 900 : 1500, .8, g * 1.5, .035, pan); this.tone(230 + pow * 60, 95, g * .8, .09, pan); this.tone(560, 520, g * .1, .16, pan) }
  grunt(who, pow, pan = 0) {
    const L = this.S?.['grunt' + (this.sex?.[who] || 'm')]; if (!L || pow < .34 || Math.random() > .3 + pow) return
    this.shot(this.fresh(L), (who ? .5 : .85) * (.5 + .5 * Math.min(1, pow)), (this.voices?.[who] ?? 1) * (.97 + Math.random() * .06) * (.97 + .06 * Math.min(1, pow)), pan * .7, who ? .9 : .45)
  }
  /** v: how fast it lands, m/s. Soft landings are quiet and dull, and a rolling ball makes no sound. */
  bounce(kind, far, pan, v = 6) { if (!this.ctx || v < .7) return; const f = Math.min(1.15, v / 6.5), g = (far ? .22 : .5) * f ** 1.5; if (this.S?.bounce) return this.shot(any(this.S.bounce), g * 1.3, [1.08, .92, .84][kind] * (.96 + Math.random() * .08), pan, .4, [9000, 3400, 2200][kind] * (.3 + .7 * Math.min(1, f))); this.tick([1100, 600, 420][kind], .7, g, [.03, .05, .04][kind], pan); this.tone(150, 80, g * .7, .06, pan) }
  /** The padded boards at the back of the court. */
  wall(v, far, pan) { if (!this.ctx || v < 1.2) return; const g = (far ? .3 : .6) * Math.min(1, v / 22); this.tone(120, 62, g, .11, pan); this.tick(420, .7, g * .7, .05, pan) }
  /** A shoe meeting the ground: a soft, dull footfall. An easy step is barely heard, a hard one more. */
  step(kind, g, pan, far) {
    if (!this.ctx) return; g *= far ? .3 : 1; const v = .85 + Math.random() * .3, L = this.S?.['shoe/scuff']
    if (L) return this.shot(this.fresh(L), g * g * [.3, .42, .3][kind], [.62, .7, .55][kind] * (.92 + Math.random() * .16), pan, far ? .8 : .1, [900, 1500, 750][kind]) // only the weight of the shoe: the scrape is kept for real slides
    if (kind === 0) { this.tick(2300 * v, .9, .16 * g, .018, pan); this.tone(135 * v, 70, .16 * g, .05, pan) } else if (kind === 1) { this.tick(1500 * v, .5, .22 * g, .07, pan); this.tick(3600 * v, .8, .07 * g, .05, pan); this.tone(105 * v, 60, .12 * g, .06, pan) } else { this.tick(620 * v, .6, .2 * g, .06, pan); this.tone(90 * v, 55, .15 * g, .07, pan) }
  }
  /** Rubber biting on a hard court. */
  squeak(g, pan, far) {
    if (!this.ctx) return; if (this.S?.['shoe/squeak']) return this.shot(this.fresh(this.S['shoe/squeak']), g * (far ? .1 : .3), .88 + Math.random() * .3, pan, far ? .9 : .5, 8000)
    const c = this.ctx, t = c.currentTime, d = .06 + Math.random() * .12, f = 1500 + Math.random() * 1100, up = Math.random() < .6 ? 1.35 : .8, a = c.createGain(), p = c.createStereoPanner(), b = c.createBiquadFilter(), j = c.createOscillator(), jg = c.createGain()
    b.type = 'bandpass'; b.frequency.value = f * 1.5; b.Q.value = .8; j.type = 'sawtooth'; j.frequency.value = 55 + Math.random() * 45; jg.gain.value = f * .05; j.connect(jg)
    for (const [m, k] of [[1, 1], [2.02, .5], [3.05, .22]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; og.gain.value = k; o.frequency.setValueAtTime(f * m, t); o.frequency.exponentialRampToValueAtTime(f * m * up, t + d); jg.connect(o.frequency); o.connect(og).connect(b); o.start(t); o.stop(t + d + .03) }
    g *= (far ? .3 : 1) * .11; a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .008); a.gain.setValueAtTime(g * .8, t + d * .7); a.gain.exponentialRampToValueAtTime(.0003, t + d + .02); p.pan.value = pan
    b.connect(a).connect(p); p.connect(this.out); p.connect(this.wet); j.start(t); j.stop(t + d + .03)
  }
  /** Sliding on a hard court: rubber dragged, not only squealing. */
  skid(g, pan, far) { const L = this.S?.['shoe/skid']; if (this.ctx && L) this.shot(this.fresh(L), g * (far ? .12 : .35), .9 + Math.random() * .25, pan, far ? .8 : .3, 8000) }
  /** Sliding: grit under a shoe on clay, a rubbing hush on grass. */
  slide(kind, g, pan, far, d = .38) {
    if (!this.ctx) return; const L = this.S?.['shoe/slideclay']; if (L) return this.shot(this.fresh(L), g * (far ? .16 : .55), (kind === 1 ? 1 : .85) * Math.min(1.25, Math.max(.8, .5 / d)), pan, far ? .8 : .25, kind === 1 ? 5000 + g * 8000 : 2800)
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(), p = c.createStereoPanner(), n = 22, w = new Float32Array(n); g *= (far ? .3 : 1) * (kind === 1 ? .3 : .16)
    for (let i = 0; i < n; i++) w[i] = g * Math.min(1, i / 3) * (1 - i / (n - 1)) ** .8 * (.55 + Math.random() * .6); w[n - 1] = 0
    s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = .55; b.frequency.setValueAtTime(kind === 1 ? 2900 : 1300, t); b.frequency.exponentialRampToValueAtTime(kind === 1 ? 1500 : 800, t + d); a.gain.setValueAtTime(0, t); a.gain.setValueCurveAtTime(w, t + .001, d); p.pan.value = pan
    s.connect(b).connect(a).connect(p); p.connect(this.out); p.connect(this.wet); s.start(t, Math.random() * .5); s.stop(t + d + .02)
  }
  net() { if (this.ctx) { this.tick(320, .6, 1, .14); this.tone(120, 60, .4, .12) } }
  whoosh(p) { if (!this.ctx) return; const L = this.S?.swish; if (L) this.shot(this.fresh(L), .2 + .45 * p, .8 + .4 * p, 0, .15); else this.tick(500 + 700 * p, 1.6, .22 + .2 * p, .16); this.cloth(.4 + .6 * p) }
  /** Shirt and shorts brushing as the body turns or lands. Only yours: nobody hears it from across the court. */
  cloth(g) { const L = this.S?.cloth; if (this.ctx && L) this.shot(this.fresh(L), .22 * g, .95 + Math.random() * .2, 0, .05, 7000) }
  /** A line judge's shout, from where the ball landed: 'out', or 'fault' for a serve. False when there is no recording or the voices are off. */
  shout(pan = 0, what = 'out') { const L = this.S?.['ump/' + what]; if (!L || !this.voice || !this.ctx) return false; this.shot(this.fresh(L), 1, any([.92, 1, 1.07]), pan * .8, .7); return true }
  /** who: 0 you, 1 opponent. size 0..1. `error`: the point was handed over, not won. */
  point(who, size, error) {
    const love = who === 0 ? this.support : 1 - this.support, k = love ** 1.4
    const other = 1 - love
    // The favourite gets the roar; the other gets a polite ripple.
    if (k > .06) { const d = 2.6 + size * 3.2 * k; const clap = this.S?.clap ? this.fresh(this.S.clap) : this.dense, roar = this.roars(size) || clap; this.play(clap, (error ? .45 : .9) * (.35 + .65 * size) * k * 1.2, { dur: d }); this.play(roar, (error ? .3 : 1) * (.25 + .75 * size) * k * 1.2, { wet: .7, at: .06, dur: d + 1 }); if (size > .6 && k > .4) this.play(roar, size * k * 1.1, { wet: .8, at: .5, rate: .93, dur: d + 1.4 }) }
    if (this.S?.clap) this.play(any(this.S.clap), .1 + .12 * love, { dur: 2.6 + size, at: .1, rate: .97 }); else this.play(this.thin, .16 + .22 * love, { dur: 2.2 + size, at: .1 })
    if (other > .5) this.play(this.groan, (other - .4) * 1.5 * (.4 + size * .6), { wet: .7 })
    return Math.min(1, (error ? .4 : 1) * (.3 + size * .8) * k + .05)
  }
  /** A long standing ovation: recorded applause laid end to end in overlapping layers, so it swells, holds and dies away with no seam. Starting another lets the last one fade. */
  ovation(sec, size = 1) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime + .02, claps = this.S?.clap || [this.dense], roar = this.roars(), all = c.createGain(), w = c.createGain(); this.settle(1.6)
    const g = all.gain; g.setValueAtTime(.0001, t0); g.linearRampToValueAtTime(size * .75, t0 + .9); g.linearRampToValueAtTime(size, t0 + 2.4); g.setValueAtTime(size, t0 + sec * .55); g.linearRampToValueAtTime(size * .5, t0 + sec * .8); g.linearRampToValueAtTime(.0001, t0 + sec)
    w.gain.value = .5; all.connect(this.out); all.connect(w).connect(this.wet); const src = []
    const lay = (b, at, vol, pan, rate) => {
      const s = c.createBufferSource(), a = c.createGain(), p = c.createStereoPanner(), len = b.duration / rate, f = Math.min(1.3, len * .3); s.buffer = b; s.playbackRate.value = rate; p.pan.value = pan
      a.gain.setValueAtTime(.0001, at); a.gain.linearRampToValueAtTime(vol, at + f); a.gain.setValueAtTime(vol, at + len - f); a.gain.linearRampToValueAtTime(.0001, at + len); s.connect(a).connect(p).connect(all); s.start(at); s.stop(at + len); src.push(s); return len - f * 1.3
    }
    for (const [i, pan] of [-.45, .4].entries()) for (let t = t0 + i * .7, n = i; t < t0 + sec; n++) t += lay(claps[n % claps.length], t, .8, pan, .95 + Math.random() * .09)
    if (roar) for (let t = t0 + .1, n = 0; t < t0 + sec * .7; n++) t += lay(n ? this.roars() : roar, t, n ? .3 : .75, n % 2 ? .25 : -.15, .95 + Math.random() * .08) + n * 1.5
    this.ov = { all, src }
  }
  /** Lets a running ovation fade. */
  settle(sec = 1) { const o = this.ov; if (!o) return; this.ov = null; const t = this.ctx.currentTime, g = o.all.gain; g.cancelAndHoldAtTime ? g.cancelAndHoldAtTime(t) : (g.cancelScheduledValues(t), g.setValueAtTime(g.value, t)); g.linearRampToValueAtTime(.0001, t + sec); for (const s of o.src) try { s.stop(t + sec + .05) } catch {} }
  ooh(g) { const b = this.S?.ooh; if (b && Math.random() < .5) this.play(b[0], g * 1.6, { wet: .5, rate: .92 + Math.random() * .16 }); else this.play(this.gasp, g, { wet: .6 }) }
  /** A roar for a big point: one of the recorded ones, the lesser cheer for lesser points. */
  roars(size = 1) { const L = this.S?.roar; return L && Math.random() < .35 + size * .6 ? this.fresh(L) : this.S?.cheer?.[0] }
  /** Slow handclap that speeds up while a challenge is reviewed. */
  build(sec) { const L = this.S?.tap; for (let t = 0, g = .5; t < sec; g *= .93, t += g) { this.play(this.dense, L ? .3 : .5, { dur: .16, at: t, wet: .5 }); if (L) this.after(t, () => { this.shot(this.fresh(L), .5, .94 + Math.random() * .1, -.3, .6); this.shot(this.fresh(L), .25, .85 + Math.random() * .1, .5, .9) }) } }
  after(t, f) { setTimeout(f, t * 1000) }
  /** A player's shout after winning a big one. */
  joy(who) { const b = this.S?.joy?.[0]; if (b && this.ctx && this.sex?.[who] === 'f') this.shot(b, who ? .45 : .7, .94 + Math.random() * .1, 0, who ? .9 : .5) }
  hush(on) { this.bed?.gain.setTargetAtTime(on ? .12 : .6, this.ctx.currentTime, .7) }
  /** Joins recorded pieces of an umpire's line over the stadium speakers. */
  async callOut(text, lang, end) {
    const k = `${lang === 'fr' ? 'fr' : 'en'}-${this.umpire || 'm'}`, have = this.umpIx?.[k] || {}, P = pieces(text, have)?.map(id => { const n = Math.random() * have[id] | 0; return n ? `${id}~${n + 1}` : id }); if (!P || !this.ctx) return false
    const c = this.ctx, B = await Promise.all(P.map(id => this.ump[k + id] ??= fetch(`sound/ump/${k}/${id}.mp3`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)))).catch(() => null); if (!B) return false
    let t = 0; for (const b of B) { this.pa(b, t); t += b.duration + .06 } setTimeout(end, t * 1000 + 250); return true
  }
  pa(b, at = 0, g = 1) { const c = this.ctx, s = c.createBufferSource(), h = c.createBiquadFilter(), m = c.createBiquadFilter(), a = c.createGain(), w = c.createGain(); s.buffer = b; h.type = 'highpass'; h.frequency.value = 190; m.type = 'peaking'; m.frequency.value = 2300; m.gain.value = 4; a.gain.value = g; w.gain.value = .45; s.connect(h).connect(m).connect(a); a.connect(this.out); a.connect(w).connect(this.wet); s.start(c.currentTime + at) }
  /** A real umpire settling a real crowd, from the match recording. */
  seats() { const b = this.S?.['ump/seats']?.[0]; if (!b || !this.voice) return 0; this.pa(b, 0, .8); return b.duration }
  /** The commentator, in your headphones rather than over the speakers. Resolves how long the line takes, in seconds. */
  comment(text) {
    const id = slug(text), sec = .5 + text.length * .062; if (!this.box || !this.ctx) return 0
    if (this.comIx?.[id]) { (this.ump['com' + id] ??= fetch(`sound/com/${id}.mp3`).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b))).then(b => this.play(b, 1.1, { wet: .05 })).catch(() => {}); return sec }
    if (!window.speechSynthesis) return 0
    // nothing recorded yet: an excitable reading by the best man's or woman's voice the umpire is not using
    const f = this.umpire !== 'f', u = new SpeechSynthesisUtterance(text), F = /female|kate|serena|stephanie|martha|sonia|libby|samantha|karen|moira|fiona|zira|hazel|jenny|ava|zoe/i, M = /\bmale|daniel|arthur|oliver|ryan|george|guy|tom|jamie|david|mark|alex/i
    const rate = v => !v.lang.startsWith('en') ? -99 : (/natural|premium|neural|siri/i.test(v.name) ? 9 : /enhanced/i.test(v.name) ? 7 : /google/i.test(v.name) ? 5 : 0) + (/GB|AU|IE/.test(v.lang) ? 3 : 0) + ((f ? F : M).test(v.name) ? 6 : 0)
    u.lang = 'en-GB'; u.rate = 1.12; u.pitch = 1.15; u.volume = .9 * this.volume; this.utter(u, rate); return sec
  }
  /** Speaks with the best voice there is. The browser's nicest voices come over the internet and can fail without a word:
   *  if one has not started within a moment, the line is read by a voice on this computer, and so are all lines after it. */
  utter(u, rate, end) {
    const S = speechSynthesis, V = S.getVoices().filter(v => rate(v) > -50 && !(this.offline && !v.localService)).sort((a, b) => rate(b) - rate(a)), v = V[0], id = this.uid = (this.uid || 0) + 1
    if (v) { u.voice = v; u.lang = v.lang }
    let on = false, over = false; const again = () => {
      if (on || over || id !== this.uid) return; over = true
      if (v && !v.localService) this.offline = true; else if (u.retry) return
      const n = new SpeechSynthesisUtterance(u.text); n.lang = u.lang; n.rate = u.rate; n.pitch = u.pitch; n.volume = u.volume; n.retry = !v || v.localService; this.utter(n, rate, end)
    }
    u.onstart = () => { on = true }; u.onend = () => { if (!over) { over = true; end?.() } }; u.onerror = e => { if (e.error === 'canceled' || e.error === 'interrupted') over = true; else again() }
    this.line = u // held on to, or the browser may throw it away half way through
    if (S.speaking || S.pending) S.cancel(); S.resume(); S.speak(u); setTimeout(again, 1600)
  }
  /** Not another word: the match has been left. */
  silence() { this.uid = (this.uid || 0) + 1; window.speechSynthesis?.cancel() }
  say(text, lang, done) {
    let fin = false; const end = () => { if (!fin) { fin = true; done?.() } }
    if (this.voice && this.umpIx && pieces(text, this.umpIx[`${lang === 'fr' ? 'fr' : 'en'}-${this.umpire || 'm'}`] || {})) { setTimeout(end, 9000); this.callOut(text, lang, end).then(ok => ok || end()); return }
    setTimeout(end, 1100 + text.length * (this.voice ? 90 : 55))
    if (!this.voice || !window.speechSynthesis) return
    // no recording of this line: the most natural voice this computer has, of the chosen kind
    const f = this.umpire === 'f', L = lang === 'fr' ? 'fr' : 'en', u = new SpeechSynthesisUtterance(text), F = /female|amelie|audrey|aurelie|marie|denise|kate|serena|stephanie|martha|sonia|libby|samantha|karen|moira|fiona|zira|hazel|jenny|aria|ava|zoe|allison|susan/i, M = /\bmale|thomas|nicolas|henri|daniel|arthur|oliver|ryan|george|guy|tom|jamie|david|mark|alex/i
    const rate = v => { const q = v.lang.replace('_', '-'), n = v.name.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (!q.startsWith(L)) return -99; return (/natural|premium|neural|siri/i.test(n) ? 9 : /enhanced/i.test(n) ? 7 : /google/i.test(n) ? 5 : 0) + (q === (L === 'fr' ? 'fr-FR' : 'en-GB') ? 4 : 0) + ((f ? F : M).test(n) && !(f ? /\bmale/i : /female/i).test(n) ? 6 : 0) - ((f ? M : F).test(n) && !(f && /female/i.test(n)) ? 8 : 0) }
    u.lang = L === 'fr' ? 'fr-FR' : 'en-GB'; u.rate = .92; u.pitch = 1; u.volume = this.volume; this.utter(u, rate, end)
  }
}
