// What players do between points: a fist to the crowd, a ball asked of a ball kid, strings put straight, a brow wiped. It never holds up play, and your own movements on camera come first.
import * as THREE from 'three'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { sin, cos, abs, min, max, PI, hypot, atan2 } = Math, ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, G = 9.81, R = .033
export const LONG = { raise: 2.1, roar: 1.9, pump: 1.7, sky: 1.9, strings: 3, wipe: 2.3, twirl: 1.8, blow: 1.9, ball: 4 }
const THROW = .85, REACH = .62 // when the kid lets go; how far in front of the shoulder the hand waits
/** Picks for this point: what the winner and the loser do at once, and what each does on the way back. `rnd` gives 0 to 1. */
export function choose(size, server, w, rnd = Math.random) {
  const one = l => l[min(l.length - 1, rnd() * l.length | 0)], now = [null, null], then = [null, null]
  if (size > .45 && rnd() < .35 + size * .6) now[w] = one(size > .75 ? ['raise', 'roar', 'raise', 'pump'] : ['pump', 'raise', 'pump'])
  if (size > .6 && rnd() < .45) now[1 - w] = 'sky'
  for (const i of [0, 1]) then[i] = i === server && rnd() < .6 ? 'ball' : rnd() < .72 ? one(['strings', 'strings', 'wipe', 'twirl', 'blow']) : null
  return { now, then }
}
/** A ball kid's throw: from `a` to `b` in `T` seconds, with one bounce on the way when `low`. `u` runs 0 to 1. */
export function thrown(a, b, T, u, low, out = V()) {
  out.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u); const arc = (y0, y1, t, s) => y0 + (y1 - y0) * s + .5 * G * t * t * s * (1 - s)
  out.y = low ? u < .62 ? arc(a.y, R, T * .62, u / .62) : arc(R, b.y, T * .38, (u - .62) / .38) : arc(a.y, b.y, T, u); return out
}
export class Habits {
  /** A: both players. spare(): a ball to throw. on: { bounce(at, v), catch(at) } */
  constructor(A, spare, on = {}) { this.A = A; this.spare = spare; this.on = on; this.act = [null, null]; this.next = [[], []]; A.forEach((a, i) => { a.habit = (p, loc) => this.pose(i, a, p, loc) }) }
  stop() { for (const i of [0, 1]) this.end(i); this.next = [[], []]; if (this.kid) { this.kid.stand(0); this.kid = null } }
  end(i) { const q = this.act[i], a = this.A[i]; if (!q) return; this.act[i] = null; if (q.saw) a.gaze = null; if (q.k === 'twirl') a.h.pose.twirl = 0; if (q.k === 'ball') { this.spare().visible = false; q.kid?.stand(0) } }
  start(i, k) { if (!k) return; this.end(i); this.act[i] = { k, t: 0, i } }
  /** The point is over: a fist once the winning swing has run out, and something on the way back. */
  point(w, size, server, rnd) { this.stop(); const c = choose(size, server, w, rnd); this.next = [0, 1].map(i => [c.now[i] && { k: c.now[i], t: .12 }, c.then[i] && { k: c.then[i], t: 1.25 + size * .9 }].filter(Boolean)); return c }
  /** free: nobody is playing. kids: the ball kids standing behind the baselines. */
  update(dt, free, kids = []) {
    this.kids = kids; if (!free && (this.act[0] || this.act[1] || this.next[0].length || this.next[1].length)) this.stop()
    for (const i of [0, 1]) {
      const a = this.A[i], L = this.next[i]; for (const n of L) n.t -= dt
      if (L[0]?.t <= 0 && !a.stroke && !this.act[i]) this.start(i, L.shift().k) // a swing is finished first, and one thing done before the next
      const q = this.act[i]; if (!q) continue; q.t += dt; q.w = ss(0, .6, q.t) * ss(LONG[q.k], LONG[q.k] - .65, q.t)
      const wk = a.gait?.walk || 0; q.w *= 1 - (a.tw || 0) * (1 - wk); if (a.stroke || q.t >= LONG[q.k] || a.holding && q.k !== 'ball') { q.gone = (q.gone || 0) + dt; q.w *= ss(.3, 0, q.gone); if (q.gone > .3 || q.t >= LONG[q.k]) { this.end(i); continue } }
      if (q.k === 'ball') this.fetch(a, q, dt); a.gaze = q.see && q.w > .3 ? q.see : q.saw ? null : a.gaze; if (q.see) q.saw = true
    }
  }
  fetch(a, q, dt) {
    const ball = this.spare(); q.kid ??= this.kids.filter(k => k.at.z * a.s > 0).sort((m, n) => hypot(m.at.x - a.x, m.at.z - a.z) - hypot(n.at.x - a.x, n.at.z - a.z))[0]; if (!q.kid) return this.end(q.i)
    const k = q.kid, hand = a.h.root.localToWorld(a.h.palmSpot()); this.kid = k; k.stand(ss(.25, .6, q.t) * ss(THROW + 1, THROW + .5, q.t), ss(THROW - .16, THROW + .05, q.t), a)
    if (q.t < THROW) { ball.visible = false; q.see = V(k.at.x, 1.5, k.at.z); return }
    q.from ??= k.hand(); q.T ??= .5 + .075 * hypot(q.from.x - hand.x, q.from.z - hand.z); q.low ??= hypot(q.from.x - hand.x, q.from.z - hand.z) > 4
    const u = (q.t - THROW) / q.T; ball.visible = q.t < LONG.ball - .55 && !a.holding; ball.scale.setScalar(1)
    if (u < 1) { thrown(q.from, hand, q.T, u, q.low, ball.position); if (q.low && u > .62 && !q.hit) { q.hit = true; this.on.bounce?.(ball.position, 4) } q.see = ball.position.clone() } else { if (!q.got) { q.got = q.t; this.on.catch?.(ball.position) } ball.position.copy(hand); q.see = q.t < q.got + .5 ? hand : null }
  }
  pose(i, a, p, loc) {
    const q = this.act[i], w = q?.w; if (!(w > 0)) return; const t = q.t, H = p.hang, hold = (n, k = w) => { if (H) H[n] = 1 - k }
    const left = (to, el, ax, shape, k = w) => { hold('L', k); p.leftOn = 0; p.leftW *= 1 - k; p.handL.lerp(to, k); p.elbowL = p.elbowL ? V().copy(p.elbowL).lerp(el, k) : el; p.leftAxis = V().copy(p.leftAxis || ax).lerp(ax, k).normalize(); if (k > .25) p.shapeL = shape }
    const right = (to, el, rac, k = w) => { hold('R', k); p.handR.lerp(to, k); p.elbowR = p.elbowR ? V().copy(p.elbowR).lerp(el, k) : el; p.rac.lerp(rac, k).normalize() }
    const beat = sin(max(0, t - .45) * 11) * ss(.45, .6, t) * ss(1.5, 1.1, t)
    if (q.k === 'raise') { left(V(-.29, 1.93 + .05 * beat, -.24), V(-.46, 1.62, -.12), V(.35, .2, .9).normalize(), 'fist'); p.pitch -= .07 * w }
    else if (q.k === 'pump') { left(V(-.24, 1.3 - .09 * beat, -.36), V(-.4, 1.08, -.05), V(.8, .2, -.55).normalize(), 'fist'); p.pitch += (.08 + .04 * beat) * w }
    else if (q.k === 'roar') { left(V(-.33, 1.26 - .06 * beat, -.33), V(-.5, 1.12, -.02), V(.75, .25, -.6).normalize(), 'fist'); right(V(.34, 1.22 - .06 * beat, -.32), V(.5, 1.1, -.02), V(-.1, .9, -.42).normalize()); p.pitch += .15 * w; p.hipY -= .03 * w }
    else if (q.k === 'sky') { q.see = a.h.root.localToWorld(V(.3, 3.6, -3)); p.pitch -= .1 * w } // how did that go out?
    else if (q.k === 'strings') {
      const rac = V(-.66, .56, -.36).normalize(), hx = V(.2, 1.04, -.3), face = V(.35, .1, -1).addScaledVector(rac, -V(.35, .1, -1).dot(rac)).normalize(), at = hx.clone().addScaledVector(rac, .46 + .05 * sin(t * 1.7)).addScaledVector(face, .02).add(V(.012 * sin(t * 9), .02 * sin(t * 2.6), 0))
      right(hx, V(.38, 1.08, .02), rac); p.face.lerp(face, w).normalize(); left(at.clone().addScaledVector(face, -.05), V(-.46, 1.08, -.04), V(.72, .6, -.2).normalize(), 'relax'); q.see = a.h.root.localToWorld(at); p.pitch += .07 * w
    } else if (q.k === 'wipe') { const s = ss(.65, 1.6, t); left(V(-.17 + .24 * s, 1.72, -.24), V(-.44, 1.52, -.2), V(.25, .95, -.1).normalize(), 'relax'); p.pitch += .06 * w }
    else if (q.k === 'blow') { left(V(-.03, 1.565, -.275), V(-.36, 1.22, -.16), V(.7, .55, .25).normalize(), 'fist'); p.pitch += .05 * w }
    else if (q.k === 'twirl') { right(V(.17, 1.02, -.38), V(.36, 1.06, .02), V(-.16, .72, -.66).normalize()); p.twirl = 4 * PI * ss(.35, 1.45, t) }
    else if (q.k === 'ball' && q.kid) {
      const got = q.got ?? 9, pocket = ss(got + .45, got + .95, t), k = loc(V(q.kid.at.x, 1.4, q.kid.at.z)); let az = atan2(k.x, -k.z); az = az > 1.6 ? -1.75 : max(-1.75, min(-.15, az)) // an arm does not reach round the back
      q.az = (q.az ?? az) + (az - (q.az ?? az)) * (1 - Math.exp(-5 * min(.1, max(0, t - (q.at ?? t))))); q.at = t; const d = V(sin(q.az), 0, -cos(q.az))
      const up = V(-.2, 1.24 + .1 * bumpy(t), 0).addScaledVector(d, REACH - .12), hip = V(-.25, .9, -.1), to = up.lerp(hip, pocket); left(to, V(-.42, 1.05, .06), V(.9, .1, -.3).lerp(V(.2, .2, -1), pocket).normalize(), t > got - .08 ? 'ball' : 'release')
      p.yaw += max(-.35, min(.35, atan2(d.x, -d.z) * .35)) * w * (1 - pocket)
    }
  }
}
const bumpy = t => ss(.3, .5, t) * ss(.75, .55, t) // a small lift of the hand: over here
/** A ball kid who stands with both hands behind the back and can throw. h: the figure. */
export class Kid {
  constructor(h) { this.h = h; this.at = h.group.position; this.ry = h.group.rotation.y; const p = h.pose; this.rest = { handR: p.handR.clone(), pitch: p.pitch, yaw: p.yaw, elbowR: p.elbowR }; this.k = 0 }
  hand() { return this.h.root.localToWorld(this.h.pose.handR.clone().add(V(0, .03, -.03))) }
  /** k: how far out of the resting stance, go: the throw, 0 to 1, to: whom. */
  stand(k, go = 0, to) {
    if (!k && !this.k) return; this.k = k; const p = this.h.pose, r = this.rest; if (to) { let d = atan2(this.at.x - to.x, this.at.z - to.z) - this.ry; d -= Math.round(d / 2 / PI) * 2 * PI; this.turn = d } this.h.group.rotation.y = this.ry + (this.turn || 0) * k * .8
    p.handR.copy(r.handR).lerp(V(.3, .95, .26).lerp(V(.16, 1.36, -.5), go), k); p.elbowR = k > .02 ? V(.4, 1.05, .1) : r.elbowR; p.pitch = r.pitch + .12 * go * k; p.yaw = (r.yaw || 0) + (.3 - .5 * go) * k; if (k > .02) p.shapeR = go > .7 ? 'open' : 'ball'; else p.shapeR = null; this.h.apply()
  }
}
