// Turns pose landmarks into a tracked upper body and swing events.
// Output is metres, x toward the user's own right, y up, relative to mid-shoulder.
const SHOULDER = 0.38
export class SwingReader {
  constructor({ lefty = false, sensitivity = 1 } = {}) {
    this.lefty = lefty; this.sensitivity = sensitivity
    this.scale = 0; this.hist = []; this.cool = 0; this.raise = 0; this.live = null; this.home = null; this.high = -9; this.wrong = 0; this.chip = this.punch = false; this.far = null; this.cy = null; this.up = 0; this.hopAt = -9; this.ys = []; this.offs = []; this.pushAt = -9; this.armed = true; this.low = 9; this.cur = null; this.gr = []; this.air = 0; this.top = -9; this.over = false; this.prep = { fh: { turn: 0, free: 0, back: 0 }, bh: { turn: 0, free: 0, back: 0 } }
  }
  /** want: 'fh' | 'bh' | 'serve' | null */
  feed(t, lm, aspect, want) {
    const L = i => ({ x: (0.5 - lm[i].x) * aspect, y: 0.5 - lm[i].y, z: -(lm[i].z ?? 0) * aspect, v: lm[i].visibility ?? 1 })
    const sl = L(11), sr = L(12)
    if (sl.v < 0.5 || sr.v < 0.5) { this.live = null; this.hist = []; this.raise = 0; return null }
    // Turning side-on narrows the shoulders, so hold the widest recent reading.
    this.scale = Math.max(Math.hypot(sl.x - sr.x, sl.y - sr.y), this.scale * 0.9985)
    // Closer to the camera you look bigger, and turning can only make you look smaller: that is a step toward the net, or back.
    this.far = this.far === null ? this.scale : this.far + (this.scale - this.far) * 0.002
    const k = SHOULDER / Math.max(0.02, this.scale)
    const cx = (sl.x + sr.x) / 2, cy = (sl.y + sr.y) / 2, cz = (sl.z + sr.z) / 2
    const m = this.lefty ? -1 : 1
    const rel = p => ({ x: (p.x - cx) * k * m, y: (p.y - cy) * k, z: (p.z - cz) * k, v: p.v }) // z: metres in front of the chest
    const [w, e, ow, oe] = this.lefty ? [L(15), L(13), L(16), L(14)] : [L(16), L(14), L(15), L(13)]
    const nose = rel(L(0))
    this.home = this.home === null ? cx : this.home + (cx - this.home) * 0.004
    const s = { hand: rel(w), elbow: rel(e), off: rel(ow), offElbow: rel(oe), lean: (cx - this.home) * k * m, speed: 0, vx: 0, vy: 0, step: this.scale / this.far - 1 }
    this.hist.push({ t, x: s.hand.x, y: s.hand.y, z: s.hand.z, v: 0 })
    while (this.hist.length > 5 && t - this.hist[0].t > 0.42) this.hist.shift() // by the clock, so a fast camera remembers as much as a slow one
    const n = this.hist.length
    if (n >= 3) {
      const a = this.hist[n - 3], b = this.hist[n - 1], dt = Math.max(0.012, b.t - a.t)
      s.vx = (b.x - a.x) / dt; s.vy = (b.y - a.y) / dt; s.speed = b.v = Math.hypot(s.vx, s.vy); b.vx = s.vx; b.vy = s.vy
    }
    // split step: the whole body leaves the ground for a moment, then drops
    this.cy = this.cy === null ? cy : this.cy + (cy - this.cy) * 0.03; const h = (cy - this.cy) * k
    this.ys.push({ t, y: cy * k }); while (this.ys.length > 5) this.ys.shift()
    const y0 = this.ys[0], rate = this.ys.length > 2 ? (cy * k - y0.y) / Math.max(0.03, t - y0.t) : 0
    s.hop = !(L(28).v > 0.5 && L(27).v > 0.5) && h > 0.022 && rate > 0.2 && t - this.hopAt > 0.5; if (s.hop) this.hopAt = t
    // How far off the ground you are, in metres. With the feet in view both have to leave it; otherwise the shoulders have to rise above standing height.
    const fR = L(28), fL = L(27), feet = fR.v > 0.5 && fL.v > 0.5, g = { t, r: fR.y * k, l: fL.y * k, c: cy * k, feet }; this.gr.push(g); while (t - this.gr[0].t > 1.6) this.gr.shift()
    const lev = (key, q) => { const a = this.gr.filter(o => o.feet === feet).map(o => o[key]).sort((a, b) => a - b); return a[Math.floor((a.length - 1) * q)] }
    const lift = this.gr.length < 8 ? 0 : feet ? Math.min(g.r - lev('r', 0.4), g.l - lev('l', 0.4)) - 0.012 : cy * k - lev('c', 0.6) - 0.035
    s.dip = this.gr.length < 8 ? 0 : Math.min(0.3, Math.max(0, lev('c', 0.6) - cy * k - 0.04)) // knees bending
    const was = this.air; s.air = this.air = Math.min(0.6, Math.max(0, lift)); if (s.air > 0.02) this.fly = true; else if (this.fly && s.air <= 0.008) { this.fly = false; s.landed = true }
    if (feet) { s.hop = s.air > 0.018 && was <= 0.018 && t - this.hopAt > 0.35; if (s.hop) this.hopAt = t }
    // the toss belongs to the non-racquet arm
    const up = s.off.v > 0.4 && s.off.y > nose.y + 0.04
    if (s.hand.y > nose.y - 0.04) this.high = t
    if (s.hand.y > nose.y + 0.08) this.top = t
    s.under = s.hand.y > nose.y - 0.05 || up // racquet or pointing hand up: getting under a high ball
    this.raise = up ? this.raise + 1 : 0
    s.raised = this.raise >= 4
    s.bothUp = s.hand.y > nose.y && s.off.y > nose.y
    // bouncing the ball before a serve: the free hand pushes down below the chest
    const o0 = this.offs.find(o => t - o.t < 0.14); this.offs.push({ t, y: s.off.y }); while (this.offs.length > 10) this.offs.shift()
    const drop = o0 ? (o0.y - s.off.y) / Math.max(0.03, t - o0.t) : 0
    s.push = s.off.v > 0.4 && s.off.y < 0.02 && drop > 0.7 && this.armed && t - this.pushAt > 0.28 ? Math.min(1, (drop - 0.5) / 2.2) : 0; if (s.push) { this.pushAt = t; this.armed = false; this.low = s.off.y }
    this.low = Math.min(this.low, s.off.y); if (s.off.y > this.low + 0.07) this.armed = true // the hand has to come back up before it can push again
    // Preparation: shoulders turned side-on, racquet back, and the free hand doing its job. Remembered for a moment, so it can lead the swing.
    const wide = Math.hypot(sl.x - sr.x, sl.y - sr.y) / this.scale, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, near = s.off.v > 0.35 ? Math.hypot(s.hand.x - s.off.x, s.hand.y - s.off.y) : 1
    const turn = sm(0.97, 0.8, wide), both = sm(0.34, 0.2, near), back = { fh: sm(0.2, 0.42, s.hand.x), bh: sm(0.08, -0.16, s.hand.x) }, free = { fh: Math.max(sm(-0.22, 0.02, s.off.x) * sm(-0.32, -0.12, s.off.y), both * sm(-0.05, 0.12, s.hand.x)), bh: both }
    const fade = Math.min(0.1, Math.max(0, t - (this.pt ?? t))); this.pt = t
    for (const k of ['fh', 'bh']) { const p = this.prep[k]; p.turn = Math.max(turn, p.turn - fade * 0.7); p.free = Math.max(free[k], p.free - fade * 0.7); p.back = Math.max(back[k], p.back - fade * 0.9); s[k] = p.turn * 0.35 + p.free * 0.4 + p.back * 0.25 }
    this.live = s
    const thr = 2.1 / this.sensitivity
    // A swing is reported the moment it starts, then read again as it speeds up: what counts is the path and pace at its fastest.
    if (this.cur && (t > this.cur.until || s.speed < this.cur.peak * 0.7)) this.cur = null
    if (this.cur && s.speed > this.cur.peak) { const c = this.cur, e = c.ev; c.peak = s.speed; e.power = powerOf(s.speed * this.sensitivity); if (e.type !== 'serve' && e.shot !== 'smash') { e.rise = s.vy / s.speed; e.shot = shotOf(e.rise, e.power) } }
    // Chopped down and stopped short: a drop shot, however briskly it began. Swung on through, it stays a slice.
    if (this.chop) { const c = this.chop, far = Math.hypot(s.hand.x - c.x, s.hand.y - c.y); c.peak = Math.max(c.peak, s.speed); if (t > c.until || far > 0.6 || c.peak > 4.6) this.chop = null; else if (s.speed < c.peak * 0.6 && s.hand.y - c.y < -0.06 && c.ev.rise < -0.2) { c.ev.shot = 'drop'; this.chop = this.cur = null } }
    // Where the hand has gone by the time the arm is furthest forward is where the ball goes.
    if (this.line) { const l = this.line; if (t > l.until) this.line = null; else if (s.hand.z > l.best) { l.best = s.hand.z; l.ev.aim = this.aimOf(l.ev.type, l.from, s.hand) ?? l.ev.aim } }
    let ev = null
    // The volley: a short punch out toward the ball, much of it straight at the camera, so depth counts here.
    if (this.punch && (want === 'fh' || want === 'bh') && t > this.cool && n >= 4 && s.speed <= thr) {
      const near = this.hist.filter(h => t - h.t < 0.26), old = near.reduce((a, h) => h.z < a.z ? h : a), dx = (s.hand.x - old.x) * (want === 'fh' ? -1 : 1), dz = s.hand.z - old.z, dy = s.hand.y - old.y, went = Math.hypot(Math.max(0, dx), Math.max(0, dz)), T = Math.max(0.05, t - old.t), pace = Math.hypot(went, dy) / T
      if (went > 0.15 && dz > 0.05 && dx > -0.08 && pace > 0.9) { this.cool = t + 0.5; ev = { type: want, prep: 1, power: Math.min(0.5, 0.2 + pace * 0.09), rise: dy / Math.hypot(went, dy), hands: 1, shot: dy < -0.09 && pace < 1.5 ? 'drop' : 'volley' }; this.follow(ev, t, 0.3); return ev }
    }
    // The smash: racquet hand from above the head, thrown down through the ball.
    if ((this.over || want === 'fh' || want === 'bh') && t > this.cool && s.speed > thr && t - this.top < 0.25 && s.vy < -0.42 * s.speed && n >= 3) {
      const old = this.hist.find(h => t - h.t < 0.2)
      if (Math.hypot(s.hand.x - old.x, s.hand.y - old.y) > 0.18) { this.cool = t + 0.6; ev = { type: want || 'fh', prep: 1, power: powerOf(s.speed * this.sensitivity), rise: s.vy / s.speed, hands: 1, shot: 'smash' }; this.cur = { ev, until: t + 0.16, peak: s.speed }; return ev }
    }
    if (want && t > this.cool && s.speed > thr && n >= 3) {
      // A take-back runs the opposite way to the stroke, so direction tells them apart.
      const go = want === 'fh' ? -s.vx : want === 'bh' ? s.vx : 0
      // a serve has to come from overhead: racquet hand above the face within the last instant
      const ok = want === 'serve' ? t - this.high < 0.22 : go > thr * 0.6
      const old = this.hist.find(h => t - h.t < 0.2)
      const travel = Math.hypot(s.hand.x - old.x, s.hand.y - old.y)
      // the other stroke entirely: reported so the game can tell a take-back from a wrong choice
      if (want !== 'serve' && -go > thr * 0.6 && travel > 0.2 && t > this.wrong) { this.wrong = t + 0.12; this.other = { type: want === 'fh' ? 'bh' : 'fh', power: powerOf(s.speed), rise: 0, shot: 'drive', wrong: true } }
      // a stroke goes through the ball: flapping up and down or a twitch of the wrist is not one
      if (ok && travel > (want === 'serve' ? 0.13 : 0.2)) {
        this.cool = t + 0.55
        const rise = want === 'serve' ? (s.hand.y - old.y) / travel : s.vy / s.speed
        ev = { type: want, prep: want === 'serve' ? 1 : s[want], power: powerOf(s.speed * this.sensitivity), rise, hands: s.off.v > 0.6 ? Math.hypot(s.hand.x - s.off.x, s.hand.y - s.off.y) : 0, shot: want === 'serve' ? 'serve' : shotOf(rise, powerOf(s.speed * this.sensitivity)) }; this.cur = { ev, until: t + 0.16, peak: s.speed }; if (want !== 'serve') { this.follow(ev, t, 0.24); this.chop = { ev, x: old.x, y: old.y, peak: s.speed, until: t + 0.26 } }
      }
    } else if ((want === 'fh' || want === 'bh') && t > this.cool && n >= 5) {
      // The drop shot: a gentle, short carve down the back of the ball. Judged as soon as the hand starts to slow, so the start of a full swing never reads as one.
      const near = this.hist.filter(h => t - h.t < 0.32), old = near[0], top = near.reduce((a, h) => h.v > a.v ? h : a), peak = top.v, fwd = (top.vx || 0) * (want === 'fh' ? -1 : 1), dx = (s.hand.x - old.x) * (want === 'fh' ? -1 : 1), dy = s.hand.y - old.y, dz = s.hand.z - old.z, ago = t - top.t + 0.03 // how long ago the racquet met the ball
      // returning a first serve: a short block with almost no take-back
      if (this.chip && peak > 0.7 && s.speed < peak * 0.85 && dx > 0.08) { this.cool = t + 0.5; ev = { type: want, power: 0.3, rise: dy / Math.hypot(dx, dy), shot: 'chip' }; this.follow(ev, t, 0.4); return ev }
      if (peak > 0.75 && peak < thr * 1.02 && (fwd > peak * 0.45 || dz > 0.1 && fwd > 0) && s.speed < peak * 0.82 && dx > 0.04 && Math.hypot(dx, Math.max(0, dz)) > 0.11 && dy < -0.05) { this.cool = t + 0.55; ev = { type: want, prep: s[want], power: 0.12, ago, rise: dy / Math.hypot(dx, dy), shot: 'drop' }; this.follow(ev, t, 0.4) }
    }
    if (!ev && this.other) { ev = this.other } this.other = null
    return ev
  }
  /** Starts reading a stroke's direction from where the hand was furthest back within the last moments. */
  follow(ev, t, back) {
    const h = this.hist.filter(o => t - o.t < back), from = h.reduce((a, o) => o.z < a.z ? o : a), far = h.slice(h.indexOf(from)).reduce((a, o) => o.z > a.z ? o : a)
    ev.aim = this.aimOf(ev.type, from, far); this.line = { ev, from, best: far.z, until: t + 0.3 }
  }
  /** -1 down the hitting side, 0 middle, 1 pulled across the body. null when the camera gives no depth. */
  aimOf(type, a, b) {
    const across = (b.x - a.x) * (type === 'fh' ? -1 : 1), on = b.z - a.z
    if (on < 0.06 || Math.hypot(across, on) < 0.14) return null
    return Math.min(1, Math.max(-1, (Math.atan2(across, on) - 0.6) / 0.27))
  }
}
/** What the path of the hand does to the ball: softly down is a drop shot, firmly down through it cuts, up the back of it brushes, level drives. */
export const shotOf = (rise, power) => rise < -0.3 && power < 0.37 ? 'drop' : rise < -0.34 ? 'slice' : rise > 0.84 && power < 0.5 ? 'lob' : rise > 0.3 ? 'topspin' : 'drive'
export const powerOf = v => Math.min(1, Math.max(0.15, 0.2 + (v - 2.1) / 6.5))
