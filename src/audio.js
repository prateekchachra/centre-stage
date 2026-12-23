// Real court recordings (public/sound, credits in README) for strings, bounces, grunts, applause and cheers.
// Gasps, groans and the slow handclap are synthesised, as is everything until the recordings arrive.
const FILES = { hit: 5, far: 4, bounce: 3, grunt: 2, clap: 3, cheer: 0, bed: 0 }
const any = a => a[Math.random() * a.length | 0]
export class Sound {
  constructor() { this.support = .7; this.voice = true }
  init() {
    if (this.ctx) return this.ctx.resume()
    const c = this.ctx = new AudioContext(), sr = c.sampleRate
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -12; this.out.connect(c.destination)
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
    this.S = {}; this.bed = c.createGain(); this.bed.gain.value = .5; this.bed.connect(this.out)
    for (const [k, n] of Object.entries(FILES)) Promise.all(Array.from({ length: n || 1 }, async (_, i) => c.decodeAudioData(await (await fetch(`sound/${k}${n ? i : ''}.mp3`)).arrayBuffer()))).then(b => {
      this.S[k] = b; if (k !== 'bed') return
      const m = c.createBufferSource(); m.buffer = b[0]; m.loop = true; m.loopStart = .05; m.loopEnd = b[0].duration - .05; m.connect(this.bed); m.start()
    }).catch(() => {})
  }
  play(b, g = 1, { dur, rate = 1, wet = .4, at = 0 } = {}) {
    if (!this.ctx || g < .01) return
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (.97 + Math.random() * .06)
    a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .12); if (dur) a.gain.exponentialRampToValueAtTime(.001, t + dur)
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
  hit(pow, far, pan) {
    if (!this.ctx) return; const L = this.S?.[far ? 'far' : 'hit'], v = .96 + Math.random() * .09
    if (L) { this.shot(any(L), (far ? .5 : 1.05) * (.42 + pow * .8), v * (1.05 - pow * .08), pan, far ? .9 : .5, 2600 + pow * 9000); if (!far) this.tone(150 + pow * 40, 80, .16 + .3 * pow, .07, pan); return }
    const g = (far ? .4 : 1) * (.45 + pow * .75); this.tick(far ? 900 : 1500, .8, g * 1.5, .035, pan); this.tone(230 + pow * 60, 95, g * .8, .09, pan); this.tone(560, 520, g * .1, .16, pan) }
  grunt(who, pow, pan = 0) {
    const L = this.S?.grunt; if (!L || pow < .34 || Math.random() > .35 + pow) return
    this.shot(any(L), (who ? .4 : .62) * Math.min(1.2, pow) ** 1.4, (this.voices?.[who] ?? .74) * (.96 + Math.random() * .08) + Math.min(1, pow) * .05, pan * .7, who ? 1 : .55)
  }
  bounce(kind, far, pan) { if (!this.ctx) return; const g = far ? .22 : .5; if (this.S?.bounce) return this.shot(any(this.S.bounce), g * 1.3, [1.08, .92, .84][kind] * (.96 + Math.random() * .08), pan, .4, [9000, 3400, 2200][kind]); this.tick([1100, 600, 420][kind], .7, g, [.03, .05, .04][kind], pan); this.tone(150, 80, g * .7, .06, pan) }
  /** A shoe meeting the ground: crunch on clay, tap on hard court, soft on grass. */
  step(kind, g, pan, far) {
    if (!this.ctx) return; g *= far ? .3 : 1; const v = .85 + Math.random() * .3
    if (kind === 0) { this.tick(2300 * v, .9, .16 * g, .018, pan); this.tone(135 * v, 70, .16 * g, .05, pan) } else if (kind === 1) { this.tick(1500 * v, .5, .22 * g, .07, pan); this.tick(3600 * v, .8, .07 * g, .05, pan); this.tone(105 * v, 60, .12 * g, .06, pan) } else { this.tick(620 * v, .6, .2 * g, .06, pan); this.tone(90 * v, 55, .15 * g, .07, pan) }
  }
  /** Rubber biting on a hard court. */
  squeak(g, pan, far) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, d = .06 + Math.random() * .12, f = 1500 + Math.random() * 1100, up = Math.random() < .6 ? 1.35 : .8, a = c.createGain(), p = c.createStereoPanner(), b = c.createBiquadFilter(), j = c.createOscillator(), jg = c.createGain()
    b.type = 'bandpass'; b.frequency.value = f * 1.5; b.Q.value = .8; j.type = 'sawtooth'; j.frequency.value = 55 + Math.random() * 45; jg.gain.value = f * .05; j.connect(jg)
    for (const [m, k] of [[1, 1], [2.02, .5], [3.05, .22]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'triangle'; og.gain.value = k; o.frequency.setValueAtTime(f * m, t); o.frequency.exponentialRampToValueAtTime(f * m * up, t + d); jg.connect(o.frequency); o.connect(og).connect(b); o.start(t); o.stop(t + d + .03) }
    g *= (far ? .3 : 1) * .11; a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .008); a.gain.setValueAtTime(g * .8, t + d * .7); a.gain.exponentialRampToValueAtTime(.0003, t + d + .02); p.pan.value = pan
    b.connect(a).connect(p); p.connect(this.out); p.connect(this.wet); j.start(t); j.stop(t + d + .03)
  }
  /** Sliding: grit under a shoe on clay, a rubbing hush on grass. */
  slide(kind, g, pan, far, d = .38) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(), p = c.createStereoPanner(), n = 22, w = new Float32Array(n); g *= (far ? .3 : 1) * (kind === 1 ? .3 : .16)
    for (let i = 0; i < n; i++) w[i] = g * Math.min(1, i / 3) * (1 - i / (n - 1)) ** .8 * (.55 + Math.random() * .6); w[n - 1] = 0
    s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.Q.value = .55; b.frequency.setValueAtTime(kind === 1 ? 2900 : 1300, t); b.frequency.exponentialRampToValueAtTime(kind === 1 ? 1500 : 800, t + d); a.gain.setValueAtTime(0, t); a.gain.setValueCurveAtTime(w, t + .001, d); p.pan.value = pan
    s.connect(b).connect(a).connect(p); p.connect(this.out); p.connect(this.wet); s.start(t, Math.random() * .5); s.stop(t + d + .02)
  }
  net() { if (this.ctx) { this.tick(320, .6, 1, .14); this.tone(120, 60, .4, .12) } }
  whoosh(p) { if (this.ctx) this.tick(500 + 700 * p, 1.6, .22 + .2 * p, .16) }
  /** who: 0 you, 1 opponent. size 0..1. `error`: the point was handed over, not won. */
  point(who, size, error) {
    const love = who === 0 ? this.support : 1 - this.support, k = love ** 1.4
    const other = 1 - love
    // The favourite gets the roar; the other gets a polite ripple.
    if (k > .06) { const d = 2.6 + size * 3.2 * k; const clap = this.S?.clap ? any(this.S.clap) : this.dense, roar = this.S?.cheer?.[0] || clap; this.play(clap, (error ? .45 : .9) * (.35 + .65 * size) * k * 1.5, { dur: d }); this.play(roar, (error ? .3 : 1) * (.25 + .75 * size) * k * 1.5, { wet: .7, at: .06, dur: d + 1 }); if (size > .6 && k > .4) this.play(roar, size * k * 1.1, { wet: .8, at: .5, rate: .93, dur: d + 1.4 }) }
    this.play(this.thin, .16 + .22 * love, { dur: 2.2 + size, at: .1 })
    if (other > .5) this.play(this.groan, (other - .4) * 1.5 * (.4 + size * .6), { wet: .7 })
    return Math.min(1, (error ? .4 : 1) * (.3 + size * .8) * k + .05)
  }
  ooh(g) { this.play(this.gasp, g, { wet: .6 }) }
  /** Slow handclap that speeds up while a challenge is reviewed. */
  build(sec) { for (let t = 0, g = .5; t < sec; g *= .93, t += g) this.play(this.dense, .5, { dur: .16, at: t, wet: .5 }) }
  hush(on) { this.bed?.gain.setTargetAtTime(on ? .12 : .6, this.ctx.currentTime, .7) }
  say(text, lang, done) {
    let fin = false; const end = () => { if (!fin) { fin = true; done?.() } }
    setTimeout(end, 700 + text.length * (this.voice ? 82 : 55))
    if (!this.voice || !window.speechSynthesis) return
    const u = new SpeechSynthesisUtterance(text), all = speechSynthesis.getVoices(), want = lang === 'fr' ? ['Thomas', 'fr-FR', 'fr'] : ['Daniel', 'Google UK English Male', 'Arthur', 'en-GB', 'en']
    for (const w of want) { const v = all.find(v => v.name.includes(w) || v.lang.replace('_', '-').startsWith(w)); if (v) { u.voice = v; u.lang = v.lang; break } }
    u.rate = .94; u.pitch = .92; u.volume = 1; u.onend = end; speechSynthesis.cancel(); speechSynthesis.speak(u)
  }
}
