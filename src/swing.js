// Turns pose landmarks into a tracked upper body and swing events.
// Output is metres, x toward the user's own right, y up, relative to mid-shoulder.
const SHOULDER = 0.38
export class SwingReader {
  constructor({ lefty = false, sensitivity = 1 } = {}) {
    this.lefty = lefty; this.sensitivity = sensitivity
    this.scale = 0; this.hist = []; this.cool = 0; this.raise = 0; this.live = null; this.home = null; this.high = -9; this.wrong = 0; this.chip = this.punch = false; this.loft = true; this.far = null; this.cy = null; this.up = 0; this.hopAt = -9; this.ys = []; this.offs = []; this.pushAt = -9; this.armed = true; this.low = 9; this.cur = null; this.gr = []; this.air = 0; this.top = -9; this.over = false; this.prep = { fh: { turn: 0, free: 0, back: 0 }, bh: { turn: 0, free: 0, back: 0 } }
  }
  /** want: 'fh' | 'bh' | 'serve' | null */
  feed(t, lm, aspect, want) {
    const L = i => ({ x: (0.5 - lm[i].x) * aspect, y: 0.5 - lm[i].y, z: -(lm[i].z ?? 0) * aspect, v: lm[i].visibility ?? 1 })
    const sl = L(11), sr = L(12)
    if (sl.v < 0.5 || sr.v < 0.5) { this.live = null; this.hist = []; this.raise = 0; return null }
    // Turning side-on narrows the shoulders, so hold the widest recent reading.
    this.scale = Math.max(Math.hypot(sl.x - sr.x, sl.y - sr.y), this.scale * 0.9985)
    const k = SHOULDER / Math.max(0.02, this.scale)
    const cx = (sl.x + sr.x) / 2, cy = (sl.y + sr.y) / 2, cz = (sl.z + sr.z) / 2
    const m = this.lefty ? -1 : 1
    const rel = p => ({ x: (p.x - cx) * k * m, y: (p.y - cy) * k, z: (p.z - cz) * k, v: p.v }) // z: metres in front of the chest
    const [w, e, ow, oe] = this.lefty ? [L(15), L(13), L(16), L(14)] : [L(16), L(14), L(15), L(13)]
    const nose = rel(L(0))
    this.base = this.home === null ? cx : this.base + (cx - this.base) * 0.0006 // where you stand on court: forgets very slowly, so a step to the side stays a step to the side
    this.home = this.home === null ? cx : this.home + (cx - this.home) * 0.004
    const s = { hand: rel(w), elbow: rel(e), off: rel(ow), offElbow: rel(oe), lean: (cx - this.home) * k * m, pos: (cx - this.base) * k, speed: 0, vx: 0, vy: 0, vz: 0, step: this.closer(t, L, cx, cy) }
    this.hist.push({ t, x: s.hand.x, y: s.hand.y, z: s.hand.z, v: 0 })
    while (this.hist.length > 5 && t - this.hist[0].t > 0.42) this.hist.shift() // by the clock, so a fast camera remembers as much as a slow one
    const n = this.hist.length
    if (n >= 3) {
      const b = this.hist[n - 1], a = this.hist[t - this.hist[n - 3].t > 0.1 ? n - 2 : n - 3] // two pictures back, or one when the camera is slow, so a short stroke is not averaged away
      const dt = Math.max(0.012, b.t - a.t)
      s.vx = (b.x - a.x) / dt; s.vy = (b.y - a.y) / dt; s.vz = (b.z - a.z) / dt; s.speed = b.v = Math.hypot(s.vx, s.vy); b.vx = s.vx; b.vy = s.vy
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
    if (s.hand.y > nose.y + 0.14) this.top = t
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
    // How much this camera's depth trembles while the hand is quiet. Past a normal amount every judgement by depth has to clear that much more.
    if (n >= 3) { const [a, b, c] = this.hist.slice(-3); if (s.speed < 0.8) this.zn = (this.zn ?? 0.03) + (Math.min(0.4, Math.abs(c.z - 2 * b.z + a.z)) - (this.zn ?? 0.03)) * 0.06 }
    const slack = Math.min(0.25, Math.max(0, ((this.zn ?? 0) - 0.05) * 1.6))
    this.recall(t, s, want)
    // Most of a stroke travels at the camera. on: how far the hand has come forward just now; flat: a camera that gives no depth at all.
    const flat = this.hist.every(h => h.z === 0), past = this.hist.find(h => t - h.t < 0.17) || this.hist[0], on = s.hand.z - past.z, out = flat || on > 0.05, away = !flat && on < -0.045 - slack && s.speed < thr * 1.9
    const deep = Math.hypot(s.vx, s.vy, Math.max(0, s.vz)) * 0.85, pace = s.pace = Math.max(s.speed, deep), tilt = s.vy / Math.max(1e-6, s.speed > thr ? s.speed : pace), up3 = this.over && t - this.top < 0.3, push = !flat && !up3 && s.vz > thr * (this.chip || this.punch ? 1.3 : 1) + slack * 14 && on > 0.18 + slack * 1.5 && s.vy > -0.2 * pace && (s.vy < 0.55 * pace || pace > thr * 1.6), // a gentle carve down, or a lift, is read further below
      right = s.hand.x > 0.02
    // Preparation or shot? Across the picture a forehand take-back looks just like a backhand, so depth alone cannot be trusted to tell.
    // A shot starts where a take-back ends: the hand must just have been out on that side, and be on its way back in.
    const short = this.chip || this.punch, xs = this.hist.map(h => h.x), drawn = { fh: Math.max(...xs) > (short ? 0.17 : 0.2), bh: Math.min(...xs) < (short ? -0.04 : -0.08) }, bare = flat || on > 0.12 + slack // no take-back at all: only a hand that is clearly coming forward
    // A take-back loops: up, behind you and down, and part of that runs inward too. What it never does is come forward.
    // So the hand has to have left its furthest point back behind by a good part of the depth this camera has seen it use, or be right across the body.
    const zs = this.hist.map(h => h.z), rise = s.hand.z - Math.min(...zs); this.deepest = Math.min(this.deepest ?? 0, s.hand.z); this.nearest = Math.max(this.nearest ?? 0.2, s.hand.z); const mid = (this.deepest + this.nearest) / 2; this.deepest += (mid - this.deepest) * 0.0006; this.nearest += (mid - this.nearest) * 0.0006
    const need = Math.min(0.2, Math.max(0.06, (this.nearest - this.deepest) * 0.26)) * (short ? 0.85 : 1), inward = this.hist.some(h => t - h.t < 0.3 && (want === 'bh' ? s.hand.x - h.x : h.x - s.hand.x) > 0.24), coming = flat || rise > need + slack || slack > 0.03 && inward
    const taken = side => Math.max(...this.hist.map(h => side === 'fh' ? Math.hypot(Math.max(0, h.x - 0.08), Math.max(0, 0.3 - h.z)) : Math.hypot(Math.max(0, 0.08 - h.x), Math.max(0, 0.3 - h.z)) * 1.2)) // how far from the waiting position the racquet was taken back
    const over = { fh: Math.max(...xs) > 0.2 && s.hand.x < -0.04, bh: Math.min(...xs) < -0.12 && s.hand.x > 0.16 }
    // A swing is reported the moment it starts, then read again as it speeds up: what counts is the path and pace at its fastest.
    if (this.cur && (t > this.cur.until || pace < this.cur.peak * 0.6)) this.cur = null
    if (this.cur && pace > this.cur.peak) { const c = this.cur, e = c.ev; c.peak = pace; e.power = powerOf(pace * this.sensitivity); if (e.type !== 'serve' && e.shot !== 'smash') { e.rise = tilt; e.shot = this.shape(e.rise, e.power, e.back); brush(e) } }
    // Chopped down and stopped short: a drop shot, however briskly it began. Swung on through, it stays a slice.
    if (this.chop) { const c = this.chop, dy = s.hand.y - c.y, far = Math.hypot(s.hand.x - c.x, dy); c.peak = Math.max(c.peak, pace); if (t > c.until || far > 0.6 || c.peak > 4.6) this.chop = null; else if (pace < c.peak * 0.6 && dy < -0.06 && (c.ev.rise < -0.2 || dy < -0.22 * Math.hypot(far, s.hand.z - c.z))) { c.ev.shot = c.chip ? 'chip' : 'drop'; this.chop = this.cur = null } }
    // Lifted from low to high without hurry, more up than forward: a lob.
    if (this.scoop) { const c = this.scoop, dy = s.hand.y - c.low.y; if (t > c.until || c.ev.power > 0.6) this.scoop = null; else if (dy > 0.42 && dy > 0.72 * Math.hypot(s.hand.x - c.low.x, dy, s.hand.z - c.low.z)) { c.ev.shot = 'lob'; this.scoop = this.cur = this.chop = null } }
    // Where the hand has gone by the time the arm is furthest forward is where the ball goes.
    if (this.above) { const l = this.above; if (t > l.until) { l.ev.sure = true; this.above = null } else l.ev.aim = this.overAim(l, s.hand) ?? l.ev.aim }
    if (this.line) { const l = this.line; if (s.hand.z > l.best || flat && t < l.t + 0.1) this.climb(l, s.hand); if (t > l.until || l.ev.aim !== null && s.hand.z < l.best - 0.06) { l.ev.sure = true; this.line = null } else if (s.hand.z > l.best) { l.best = s.hand.z; l.ev.aim = this.aimOf(l.ev.type, l.from, s.hand, l.short) ?? l.ev.aim } }
    let ev = null
    // The volley: a short punch out toward the ball, much of it straight at the camera, so depth counts here.
    if (this.punch && (want === 'fh' || want === 'bh') && t > this.cool && n >= 4 && s.speed <= thr) {
      const near = this.hist.filter(h => t - h.t < 0.26), old = near.reduce((a, h) => h.z < a.z ? h : a), dx = (s.hand.x - old.x) * (want === 'fh' ? -1 : 1), dz = s.hand.z - old.z, dy = s.hand.y - old.y, went = Math.hypot(Math.max(0, dx), Math.max(0, dz)), T = Math.max(0.05, t - old.t), punch = Math.hypot(went, dy) / T
      if (coming && went > 0.15 && dz > 0.05 && dx > -0.08 && punch > 0.9 && Math.abs(dy) < went * 0.6) { this.cool = t + 0.5; ev = { type: want, prep: 1, power: Math.min(0.5, 0.2 + punch * 0.09), rise: dy / Math.hypot(went, dy), hands: 1, shot: dy < -0.09 && punch < 1.5 ? 'drop' : 'volley' }; this.follow(ev, t, 0.3); return ev }
    }
    // The smash: racquet hand from above the head, thrown down through the ball.
    if (this.over && t > this.cool && s.speed > thr && t - this.top < 0.25 && s.vy < -0.42 * s.speed && n >= 3) {
      const old = this.hist.find(h => t - h.t < 0.2)
      if (Math.hypot(s.hand.x - old.x, s.hand.y - old.y) > 0.18) { this.cool = t + 0.6; ev = { type: want || 'fh', prep: 1, power: powerOf(s.speed * this.sensitivity), rise: s.vy / s.speed, hands: 1, ago: 0.14, shot: 'smash' }; this.cur = { ev, until: t + 0.16, peak: s.speed }; this.overhead(ev, t, 0.07); return ev }
    }
    if (want && t > this.cool && !(up3 && want !== 'serve') && (s.speed > thr || want !== 'serve' && push) && n >= 3 && (want === 'serve' || !away)) {
      // A take-back runs the opposite way to the stroke, so direction tells them apart.
      const go = want === 'fh' ? -s.vx : want === 'bh' ? s.vx : 0
      // brushed almost straight up the back of the ball: from by the knee, fast, hardly across the picture at all
      const ys = this.hist.map(h => h.y), foot = Math.min(...ys), steep = want !== 'serve' && foot < -0.4 && s.hand.y - foot > 0.3 && s.speed > thr * 1.2 && s.vy > 0.6 * s.speed && (flat || on > 0.04)
      // a serve has to come from overhead: racquet hand above the face within the last instant
      const ok = want === 'serve' ? t - this.high < 0.22 : (coming || over[want]) && (drawn[want] || bare) && t > (this.not || 0) && (go > thr * 0.6 || (push || steep) && (want === 'fh') === right)
      const old = this.hist.find(h => t - h.t < 0.2)
      const travel = Math.hypot(s.hand.x - old.x, s.hand.y - old.y, want === 'serve' ? 0 : Math.max(0, s.hand.z - old.z))
      // the other stroke entirely: reported so the game can tell a take-back from a wrong choice
      if (want !== 'serve' && coming && drawn[want === 'fh' ? 'bh' : 'fh'] && (-go > thr * 0.6 || push && (want === 'fh') !== right) && out && travel > 0.2 && t > this.wrong) { this.wrong = t + 0.12; this.not = t + 0.4; this.other = { type: want === 'fh' ? 'bh' : 'fh', power: powerOf(s.speed), rise: 0, shot: 'drive', wrong: true } }
      // a stroke goes through the ball: flapping up and down or a twitch of the wrist is not one
      if (ok && travel > (want === 'serve' ? 0.13 : 0.2)) {
        this.cool = t + 0.55
        const rise = want === 'serve' ? (s.hand.y - old.y) / travel : tilt, pw = powerOf((want === 'serve' ? s.speed : pace) * this.sensitivity)
        ev = { type: want, prep: want === 'serve' ? 1 : s[want], power: pw, rise, hands: s.off.v > 0.6 ? Math.hypot(s.hand.x - s.off.x, s.hand.y - s.off.y) : 0, back: want === 'serve' ? 9 : taken(want), shot: want === 'serve' ? 'serve' : this.shape(rise, pw, want === 'serve' ? 9 : taken(want)) }; if (rise < -0.3 && want !== 'serve') ev.ago = 0.08; // a cut is met high, before the hand is at its fastest
         this.cur = { ev, until: t + 0.2, peak: want === 'serve' ? s.speed : pace }; if (want === 'serve') this.overhead(ev, t); else { if (!short) this.doubt = { ev, t, x: s.hand.x, in: 0, z: s.hand.z, on: 0 }; this.follow(ev, t, 0.24); this.chop = { ev, x: old.x, y: old.y, z: old.z, peak: pace, chip: this.chip, until: t + 0.3 }; this.scoop = this.chip || this.punch || !this.loft ? null : { ev, low: this.hist.reduce((a, h) => h.y < a.y ? h : a), until: t + 0.3 } }
      }
    } else if ((want === 'fh' || want === 'bh') && t > this.cool && n >= 5) {
      // The drop shot: a gentle, short carve down the back of the ball. Judged as soon as the hand starts to slow, so the start of a full swing never reads as one.
      const near = this.hist.filter(h => t - h.t < 0.32), old = near[0], top = near.reduce((a, h) => h.v > a.v ? h : a), peak = top.v, fwd = (top.vx || 0) * (want === 'fh' ? -1 : 1), dx = (s.hand.x - old.x) * (want === 'fh' ? -1 : 1), dy = s.hand.y - old.y, dz = s.hand.z - old.z, ago = t - top.t + 0.03 // how long ago the racquet met the ball
      // returning a first serve: a short block with almost no take-back
      if (this.chip && coming && out && peak > 0.7 && s.speed < peak * 0.85 && Math.hypot(Math.max(0, dx), Math.max(0, dz)) > 0.12 && dx > -0.03 && Math.abs(dy) < 0.6 * Math.hypot(dx, dz)) { this.cool = t + 0.5; ev = { type: want, power: 0.3, ago: 0.09, rise: dy / Math.hypot(dx, dy), shot: 'chip' }; this.follow(ev, t, 0.4); return ev }
      if (drawn[want] && coming && out && peak > 0.6 && peak < thr * 1.02 && (fwd > peak * 0.45 || dz > 0.1 && fwd > 0) && s.speed < peak * 0.82 && dx > 0.04 && Math.hypot(dx, Math.max(0, dz)) > (dy < -0.05 ? 0.11 : 0.13) && (dy < -0.05 || taken(want) < SHORT && dy < 0.35 * Math.hypot(dx, Math.max(0, dz))) && -dy < 1.3 * Math.hypot(dx, Math.max(0, dz))) { this.cool = t + 0.55; ev = { type: want, prep: s[want], power: 0.12, ago, rise: dy / Math.hypot(dx, dy), shot: this.chip ? 'chip' : 'drop' }; this.follow(ev, t, 0.4) }
      // The lob: from low to above the shoulder, unhurried, more up than forward.
      const slow = this.hist.filter(h => t - h.t < 0.45), low = slow.reduce((a, h) => h.y < a.y ? h : a), up = s.hand.y - low.y, fast = slow.reduce((a, h) => h.vy > a.vy ? h : a), on2 = s.hand.z - low.z
      if (!ev && coming && !this.chip && !this.punch && low.y < -0.22 && s.hand.y > -0.02 && up > 0.36 && (flat || on2 > 0.05) && fast.vy > 1 && s.hand.z > 0.3 && up > 0.6 * Math.hypot(s.hand.x - low.x, up, on2)) { this.cool = t + 0.55; ev = { type: want, prep: s[want], power: Math.min(0.45, powerOf(fast.vy * 1.2)), ago: Math.min(0.2, t - fast.t), rise: 0.9, hands: s.off.v > 0.6 ? Math.hypot(s.hand.x - s.off.x, s.hand.y - s.off.y) : 0, shot: this.loft ? 'lob' : 'topspin' }; this.follow(ev, t, 0.45) }
    }
    if (!ev && this.other) { ev = this.other } this.other = null
    return ev
  }
  /** Returning a first serve, anything short of a full swing is a block. */
  shape(rise, power, back = 9) { return this.chip && power < 0.48 ? 'chip' : !this.punch && back < SHORT && power < 0.6 && rise < 0.6 ? 'drop' : rise > 0.55 && power < 0.6 && this.loft && this.hist.some(h => h.y < -0.35) ? 'lob' : !this.loft && rise > 0.3 ? 'topspin' : shotOf(rise, power) }
  /** How much closer to the camera you have walked: 0.15 is about a good step. Leaning in makes only the shoulders bigger, and the back looks shorter, so shoulders, hips and back all have to grow, and stay that way for a moment. */
  closer(t, L, cx, cy) {
    const hl = L(23), hr = L(24); if (hl.v < 0.5 || hr.v < 0.5) { this.near = []; return 0 }
    this.hipW = Math.max(Math.hypot(hl.x - hr.x, hl.y - hr.y), (this.hipW || 0) * 0.9985)
    const now = [this.scale, this.hipW, Math.hypot(cx - (hl.x + hr.x) / 2, cy - (hl.y + hr.y) / 2)]; if (now[1] < 0.01 || now[2] < 0.03) return 0
    this.far = this.far ? this.far.map((v, i) => v + (now[i] - v) * 0.002) : now
    const g = now.map((v, i) => v / this.far[i] - 1), lo = Math.min(...g), hi = Math.max(...g), a = this.near ??= []; a.push({ t, v: lo > 0 ? lo : hi < 0 ? hi : 0 }); while (t - a[0].t > 0.35) a.shift()
    return a.reduce((m, o) => Math.abs(o.v) < Math.abs(m) ? o.v : m, a[0].v)
  }
  /** Second thoughts. A stroke carries the hand in across the body or out at the camera. If it is still out on its own side a moment later, that was the take-back:
      the stroke is called off, and the real one, which is about to come, is not kept waiting. */
  recall(t, s, want) {
    const d = this.doubt; if (!d) return
    const m = d.ev.type === 'fh' ? -1 : 1; d.in = Math.max(d.in, (s.hand.x - d.x) * m); d.on = Math.max(d.on, s.hand.z - d.z)
    if (d.in > 0.16 || want !== d.ev.type || t - d.t > 0.34) { this.doubt = null; return }
    if (t - d.t > 0.09 && (s.hand.x - d.x) * m < -0.03 && s.hand.x * m < -0.16 && s.vx * m < 0.3) { d.ev.off = true; this.doubt = this.cur = this.chop = this.scoop = this.line = null; this.cool = t }
  }
  /** Starts reading a stroke's direction from where the hand was furthest back within the last moments. */
  follow(ev, t, back) {
    const h = this.hist.filter(o => t - o.t < back), from = h.reduce((a, o) => o.z < a.z ? o : a), far = h.slice(h.indexOf(from)).reduce((a, o) => o.z > a.z ? o : a)
    ev.aim = this.aimOf(ev.type, from, far, this.punch); const under = this.hist.slice(0, this.hist.indexOf(far) + 1).filter(o => t - o.t < 0.34).concat(far)
    this.line = { ev, from, best: far.z, until: t + 0.21, short: this.punch, t, low: under.reduce((a, o) => o.y < a.y ? o : a) }; this.climb(this.line, far)
  }
  /** How steeply the hand has come up the back of the ball, from its lowest point to where it is stretched out furthest: 0 level, 1 straight up. */
  climb(l, p) {
    const dy = p.y - l.low.y, deep = Math.min(1.7, Math.max(0.8, 0.62 / Math.max(0.1, this.nearest - this.deepest))), w = Math.hypot(p.x - l.low.x, dy, Math.max(0, p.z - l.low.z) * deep) // every camera has its own idea of depth
    if (w > 0.12) { l.ev.steep = dy / w; l.ev.lift = dy; brush(l.ev) }
  }
  /** Serves and smashes: the hand comes up from behind the head, so what tells is how far it drifts to the side on its way up and over. */
  overhead(ev, t, long = 0.2) {
    const h = this.hist.filter(o => t - o.t < 0.3), top = h.reduce((a, o) => o.y > a.y ? o : a), up = h.slice(0, h.indexOf(top) + 1), from = up.reduce((a, o) => o.y <= a.y ? o : a), l = this.above = { ev, from, last: from, path: 0, until: t + long }
    for (const o of h.slice(h.indexOf(from) + 1)) ev.aim = this.overAim(l, o) ?? ev.aim ?? null; ev.aim ??= null
  }
  overAim(l, p) {
    l.path += Math.hypot(p.y - l.last.y, (p.z - l.last.z) * 0.7); l.last = p
    if (l.path < 0.3) return null
    return Math.min(1, Math.max(-1, ((l.from.x - p.x) / l.path - MIDDLE) / SPREAD))
  }
  /** -1 down the hitting side, 0 middle, 1 pulled across the body: told by where the hand is, side to side, when it is stretched out furthest. null when the camera gives no depth. */
  aimOf(type, a, b, short) {
    if (b.z - a.z < 0.06 || Math.hypot(b.x - a.x, b.z - a.z) < 0.14) return null
    return Math.min(1, Math.max(-1, type === 'fh' ? 0.68 - 2.6 * b.x + (short ? 0.42 : 0) : 2.6 * b.x + (short ? 0.65 : 0)))
  }
}
/** Flat, topspin or heavy topspin, and how much of it (spin, 0..1), by the whole path of the hand rather than one instant of it. */
const brush = e => {
  if (e.steep === undefined || !['drive', 'topspin', 'heavy'].includes(e.shot)) return
  const u = Math.min(1, Math.max(0, (e.steep - 0.3) / 0.5)); e.spin = u * u * (3 - 2 * u)
  e.shot = e.steep > 0.74 && e.lift > 0.5 && e.power > 0.42 ? 'heavy' : e.steep > 0.5 ? 'topspin' : 'drive'
}
const SHORT = 0.46 // metres: a racquet barely taken back is asking for a drop shot
const MIDDLE = 0.13, SPREAD = 0.25 // a serve hit straight still finishes a little across the body
/** Three ways to hit: 1 across the body, 0 the middle, -1 out to the racquet's side. null when the camera could not tell. */
export const lane = aim => aim == null ? null : aim > 0.4 ? 1 : aim < -0.4 ? -1 : 0
/** What the path of the hand does to the ball: softly down is a drop shot, firmly down through it cuts, up the back of it brushes, level drives. */
export const shotOf = (rise, power) => rise < -0.3 && power < 0.37 || rise < -0.16 && power < 0.3 ? 'drop' : rise < -0.34 ? 'slice' : rise > 0.84 && power < 0.5 ? 'lob' : rise > 0.3 ? 'topspin' : 'drive'
export const powerOf = v => Math.min(1, Math.max(0.15, 0.2 + (v - 2.1) / 6.5))
