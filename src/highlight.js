// The slow-motion look back at a winner. While a point is played every joint, both racquets and the ball are written down;
// afterwards the match holds still and the last shot is shown again, first close to the player, then from where the ball landed.
const MAX = 520, GAP = 1 / 70, { min, max, abs, sign, hypot, floor } = Math
const nodesOf = a => { const o = []; a.h.root.traverse(n => n.isBone && o.push(n)); return [...o, a.h.racquet] }
const HEAD = 12 // group x y z, turn, both shoes, where the player stands
export class Recorder {
  constructor(actors) { this.A = actors; this.N = actors.map(nodesOf); this.clear() }
  clear() { this.f = []; this.i = 0; this.last = -9 }
  get size() { return this.f.length }
  /** k-th frame, oldest first */
  at(k) { return this.f[(this.i + k) % this.f.length] }
  take(t, ball) {
    if (t < this.last) this.clear(); if (t - this.last < GAP) return; this.last = t
    let r = this.f[this.i]; if (this.f.length < MAX) { r = { t: 0, b: [0, 0, 0], p: this.N.map(n => new Float32Array(HEAD + n.length * 7)) }; this.f.push(r) } else this.i = (this.i + 1) % MAX
    r.t = t; r.b = [ball.x, ball.y, ball.z]
    this.A.forEach((a, j) => { const p = r.p[j], g = a.group.position, F = a.gait.f; p.set([g.x, g.y, g.z, a.group.rotation.y, F.R.x, F.R.y, F.R.z, F.L.x, F.L.y, F.L.z, a.x, a.z]); this.N[j].forEach((n, k) => { n.position.toArray(p, HEAD + k * 7); n.quaternion.toArray(p, HEAD + k * 7 + 3) }) })
  }
  /** Puts everybody back where they were at time t, between two frames if need be, and says where the ball was. */
  show(t) {
    let a = 0, z = this.size - 1; while (z - a > 1) { const m = (a + z) >> 1; this.at(m).t <= t ? a = m : z = m }
    const A = this.at(a), B = this.at(z), u = B.t > A.t ? min(1, max(0, (t - A.t) / (B.t - A.t))) : 1, mix = (x, y) => x + (y - x) * u
    this.A.forEach((c, j) => {
      const p = A.p[j], q = B.p[j], h = Array.from({ length: HEAD }, (_, k) => mix(p[k], q[k])), F = c.gait.f
      const turn = ((q[3] - p[3] + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
      c.group.position.set(h[0], h[1], h[2]); c.group.rotation.y = p[3] + turn * u; F.R.x = h[4]; F.R.y = h[5]; F.R.z = h[6]; F.L.x = h[7]; F.L.y = h[8]; F.L.z = h[9]; c.x = h[10]; c.z = h[11]
      this.N[j].forEach((n, k) => {
        const o = HEAD + k * 7, s = p[o + 3] * q[o + 3] + p[o + 4] * q[o + 4] + p[o + 5] * q[o + 5] + p[o + 6] * q[o + 6] < 0 ? -1 : 1
        n.position.set(mix(p[o], q[o]), mix(p[o + 1], q[o + 1]), mix(p[o + 2], q[o + 2]))
        n.quaternion.set(mix(p[o + 3], q[o + 3] * s), mix(p[o + 4], q[o + 4] * s), mix(p[o + 5], q[o + 5] * s), mix(p[o + 6], q[o + 6] * s)).normalize()
      })
    })
    return A.b.map((v, k) => mix(v, B.b[k]))
  }
}
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export class Highlight {
  /** hit: match time of the strike; serve: starts earlier, to show the trophy pose */
  constructor(rec, { hit, serve, hooks = {} }) {
    this.rec = rec; this.hit = hit; this.hooks = hooks; this.end = rec.at(rec.size - 1).t; this.first = rec.at(0).t; this.live = this.end
    let land = this.end; for (let k = 1; k < rec.size - 1; k++) { const p = rec.at(k - 1).b[1], q = rec.at(k), n = rec.at(k + 1).b[1]; if (q.t > hit + .12 && q.b[1] < .16 && q.b[1] <= p && q.b[1] <= n) { land = q.t; break } }
    this.shots = [[max(this.first, hit - (serve ? 1.15 : .8)), hit + (serve ? .66 : .42)], [max(hit + .1, land - .75), min(this.end, land + .4)]]
    this.t = this.shots[0][0]; this.n = 0; this.cut = true; this.ball = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }; this.old = null; this.done = false
    const near = t => { let b = rec.at(0); for (let k = 0; k < rec.size; k++) if (abs(rec.at(k).t - t) < abs(b.t - t)) b = rec.at(k); return b }
    this.from = near(hit); this.to = near(land); this.side = sign(this.from.b[0] - this.from.p[0][10]) || 1; this.tall = serve ? .35 : 0
  }
  rate() { return this.n ? .5 : .5 - .3 * ss(-.32, -.08, this.t - this.hit) + .12 * ss(.12, .3, this.t - this.hit) }
  step(dt) {
    const was = this.t; this.cut = false; this.t += dt * this.rate(); if (!this.n && was < this.hit && this.t >= this.hit) this.hooks.strike?.()
    if (this.t >= this.shots[this.n][1]) { if (this.n) { this.stop(); return } this.n = 1; this.t = this.shots[1][0]; this.cut = true; this.old = null; this.hooks.cut?.() }
    const p = this.rec.show(this.t), b = this.ball, v = this.t - was; if (this.old && v > 0) { b.vx = (p[0] - b.x) / v; b.vy = (p[1] - b.y) / v; b.vz = (p[2] - b.z) / v }
    b.x = p[0]; b.y = p[1]; b.z = p[2]; this.old = p
  }
  /** The match goes on from exactly the pose it was holding. */
  stop() { if (this.done) return; this.rec.show(this.live); this.done = true }
  /** Where to film from; returns the angle of view. */
  camera(P, L, tall) {
    const s = this.shots[this.n], u = (this.t - s[0]) / (s[1] - s[0]), S = this.side, A = this.from.p[0], x = A[10], z = A[11], b = this.ball
    if (!this.n) { const a = .62 + .3 * u, d = (tall ? 5.2 : 4.1) + this.tall * 2.6 - .4 * u; P.set(x + S * Math.sin(a) * d, 1.05 + .25 * u, max(.7, z - Math.cos(a) * d)); const me = this.rec.A[0]; L.set(me.x + S * .22, 1.16 + this.tall, me.z - .1); return tall ? 48 : 40 /* they may still be running into the picture */ }
    const q = this.to.b, w = q[0] > 0 ? -1 : 1; P.set(q[0] + w * (1.7 - .3 * u), .62, q[2] - 3.1 + .3 * u); const k = min(1, 5 / hypot(b.x - P.x, b.z - P.z)); L.set(q[0] + (b.x - q[0]) * k, .5 + (b.y - .5) * .6 * k, q[2] + (b.z - q[2]) * k); return tall ? 56 : 42
  }
}
