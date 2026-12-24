// After the last point, shot by shot as television shows it: the winner jumps for joy, both meet at the net and shake hands, thank the umpire up in the chair, and then thank the stands.
import * as THREE from 'three'
import { move, length } from './moves.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, { sin, cos, PI, max, min, atan2, hypot } = Math
const J = 3.5, U = J + 6.7 // joy, then the net, then the umpire's chair
export const TIMES = { net: J, arrive: J + 2.1, shake: J + 2.5, part: J + 5.6, chair: U, first: U + 2.2, second: U + 4.4, bye: U + 6.2, clap: U + 9.5, end: U + 18.5, cup: U + 14.6, lift: U + 16.3, over: U + 26 }
const ARMS = ['uaR', 'faR', 'uaL', 'faL'], REC = new Float32Array(18), v0 = V(0, 0, 0)
/** The way an arm points when lifted `th` from hanging, forward and up, `out` to its side; the forearm is folded a further `fold`. */
const lifted = (m, th, out, fold) => [V(m * sin(out), -cos(out) * cos(th), -cos(out) * sin(th)), V(m * sin(out * .4), -cos(th + fold), -sin(th + fold)).normalize()]
export class Ceremony {
  constructor(me, opp, winner, on = {}, cup = null, umpire = null) { // cup: { trophy, paper } when a Slam has just been won
    Object.assign(this, { me, opp, winner, on, cup, umpire, t: 0, won: winner ? opp : me, lost: winner ? me : opp })
    for (const a of [me, opp]) { a.mood = 0; a.holding = a.serving = a.tossing = false; a.face = 0; a.smile = 0; a.extra = (p, loc, dt) => this.pose(a, p, loc) }
    this.put(this.won, .4 * this.won.s, 9.6 * this.won.s); this.put(this.lost, 0, 8 * this.lost.s)
  }
  get done() { return this.t > (this.cup ? TIMES.over : TIMES.end) }
  stop() {
    for (const a of [this.me, this.opp]) { a.extra = null; a.face = 0; a.smile = 0; a.h.pose.other = 0; a.h.pose.shapeR = null; a.gaze = null; a.h.racquet.visible = true }
    if (this.cup) for (const o of [this.cup.trophy, this.cup.paper.mesh]) o.removeFromParent(); this.cup?.paper.free(); this.seat(null)
  }
  /** Puts a player down somewhere, feet under the hips. */
  put(a, x, z) { a.place(x, z); const f = a.gait.f; f.R.x -= .07; f.L.x += .07; f.R.z += .03; f.L.z -= .03 }
  /** Turns a player towards a place on the court. */
  aim(a, x, z) { const dx = x - a.x, dz = z - a.z; a.face = a.m * atan2(a.s * dx, -a.s * dz) }
  step(dt) {
    const was = this.t, T = TIMES, t = this.t += dt, at = k => was < k && t >= k, foot = a => a.s > 0 ? .24 : -.5, // the shoulder that reaches up ends below the umpire's hand
      { won, lost, me, opp } = this, both = [me, opp]
    me.gaze = opp.gaze = null; lost.smile = t < T.net ? 0 : .72 * ss(T.arrive - .9, T.arrive, t); won.smile = 1
    // the last point is over: up in the air, and once more
    if (at(.3)) this.on.joy?.(); if (at(.02) || at(1.2)) won.jumpUp(); if (t < T.net) won.gaze = V(won.x + 1.6 * won.s * sin(t * 1.1), 2.6, won.z - 5 * won.s)
    if (at(T.net)) { this.on.cut?.(); for (const [a, x] of [[me, .05], [opp, -.05]]) { this.put(a, x, 3 * a.s); a.walk(x, .5 * a.s) } }
    if (t > T.net && t < T.part) { for (const a of both) if (a.z * a.s < .5) { a.z = .5 * a.s; a.vz = a.az = 0 } me.gaze = V(opp.x, 1.62, opp.z); opp.gaze = V(me.x, 1.62, me.z) } // no further than the net
    if (at(T.shake)) this.on.shake?.()
    if (at(T.part)) { me.walk(3, .8); opp.walk(2.8, -.8) }
    // the loser thanks the umpire first, the winner follows
    if (at(T.chair)) { this.on.cut?.(); this.put(lost, 4.75, .78 * lost.s); lost.walk(6.92, foot(lost)); this.put(won, 2.9, .95 * won.s); won.walk(5.6, .85 * won.s) }
    if (at(T.first + 1.15)) lost.walk(7.1, 5 * lost.s); if (at(T.second - 1.5)) won.walk(6.92, foot(won)); if (at(T.second + 1.2)) won.walk(6.3, 4.5 * won.s)
    if (t > T.chair && t < T.bye) for (const a of both) { const k = a === lost ? T.first : T.second; if (t < k + 1.1) { if (t > k - .7) this.aim(a, 7.7, 0); a.gaze = t > k - 1.3 ? V(7.45, 2.6, 0) : V(7.7, 1.9, 0) } }
    if (at(T.bye)) { this.on.cut?.(); this.put(lost, 2.2, 4.4 * lost.s); lost.face = 0; this.put(won, -7, 9 * won.s) } if (t > T.bye && t < T.clap) lost.face = [.25, -.55][+(t > T.bye + 1.7)]
    if (at(T.clap)) { this.on.cut?.(); this.on.applaud?.(); this.put(won, 0, 3.6 * won.s); this.put(lost, -9, 9 * lost.s); won.h.racquet.visible = false } // the racquet lies on the bench by now
    if (this.cup) {
      const c = this.cup; if (at(T.cup)) { this.on.cut?.(); this.put(me, 0, 3.4); me.face = 0; me.h.racquet.visible = false; this.put(opp, -2.6, -2.6); c.trophy.visible = true } if (at(T.lift)) { this.on.lift?.(); c.paper.mesh.visible = true }
      if (t > T.lift) c.paper.step(dt, 0, 3); if (t > T.cup) { me.face = opp.face = 0; this.seat(null); return }
    }
    // turn on the spot, a quarter at a time, so every side of the ground is thanked
    if (t > T.clap) won.face = [.12, .12, .85, -.8][min(3, (t - T.clap) / 2.15 | 0)]
    this.seat(t > T.first - 1.1 && t < T.bye ? t : null)
  }
  /** Lets a recording of a real person carry the arms and the trunk. `flip` swaps left and right. */
  play(p, name, t, w, { flip = false, arms = 'RL', trunk = 1 } = {}) {
    if (w <= 0) return; const r = move(name, t, REC), H = p.hang; if (!H) return
    H.w = max(H.w, w); for (let i = 0; i < 4; i++) { const n = ARMS[i][2]; if (!arms.includes(n)) continue; const j = (flip ? (i + 2) % 4 : i) * 3; H[ARMS[i]].lerp(v0.set(flip ? -r[j] : r[j], r[j + 1], r[j + 2]), w).normalize(); H[n] = 1; p['elbow' + n] = null }
    const m = flip ? -1 : 1, k = w * trunk; p.pitch += r[12] * k * .8; p.roll += r[13] * m * k; p.yaw += r[14] * m * k * .8; p.hipX += r[15] * m * k * .6; p.hipY += min(0, r[16]) * k; p.hipZ += r[17] * k * .6
  }
  /** Both arms flung up, or one. */
  up(p, n, th, out, fold) { const H = p.hang; if (!H) return; const [u, f] = lifted(n === 'R' ? 1 : -1, th, out, fold); H.w = 1; H[n] = 1; H['ua' + n].copy(u); H['fa' + n].copy(f); p['elbow' + n] = null }
  pose(a, p, loc) {
    const t = this.t, T = TIMES, right = a.m > 0, won = a === this.won // a left-hander keeps the racquet and shakes with the free hand
    const n = right ? 'R' : 'L'; p.shapeR = null; p.other = 0; p.hipY += .05 * (1 - a.gait.walk) * (t < T.net && won ? ss(2.2, 2.7, t) : 1) // at ease, on long legs
    if (t < T.net) return won ? this.joy(p, t) : null
    if (this.cup && t > T.cup) { if (a === this.me) { if (p.hang) p.hang.R = p.hang.L = 0; this.hoist(a, p, t) } return }
    if (t < T.bye) {
      // the racquet waits in the left hand until all the handshakes are over
      if (right) { p.other = 1; p.leftOn = 0; p.leftW = 0; p.leftAxis = V(-.2, -.75, .62).normalize() }
      const lifts = (d, k) => { const w = ss(d, d + .5, k) * ss(d + 1.5, d + .85, k); if (w > 0) { this.play(p, 'hello', .12 + (k - d) * 1.05, w, { flip: !right, arms: n, trunk: .35 }); if (right) p.rac.lerp(V(-.95, .2, .1), w).normalize(); else p.leftAxis = V(.95, .2, .1).normalize(); p['shape' + n] = 'open' } }
      if (a === this.opp) lifts(T.net + .35, t) // a hand up in greeting on the way in
      if (t < T.chair) {
        const k = ss(T.shake - .75, T.shake, t) * ss(T.part, T.part - .75, t); if (k <= 0) return
        const u = t - T.shake; this.play(p, a === this.me ? 'shake' : 'shakeB', .5 + .42 * max(0, u + .7), k * .9, { flip: !right, arms: '', trunk: .7 })
        this.clasp(a, p, loc(V(0, 1.1 + .036 * sin(max(0, u) * 9.5) * ss(0, .3, u) * ss(2.2, 1.5, u), .02 * a.s)), k, n); p.pitch += .08 * k + .05 * ss(.5, 1.1, u) * ss(2.3, 1.6, u) // and a nod with it
        return
      }
      const c = won ? T.second : T.first, k = ss(c - .75, c, t) * ss(c + 1.4, c + .65, t); if (k > 0) { this.clasp(a, p, loc(this.grip(a, t - c)), k, n); p.pitch -= .06 * k }
      return
    }
    if (t < T.clap) return won ? null : this.thanks(a, p, t - T.bye)
    if (won) this.salute(p, t - T.clap)
  }
  /** Where the umpire's hand and a player's meet. */
  grip(a, u) { return V(7.15, 1.97 + .025 * sin(max(0, u) * 10) * ss(0, .2, u) * ss(.9, .6, u), .13 * a.s - .06) }
  clasp(a, p, at, k, n) {
    const right = n === 'R'; if (p.hang) p.hang[n] = 1 - ss(0, .75, k)
    p['hand' + n].lerp(at, k); if (right) { p.rac.lerp(V(0, .97, -.25), k).normalize(); p.elbowR = V(.27, at.y - .1, -.02); p.shapeR = 'shake' } else { p.leftOn = 0; p.leftW = 0; p.rac.lerp(V(.2, -.75, .62), k).normalize(); p.leftAxis = V(0, .97, -.25).normalize(); p.elbowL = V(-.27, at.y - .1, -.02); p.shapeL = 'shake' }
  }
  /** Fists to the sky through two jumps, then whatever a very happy person did in the studio. */
  joy(p, t) {
    const w = ss(.08, .34, t) * ss(2.35, 1.75, t), pump = sin(t * 9) * .09 * ss(.4, .8, t)
    if (t > 1.75) this.play(p, 'joy', 2.6 + (t - 1.75), ss(1.75, 2.3, t), { trunk: .7 })
    if (w > 0) { const H = p.hang, keep = H && ARMS.map(k => H[k].clone()); this.up(p, 'R', .1 + 2.72 * w, .1 + .3 * w, .1 + .2 * w + pump); this.up(p, 'L', .1 + 2.6 * w, .1 + .34 * w, .1 + .3 * w - pump); if (keep && t > 1.75) ARMS.forEach((k, i) => H[k].lerp(keep[i], 1 - w).normalize()); p.pitch -= .12 * w }
    p.leftOn = 0; p.leftW = 0; p.shapeL = 'fist'; p.leftAxis = V(.35, .2, .9).normalize(); p.rac.lerp(V(-.25, .85, -.2), ss(.08, .4, t)).normalize()
  }
  /** The loser's goodbye: the free palm patting the strings, then a wave. */
  thanks(a, p, q) {
    const H = p.hang; if (H) H.R = H.L = 0; const wave = ss(1.25, 1.75, q), t = this.t
    const beat = (.5 + .5 * cos(t * 2 * PI * 2.7)) ** 1.6, hx = V(.17, 1.02, -.3), ax = V(-.62, .62, -.32).normalize(); p.handR.copy(hx); p.rac.copy(ax); p.face.set(.35, .1, -1).normalize(); p.elbowR = V(.36, 1.1, 0)
    const face = V(.35, .1, -1).addScaledVector(ax, -V(.35, .1, -1).dot(ax)).normalize(), pat = hx.clone().addScaledVector(ax, .44).addScaledVector(face, -(.05 + .13 * beat)), up = V(-.47 + .1 * sin(t * 6.2), 1.95, -.1)
    p.leftOn = 0; p.leftW = 0; p.handL.copy(pat.lerp(up, wave)); p.leftAxis = V(.75, .62, -.1).lerp(V(.95, .15, .1), wave).normalize(); p.elbowL = V(-.42, 1.05, -.05).lerp(V(-.5, 1.5, 0), wave); p.shapeL = wave > .5 ? 'open' : 'flat'; p.pitch -= .03
  }
  /** The winner's thank-you: both fists up, clapping above the head, then the recorded wave to another side. */
  salute(p, q) {
    p.leftOn = 0; p.leftW = 0; const H = p.hang; if (!H) return
    const wv = 4.15, L = length('arms'), clap = ss(1.75, 2.2, q) * ss(wv + .2, wv - .45, q), high = ss(.05, .8, q) * ss(wv + .7, wv - .1, q), again = ss(wv + L - .3, wv + L + .5, q)
    if (q > wv - .1 && again < 1) this.play(p, 'arms', q - wv, ss(wv - .1, wv + .5, q) * (1 - again), { trunk: .8 })
    const shake = .07 * sin(q * 8) * ss(.6, .9, q) * ss(1.9, 1.6, q), w = max(high, again); if (w > 0) { const keep = ARMS.map(k => H[k].clone()), base = high > 0 && q < 2 ? 0 : 1; for (const n of 'RL') this.up(p, n, .1 + 2.65 * w, .12 + .3 * w, .1 + .2 * w + shake); if (base && w < 1) ARMS.forEach((k, i) => H[k].lerp(keep[i], 1 - w).normalize()); p.pitch -= .08 * w }
    // open palms meeting above the forehead
    const c = max(clap, again); if (c > 0) { const beat = (.5 + .5 * cos(q * 2 * PI * 2.25)) ** 1.5, g = .035 + .15 * beat; H.R = H.L = 1 - c; p.handR.set(g, 1.98 + .03 * beat, -.27); p.handL.set(-g, 1.98 + .03 * beat, -.27); p.elbowR = V(.5, 1.62, -.22); p.elbowL = V(-.5, 1.62, -.22) }
    const open = max(c, ss(wv - .3, wv, q)); p.rac.set(-.95 * (1 - c), .25, .1 + .9 * c).normalize(); p.leftAxis = V(.95 * (1 - c), .25, .1 + .9 * c).normalize(); p.shapeR = p.shapeL = open > .3 ? c > .5 ? 'flat' : 'open' : 'fist'
  }
  /** The umpire leans out of the chair and reaches down to whoever is there. */
  seat(t) {
    const h = this.umpire; if (!h) return; const p = h.pose, r = this.sat ??= { pitch: p.pitch, yaw: p.yaw, roll: p.roll, hand: p.handR.clone(), rac: p.rac.clone() }, T = TIMES; if (t === null && !this.out) return
    p.pitch = r.pitch; p.yaw = r.yaw; p.roll = r.roll; p.handR.copy(r.hand); p.rac.copy(r.rac); p.elbowR = null; p.shapeR = null; this.out = t !== null; h.smile(0); if (t === null) return
    const k1 = ss(T.first - .85, T.first - .05, t) * ss(T.first + 1.45, T.first + .7, t), k2 = ss(T.second - .85, T.second - .05, t) * ss(T.second + 1.45, T.second + .7, t), k = max(k1, k2), a = k1 > k2 ? this.lost : this.won
    this.turned = (this.turned ?? 0) + ((t < T.first + 1.2 ? this.lost.s : this.won.s) - (this.turned ?? 0)) * .06
    p.pitch += .62 * k; p.roll += -.1 * k * this.turned; p.yaw += -.16 * k * this.turned + .12 * k; h.smile(.6 * ss(T.first - 1, T.first - .3, t)); h.root.updateWorldMatrix(true, false)
    p.handR.lerp(h.root.worldToLocal(this.grip(a, t - (a === this.lost ? T.first : T.second))), k); p.rac.lerp(V(0, .97, -.25), k).normalize(); if (k > .02) p.shapeR = 'shake'
  }
  /** Whoever fills the picture. */
  get subject() { const t = this.t, T = TIMES; return t < T.net ? this.won : t < T.bye ? null : t < T.clap ? this.lost : this.cup && t > T.cup ? this.me : this.won }
  /** Who the umpire looks at, if anyone. */
  get visitor() { const t = this.t, T = TIMES; return t > T.first - 1.1 && t < T.bye ? t < T.first + 1.2 ? this.lost : this.won : null }
  /** Both hands on the handles: a moment to look at it, then up above the head, and a turn to every side. */
  hoist(a, p, t) {
    const T = TIMES, g = this.cup.trophy, up = ss(T.lift - .35, T.lift + .55, t), w = g.userData.grip, sway = sin((t - T.lift) * 1.5) * up, y = 1.16 + .86 * up + .02 * sin(t * 3.1) * up, z = -.42 + .24 * up
    p.leftOn = 0; p.leftW = 0; p.other = 0; p.twirl = 0; p.handR.set(w, y, z); p.handL.set(-w, y, z); p.rac.set(0, 1, 0); p.leftAxis = V(0, 1, 0); p.shapeR = p.shapeL = 'grip'; p.elbowR = V(.5, 1.05 + .5 * up, .05); p.elbowL = V(-.5, 1.05 + .5 * up, .05); p.yaw += .3 * sway; p.roll += .04 * sway; p.pitch += .1 * (1 - up) - .1 * up
    const c = Math.cos(.3 * sway), s = Math.sin(.3 * sway); for (const h of [p.handR, p.handL]) { const x = h.x, q = h.z; h.x = x * c + q * s; h.z = q * c - x * s }
    a.gaze = up < .5 ? a.h.root.localToWorld(V(0, 1.2, -.5)) : a.h.root.localToWorld(V(.8 * sway, 2.1, -3)); g.position.copy(a.h.root.localToWorld(V(z * s, y - g.userData.gripY, z * c))); g.rotation.set(0, a.group.rotation.y + .3 * sway, 0)
  }
  /** Where a television director would put the camera. */
  camera(pos, look, tall) {
    const t = this.t, T = TIMES, s = tall ? 1.5 : 1, cut = k => t >= k && t < k + .05 ? 1 : 0
    if (t < T.net) { const a = this.won, z = a.s; pos.set(a.x + (1.5 - .12 * t) * z, 1.15, a.z - z * (5.3 - .22 * t) * s); look.set(a.x, 1.5, a.z); return t < .05 ? 1 : 0 }
    if (t < T.chair) { const q = ss(T.net + 1.2, T.shake + .6, t); pos.set(-6.6 + 3.7 * q, 1.62, 1.9 - .8 * q).multiplyScalar(s); pos.y = 1.62; look.set(.05, 1.12 + .06 * q, 0); return cut(T.net) }
    if (t < T.bye) { const d = t - T.chair, l = this.lost.s, k = ss(T.first + 1.2, T.second - .5, t); pos.set(6.1 - .1 * d, 1.5 + .02 * d, (3.5 - 7 * k) * l).multiplyScalar(1); pos.x -= 1.5 * sin(PI * k); if (tall) { pos.z *= 1.4 } look.set(7.05, 1.78, 0); return cut(T.chair) }
    if (t < T.clap) { const a = this.lost, z = a.s, d = t - T.bye; pos.set(a.x - (1.3 - .1 * d), 1.5, a.z - z * (3.9 - .08 * d) * s); look.set(a.x + .1, 1.32, a.z); return cut(T.bye) }
    if (this.cup && t > T.cup) { const d = t - T.cup, m = this.me; pos.set(m.x + .9 - .13 * d, 1.25 + .02 * d, m.z - (2.5 + .13 * d) * s); look.set(m.x, 1.42 + .12 * ss(T.lift - .3, T.lift + .8, t), m.z); return cut(T.cup) }
    const a = this.won, d = (t - T.clap) * .05, z = a.s; pos.set(a.x - (1.5 - d * 2) * s, 1.35, a.z - z * (4.5 - d) * s); look.set(a.x + .1, 1.4, a.z); return cut(T.clap)
  }
}
