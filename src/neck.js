// How a relaxed person turns to look at something: the head goes first, the neck follows a moment later, and the chest gives a little, last of all.
// Each part has its own weight, its own top speed and its own soft end stop, so no two ever move as one.
import { spring } from './gait.js'
const { abs, sign, tanh, max, min, exp, PI } = Math, TAU = 2 * PI
/** Free in the middle, then ever harder to turn, and never past `m`. */
export const ease = (x, m, free = .55) => { const a = abs(x), k = m * free; return a <= k ? x : sign(x) * (k + (m - k) * tanh((a - k) / (m - k))) }
/** A joint chasing its aim: starts gently, ends gently, never faster than `top` radians a second. */
export const chase = (o, to, w, top, dt) => { const r = top * 2.72 / w, x = o.x, v = o.v, most = top * 15 * dt; spring(o, x + min(r, max(-r, to - x)), w, dt); if (abs(o.v - v) > most) { o.v = v + sign(o.v - v) * most; o.x = x + (v + o.v) / 2 * dt } return o.x } // nor does it gather speed all at once
const unwind = (o, near) => { const k = Math.round((o.x - near) / TAU) * TAU; if (k) o.x -= k }
export const LIMIT = { yaw: 1.22, up: .62, down: .58, roll: .42, neck: .62, skull: .72, chest: .17 }
export class Neck {
  /** g: where you turn your own head {yaw, pitch, roll}, radians. What the chest gives for it. */
  chest(dt, g) {
    const c = this.c ??= { y: { x: 0, v: 0 }, p: { x: 0, v: 0 }, r: { x: 0, v: 0 } }
    if (dt) { chase(c.y, LIMIT.chest * tanh((g?.yaw || 0) * 1.15), 4.8, 1.1, dt); chase(c.p, -.09 * tanh((g?.pitch || 0) * 1.6), 4, .7, dt); chase(c.r, .16 * ease(g?.roll || 0, .5), 4.2, .7, dt) } return c
  }
  /** chest: which way it faces. yaw: where the thing to look at is, away from that. pitch: above (+) or below the horizon. tilt: the chest's own roll. */
  look(dt, chest, yaw, pitch, tilt, bend, g) {
    const Y = ease(yaw + (g?.yaw || 0), LIMIT.yaw), side = abs(Y) / LIMIT.yaw, P0 = pitch + (g?.pitch || 0) * .95, P = P0 > 0 ? ease(P0, max(.3, LIMIT.up - .2 * side - max(0, bend) * .3)) : ease(P0, LIMIT.down - .14 * side), R = ease(tilt * .3 + (g?.roll || 0) * .8, LIMIT.roll) // turned far round, there is less nod left
    const n = this.n, h = this.h, set = !dt || !h, o = x => ({ x, v: 0 })
    if (set) { this.h = { y: o(chest + Y), p: o(P), r: o(R) }; this.n = { y: o(chest + Y * .42), p: o(P * .4), r: o(R * .5) } }
    else {
      for (const j of [n.y, h.y]) unwind(j, chest)
      chase(h.y, chest + Y, 16, 6.6, dt); chase(h.p, P - .05 * min(1, abs(h.y.v) / 4), 13, 5, dt); chase(h.r, R + .05 * Y, 8, 2.6, dt) // eyes hold the head steady in space; on a quick turn the chin dips a touch, and it tips slightly into the turn
      chase(n.y, chest + (h.y.x - chest) * .45, 14, 4.6, dt); chase(n.p, h.p.x * .42 - bend * .3, 11, 3, dt); chase(n.r, h.r.x * .5 + tilt * .3, 7, 2, dt)
    }
    const N = ease(this.n.y.x - chest, LIMIT.neck), H = ease(N + ease(this.h.y.x - chest - N, LIMIT.skull, .7), 1.3, .85)
    return { neck: { yaw: chest + N, pitch: this.n.p.x, roll: this.n.r.x }, head: { yaw: chest + H, pitch: this.h.p.x, roll: this.h.r.x } }
  }
}
/** What your own head does, cleaned of what is only your way of sitting in front of the camera: it learns your straight ahead, and forgets it slowly. */
export class Glance {
  constructor() { this.n = 0; this.mid = { yaw: 0, pitch: 0, roll: 0 }; this.o = { yaw: 0, pitch: 0, roll: 0 }; this.w = { x: 0, v: 0 } }
  to(dt, look, on = 1) {
    if (look && dt) { this.n += dt; const settle = 1 / max(.12, min(this.n, 14)), calm = max(0, 1 - Math.hypot(look.yaw - this.mid.yaw, look.pitch - this.mid.pitch) / .35), k = 1 - exp(-dt * (this.n < 1 ? settle : settle * calm)); for (const a in this.mid) this.mid[a] += (look[a] - this.mid[a]) * k; this.last = look }
    if (dt) spring(this.w, look ? on : 0, look ? 7 : 4, dt)
    const gain = { yaw: 1.15, pitch: 1.05, roll: .9 }; for (const a in this.o) { const d = this.last ? this.last[a] - this.mid[a] : 0; this.o[a] = this.w.x * gain[a] * sign(d) * Math.sqrt(d * d + .0016) * max(0, 1 - .0016 / (d * d + .0016)) } // a tremble of a degree or two is not a look
    return this.o
  }
}
