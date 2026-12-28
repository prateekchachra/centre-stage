// The match camera. Behind the player and a little above, as on television, until the ball goes high: then it looks up, opens out and steps back, so the ball stays in the picture and the player under it does too.
const { min, max, abs, atan2, hypot, tan, atan, exp, PI } = Math, D = PI / 180, clamp = (v, a, b) => min(b, max(a, v))
export class Framing {
  constructor() { this.up = 0; this.high = 0; this.side = 0 }
  /** Where to stand, where to look and how wide. ball: as drawn now. next: where it will be in a moment. */
  aim(dt, { me, ball, next, live, aspect, back }) {
    const tall = aspect < 1, slim = tall ? clamp((1.1 - aspect) / .5, 0, 1) : 0, nar = 1.5 * slim, base = 47 + 15 * slim, // half of a shared screen is only a little slim, a phone held upright very much so
      hs = this.high
    const P = { x: me.x * .78, y: 2.45 + nar * .5 - .75 * hs, z: min(me.z + 4.6 + nar + 1.7 * hs, back) }, L = { x: me.x * .34 + ball.x * .06, y: .38, z: -3.2 }
    const flat = hypot(L.x - P.x, L.z - P.z), pitch = atan2(L.y - P.y, flat) / D, yaw = atan2(L.x - P.x, P.z - L.z) / D
    const rise = p => atan2(p.y - P.y, max(.6, hypot(p.x - P.x, p.z - P.z))) / D, turn = p => atan2(p.x - P.x, max(.6, P.z - p.z)) / D
    const seen = live ? [ball, next].filter(p => p && P.z - p.z > .5) : [], top = seen.reduce((a, p) => max(a, rise(p)), -90)
    // how far above the usual picture the ball is, with room to spare
    const need = max(0, top + 5 - (pitch + base / 2)), hips = rise({ x: me.x, y: .75, z: me.z }), knees = rise({ x: me.x, y: .1, z: me.z })
    const ease = (k, v, up, down) => this[k] += (v - this[k]) * (1 - exp(-dt * (v > this[k] ? up : down)))
    const was = this.up; ease('up', need, 11, 2.6); this.up = min(this.up, was + 85 * dt); // a ball bouncing past you at the lens never makes the camera whip up after it
    ease('high', clamp(need / 16, 0, 1), 5, 1.8)
    // first tilt while the legs stay in, then open out, and only then let the legs go: the ball matters most
    const tilt = clamp(knees - 1 - (pitch - base / 2), 0, this.up), left = this.up - tilt, wide = min(left, tall ? 12 : 17), rest = left - wide, fov = base + wide, look = clamp(pitch + tilt + wide / 2 + rest, -30, 62)
    // and sideways, the same with less of it
    const half = atan(tan(fov / 2 * D) * aspect) / D, out = seen.reduce((a, p) => { const o = turn(p) - yaw, e = max(0, abs(o) - half + 4); return e > abs(a) ? e * Math.sign(o) : a }, 0)
    const own = turn({ x: me.x, z: me.z }) - yaw, room = max(0, half - 5 - abs(own)); this.side += (clamp(out, -room - abs(own), room + abs(own)) - this.side) * (1 - exp(-dt * 7))
    const a = (yaw + this.side) * D, far = 12; L.x = P.x + Math.sin(a) * far; L.z = P.z - Math.cos(a) * far; L.y = P.y + tan(look * D) * far
    return { P, L, fov, quick: clamp(this.up / 8, 0, 1) }
  }
}
