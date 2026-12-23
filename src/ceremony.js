// After the last point: both players walk to the net, shake hands, then turn and applaud the stands.
import * as THREE from 'three'
const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, { sin, cos, PI, max, min } = Math
export const TIMES = { arrive: 2.1, shake: 2.5, part: 5.6, clap: 7.9, end: 16, cup: 11.6, lift: 13.3, over: 23 }
export class Ceremony {
  constructor(me, opp, winner, on = {}, cup = null) { // cup: { trophy, paper } when a Slam has just been won
    Object.assign(this, { me, opp, winner, on, cup, t: 0, said: 0 })
    for (const [a, x] of [[me, .05], [opp, -.05]]) { a.mood = 0; a.holding = a.serving = a.tossing = false; a.place(x, 3 * a.s); a.face = 0; a.walk(x, .5 * a.s); a.extra = (p, loc, dt) => this.pose(a, p, loc) }
  }
  get done() { return this.t > (this.cup ? TIMES.over : TIMES.end) }
  stop() { for (const a of [this.me, this.opp]) { a.extra = null; a.face = 0; a.h.pose.other = 0; a.gaze = null } if (this.cup) { this.me.h.racquet.visible = true; this.me.h.pose.shapeR = null; for (const o of [this.cup.trophy, this.cup.paper.mesh]) o.removeFromParent(); this.cup.paper.free() } }
  step(dt) {
    const was = this.t, T = TIMES, t = this.t += dt, at = k => was < k && t >= k
    this.me.gaze = this.opp.gaze = null
    if (t < T.part) for (const a of [this.me, this.opp]) if (a.z * a.s < .5) { a.z = .5 * a.s; a.vz = a.az = 0 } // no further than the net
    if (t < T.part) { this.me.gaze = V(this.opp.x, 1.62, this.opp.z); this.opp.gaze = V(this.me.x, 1.62, this.me.z) }
    if (at(T.shake)) this.on.shake?.()
    if (at(T.part)) { this.me.walk(1.1, 3.3); this.opp.walk(1, -3.6) }
    if (at(T.clap)) this.on.applaud?.()
    if (this.cup) {
      const c = this.cup; if (at(T.cup)) { this.on.cut?.(); this.me.place(0, 3.4); this.me.face = 0; this.me.h.racquet.visible = false; this.opp.place(-2.6, -2.6); c.trophy.visible = true } if (at(T.lift)) { this.on.lift?.(); c.paper.mesh.visible = true }
      if (t > T.lift) c.paper.step(dt, 0, 3); if (t > T.cup) { this.me.face = 0; this.opp.face = 0; return }
    }
    // turn on the spot, a quarter at a time, so every side of the ground is thanked
    if (t > T.part + 2.2) for (const [a, d] of [[this.me, 1], [this.opp, -1]]) a.face = d * [0, .9, -.9][min(2, (t - T.clap) / 2.6 | 0)] * (t > T.clap ? 1 : 0)
  }
  pose(a, p, loc) {
    const t = this.t, T = TIMES, right = a.m > 0 // a left-hander keeps the racquet and shakes with the free hand
    const k = ss(T.shake - .7, T.shake, t) * ss(T.part - .15, T.part - .75, t)
    // the racquet waits in the left hand until the handshake is over
    p.other = right && t < T.part + .5 ? 1 : 0
    if (p.other) { const w = 1; p.leftOn = 0; p.leftW = 0; p.leftAxis = V(-.2, -.75, .62).normalize(); p.handL.lerp(V(-.27, .84, -.1), w * k) }
    if (k > 0) {
      const grip = loc(V(0, 1.1 + .035 * sin(max(0, t - T.shake) * 9.5) * ss(T.shake, T.shake + .3, t) * ss(T.shake + 2.2, T.shake + 1.5, t), .02 * a.s)), n = right ? 'handR' : 'handL'; grip.x += right ? .014 : -.014
      p[n].lerp(grip, k); if (right) { p.rac.lerp(V(0, .97, -.25), k).normalize(); p.elbowR = V(.27, 1.02, -.02); p.shapeR = 'shake' } else { p.rac.lerp(V(.2, -.75, .62), k).normalize(); p.leftAxis = V(0, .97, -.25).normalize(); p.elbowL = V(-.27, 1.02, -.02); p.shapeL = 'shake' }
      p.pitch += .1 * k
    } else p.shapeR = null
    if (this.cup && a === this.me && t > T.cup) return this.hoist(a, p, t)
    // applause: the racquet held across the chest, the free palm patting the strings
    const c = ss(T.clap - .3, T.clap + .4, t), wave = a === (this.winner ? this.opp : this.me) ? ss(T.clap + 2.5, T.clap + 3, t) * ss(T.clap + 6, T.clap + 5.4, t) : 0
    if (c > 0) {
      const beat = (.5 + .5 * cos(t * 2 * PI * 2.7)) ** 1.6, hx = V(.17, 1.02, -.3), ax = V(-.62, .62, -.32).normalize()
      p.handR.lerp(hx, c); p.rac.lerp(ax, c).normalize(); p.face.lerp(V(.35, .1, -1), c).normalize(); p.elbowR = V(.36, 1.1, 0)
      const face = V(.35, .1, -1).addScaledVector(ax, -V(.35, .1, -1).dot(ax)).normalize(), pat = hx.clone().addScaledVector(ax, .44).addScaledVector(face, -(.05 + .13 * beat)), up = V(-.36 + .09 * sin(t * 6.5), 1.93, -.16)
      p.leftOn = 0; p.leftW = 0; p.handL.lerp(pat.lerp(up, wave), c); p.leftAxis = V(.75, .62, -.1).lerp(V(.95, .15, .1), wave).normalize(); p.elbowL = V(-.42, 1.05, -.05).lerp(V(-.5, 1.5, 0), wave); p.shapeL = wave > .5 ? 'open' : 'flat'; p.pitch -= .03 * c
    }
  }
  /** Both hands on the handles: a moment to look at it, then up above the head, and a turn to every side. */
  hoist(a, p, t) {
    const T = TIMES, g = this.cup.trophy, up = ss(T.lift - .35, T.lift + .55, t), w = g.userData.grip, sway = sin((t - T.lift) * 1.5) * up, y = 1.16 + .86 * up + .02 * sin(t * 3.1) * up, z = -.42 + .24 * up
    p.leftOn = 0; p.leftW = 0; p.other = 0; p.twirl = 0; p.handR.set(w, y, z); p.handL.set(-w, y, z); p.rac.set(0, 1, 0); p.leftAxis = V(0, 1, 0); p.shapeR = p.shapeL = 'grip'; p.elbowR = V(.5, 1.05 + .5 * up, .05); p.elbowL = V(-.5, 1.05 + .5 * up, .05); p.yaw += .3 * sway; p.roll += .04 * sway; p.pitch += .1 * (1 - up) - .1 * up
    const c = Math.cos(.3 * sway), s = Math.sin(.3 * sway); for (const h of [p.handR, p.handL]) { const x = h.x, q = h.z; h.x = x * c + q * s; h.z = q * c - x * s }
    a.gaze = up < .5 ? a.h.root.localToWorld(V(0, 1.2, -.5)) : a.h.root.localToWorld(V(.8 * sway, 2.1, -3)); g.position.copy(a.h.root.localToWorld(V(z * s, y - g.userData.gripY, z * c))); g.rotation.set(0, a.group.rotation.y + .3 * sway, 0)
  }
  /** Where a television director would put the camera. */
  camera(pos, look, tall) {
    const t = this.t, T = TIMES, s = tall ? 1.5 : 1
    if (t < T.part + 1.3) { const q = ss(1.2, T.shake + .6, t); pos.set(-6.6 + 3.7 * q, 1.62, 1.9 - .8 * q).multiplyScalar(s); pos.y = 1.62; look.set(.05, 1.12 + .06 * q, 0); return t < .05 ? 1 : 0 }
    if (this.cup && t > T.cup) { const d = t - T.cup, m = this.me; pos.set(m.x + .9 - .13 * d, 1.25 + .02 * d, m.z - (2.5 + .13 * d) * s); look.set(m.x, 1.42 + .12 * ss(T.lift - .3, T.lift + .8, t), m.z); return d < .05 ? 1 : 0 }
    const a = this.winner ? this.opp : this.me, d = (t - T.part) * .045, z = a.s; pos.set(a.x - (1.7 - d * 2) * s, 1.5, a.z - z * (4.3 - d) * s); look.set(a.x + .15, 1.22, a.z); return t < T.part + 1.35 ? 1 : 0
  }
}
