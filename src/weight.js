// Body weight. Muscles take the body from pose to pose; this adds what they cannot stop: the chest arrives after the
// hips, landings travel up through the knees to the shoulders, loose arms swing on, and everything rocks a little before it settles.
const { exp, min, max, tanh, hypot } = Math
/** A springy part. z below 1 lets it run past its mark and come back. */
export class Part {
  constructor(w, z) { this.w = w; this.z = z; this.x = this.v = 0 }
  step(to, dt) { const n = max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.w * this.w * (to - this.x) - 2 * this.z * this.w * this.v) * h; this.x += this.v * h } return this.x }
}
const soft = (x, m) => m * tanh(x / m) // however hard the push, never further than a body bends
export class Weight {
  constructor() {
    const p = (w, z) => new Part(w, z)
    this.pitch = p(9, .45); this.roll = p(8.5, .45); this.twist = p(10, .36); this.lean = p(10, .5); this.tilt = p(9.5, .5); this.dip = p(17, .42)
    this.R = [p(11, .36), p(12, .36), p(11, .36)]; this.L = [p(9, .3), p(10, .3), p(9, .3)]
    this.yaw = null; this.turn = 0; this.vx = this.vz = null; this.ax = this.az = 0; this.o = { pitch: 0, roll: 0, twist: 0, lean: 0, tilt: 0, dip: 0, R: [0, 0, 0], L: [0, 0, 0] }
  }
  /** A foot, or both, coming down. v: how hard, in metres a second. on: -1 left foot, 1 right foot, 0 both. */
  land(v, on = 0) { v = min(1.4, v); this.dip.v -= v * .95; this.pitch.v += v * .65; this.roll.v += v * on * .45; this.R[1].v -= v * .8; this.L[1].v -= v * 1 }
  /** The ball pushing back through the strings. side: 1 forehand, -1 backhand. */
  hit(side, power) { const k = .5 + power; this.twist.v += side * .8 * k; this.pitch.v -= .28 * k; this.R[2].v += .7 * k; this.L[0].v -= .3 * k }
  /** vx, vz: speed over the court; face: which way the chest points; yaw: how far the trunk is wound up. */
  step(dt, { vx, vz, face, yaw }) {
    const o = this.o; if (!(dt > 0)) return o
    if (this.vx === null) { this.vx = vx; this.vz = vz; this.yaw = yaw }
    const q = 1 - exp(-dt * 22); this.ax += ((vx - this.vx) / dt - this.ax) * q; this.az += ((vz - this.vz) / dt - this.az) * q; this.turn += ((yaw - this.yaw) / dt - this.turn) * q; this.vx = vx; this.vz = vz; this.yaw = yaw
    const s = Math.sin(face), c = Math.cos(face), fw = this.ax * s - this.az * c, rt = this.ax * c + this.az * s
    o.lean = this.lean.step(fw > 0 ? soft(fw * .02, .27) : soft(fw * .017, .19), dt); o.tilt = this.tilt.step(soft(rt * .013, .13), dt) // the legs push, and you lean into it
    o.pitch = this.pitch.step(soft(-fw * .008, .1), dt); o.roll = this.roll.step(soft(-rt * .008, .1), dt); o.twist = this.twist.step(soft(-this.turn * .028, .11), dt) // the chest is left behind, then catches up
    o.dip = min(.006, max(-.07, this.dip.step(0, dt)))
    const hx = soft(-rt * .008, .1), hz = soft(fw * .008, .1), t = soft(-this.turn * .016, .06)
    ;[[this.R, o.R, 1], [this.L, o.L, 1.35]].forEach(([p, r, k]) => { r[0] = p[0].step((hx + t) * k, dt); r[1] = p[1].step(-hypot(hx, hz) * .25 * k, dt); r[2] = p[2].step(hz * k, dt); for (let i = 0; i < 3; i++) r[i] = min(.13, max(-.13, r[i])) })
    return o
  }
}
