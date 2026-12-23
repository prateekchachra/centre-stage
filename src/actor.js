import * as THREE from 'three'
import { Human } from './human.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), { exp, min, max, abs, hypot } = Math
const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
// Keyframes around contact at t=0. hand, racquet axis, torso yaw, left arm ('on' = both hands).
const K = {
  fh: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.45, [.5, 1.3, .12], [.15, .9, .35], 1.15, [-.05, 1.35, -.5]], [-.2, [.62, .92, .3], [.45, -.15, .85], 1.05, [-.35, 1.3, -.5]], [-.07, [.62, .85, -.1], [.75, -.3, .55], .5, [-.5, 1.25, -.25]], [0, [.48, .97, -.42], [.96, -.05, -.2], .12, [-.45, 1.2, -.1]], [.1, [.12, 1.25, -.62], [.35, .55, -.75], -.4, [-.35, 1.2, -.15]], [.26, [-.26, 1.5, -.3], [-.65, .2, .7], -.75, [-.3, 1.35, -.25]], [.5, [-.15, 1.3, -.35], [-.5, .6, .1], -.35, [-.2, 1.2, -.4]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  bh: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.45, [-.38, 1.15, -.05], [-.3, .75, .5], -1.2, 'on'], [-.2, [-.42, .85, .08], [-.5, -.3, .8], -1.1, 'on'], [-.07, [-.4, .84, -.2], [-.8, -.3, .45], -.65, 'on'], [0, [-.36, .97, -.42], [-.96, -.05, -.2], -.3, 'on'], [.1, [.02, 1.22, -.6], [-.25, .6, -.75], .15, 'on'], [.26, [.3, 1.5, -.25], [.6, .3, .7], .6, 'on'], [.5, [.25, 1.25, -.35], [.3, .8, .1], .3, 'on'], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // slice and drop: racquet starts high with an open face and carves down and through
  fhs: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.4, [.5, 1.46, .1], [.1, .95, .3], 1.05, [-.1, 1.3, -.5]], [-.12, [.56, 1.34, -.1], [.5, .7, .4], .75, [-.4, 1.25, -.35]], [0, [.46, 1.04, -.45], [.94, .1, -.2], .35, [-.45, 1.18, -.15]], [.14, [.2, .84, -.7], [.75, .2, -.6], .05, [-.42, 1.12, -.05]], [.34, [-.05, .92, -.66], [.3, .6, -.7], -.2, [-.35, 1.1, -.1]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  bhs: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.42, [-.28, 1.46, -.05], [.05, .85, .5], -1.3, 'on'], [-.13, [-.4, 1.34, -.12], [-.45, .7, .5], -1.15, [-.3, 1.2, .1]], [0, [-.34, 1.04, -.52], [-.95, .1, -.22], -.9, [-.42, 1.12, .3]], [.14, [-.02, .82, -.74], [-.72, .2, -.62], -.75, [-.46, 1.1, .42]], [.36, [.26, .96, -.62], [-.2, .55, -.75], -.5, [-.42, 1.12, .34]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // one-handed: shoulders turned further, contact well out in front, free arm thrown back to hold the chest side-on
  bh1: [[-.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on'], [-.45, [-.3, 1.24, -.04], [-.12, .8, .55], -1.35, 'on'], [-.2, [-.4, .92, .14], [-.45, -.25, .85], -1.4, 'on'], [-.07, [-.4, .82, -.24], [-.86, -.35, .3], -1.1, [-.36, .98, .1]], [0, [-.3, 1.0, -.6], [-.96, .02, -.24], -.9, [-.36, 1.02, .34]], [.1, [.14, 1.42, -.74], [-.1, .85, -.5], -.68, [-.42, 1.08, .46]], [.26, [.52, 1.72, -.34], [.4, .86, .2], -.45, [-.46, 1.16, .46]], [.5, [.42, 1.45, -.28], [.1, .9, -.1], -.2, [-.32, 1.12, .02]], [.8, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on']],
  // down together, up together, trophy, racquet drop, contact, pronation, finish across the body. Sixth value: where the hitting elbow points.
  sv: [[-1.6, [.1, 1.02, -.44], [-.2, .3, -.93], .75, [-.04, 1.04, -.5], [.42, .95, .05]], [-1.28, [.2, .84, -.26], [.12, -.35, -.93], .95, [-.1, .84, -.4], [.46, .95, .12]], [-.98, [.42, .92, .3], [.3, -.1, .94], 1.15, [-.14, 1.66, -.5], [.4, 1.1, .3]], [-.7, [.42, 1.2, .5], [.1, .72, .55], 1.3, [-.12, 1.96, -.4], [.42, 1.22, .55]], [-.42, [.2, 1.52, .26], [-.18, .95, -.1], 1.35, [-.12, 2.0, -.34], [.3, 1.14, .95]], [-.27, [.21, 1.56, .22], [-.2, .92, .06], 1.15, [-.16, 1.86, -.42], [.42, 1.3, .8]], [-.12, [.28, 1.6, .24], [.1, -.95, .28], .55, [-.24, 1.45, -.4], [.5, 1.68, .02]], [-.05, [.26, 1.92, .02], [.42, .12, .8], .2, [-.2, 1.24, -.3], [.44, 1.72, -.12]], [0, [.19, 2.12, -.22], [.03, .98, -.18], -.1, [-.14, 1.16, -.24], [.4, 1.7, -.1]], [.09, [.06, 1.78, -.6], [-.12, .05, -.98], -.5, [-.12, 1.12, -.2], [.45, 1.5, -.2]], [.28, [-.3, .92, -.36], [-.45, -.75, .35], -.85, [-.2, 1.16, -.05], [.2, 1.2, -.5]], [.6, [-.1, 1.0, -.4], [-.4, .6, -.4], -.3, [-.2, 1.1, -.35], [.4, .95, 0]], [.9, [.12, 1.06, -.42], [-.35, .8, -.4], 0, 'on', [.45, .85, .1]]],
}
// Cubic Hermite through the keys: speed carries through every pose instead of stopping at each one.
for (const n in K) for (const k of K[n]) { k.on = k[4] === 'on'; k.v = [...k[1], ...k[2], k[3], ...(k.on ? [0, 1, 2].map(i => k[1][i] + k[2][i] * .2) : k[4]), ...(k[5] || [])] }
function key(type, t) {
  const k = K[type], n = k.length; let i = 0
  while (i < n - 2 && t > k[i + 1][0]) i++
  const a = k[i], b = k[i + 1], h = b[0] - a[0], u = min(1, max(0, (t - a[0]) / h)), p = k[i - 1], q = k[i + 2], u2 = u * u, u3 = u2 * u
  const o = a.v.map((x, c) => {
    const y = b.v[c], m0 = p ? (y - p.v[c]) / (b[0] - p[0]) : 0, m1 = q ? (q.v[c] - x) / (q[0] - a[0]) : 0
    return (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * h * m0 + (3 * u2 - 2 * u3) * y + (u3 - u2) * h * m1
  })
  return { hand: V(o[0], o[1], o[2]), rac: V(o[3], o[4], o[5]).normalize(), yaw: o[6], left: V(o[7], o[8], o[9]), elbow: o.length > 10 ? V(o[10], o[11], o[12]) : null, on: a.on && b.on }
}
const bump = (a, b, c, d, t) => ss(a, b, t) * ss(d, c, t) // rises a->b, falls c->d
export class Actor {
  constructor(look, far) {
    this.h = new Human(look); this.group = this.h.group; this.s = far ? -1 : 1; this.group.rotation.y = far ? Math.PI : 0
    this.m = look.lefty ? -1 : 1; this.one = look.backhand === 'one'; this.x = 0; this.z = 12.4 * this.s; this.vx = this.vz = 0; this.tx = 0; this.tz = this.z; this.max = 6; this.stroke = null
    this.smooth = null; this.tw = 0; this.hv = V(0, 0, 0); this.lastHand = V(0, 0, 0); this.jump = 0; this.look = V(0, 1, 0); this.mood = 0; this.t = 0; this.hop = 9; this.ax = this.az = 0; this.lunge = 0; this.power = .5
  }
  setLook(l) { this.h.setLook(l); this.m = l.lefty ? -1 : 1; this.one = l.backhand === 'one' }
  place(x, z) { this.x = this.tx = x; this.z = this.tz = z; this.vx = this.vz = 0; this.stroke = null }
  go(x, z) { this.tx = x; this.tz = z }
  /** at: seconds until contact; ball: world contact point */
  swing(type, at, ball, dir, power = .55, shot) { this.stroke = { type, k: type !== 'sv' && (shot === 'slice' || shot === 'drop' || shot === 'chip') ? type + 's' : type === 'bh' && this.one ? 'bh1' : type, t: -at, ball: ball && V(ball.x, ball.y, ball.z), dir, plant: null }; this.power = power }
  /** The little hop every player makes as the other one strikes. */
  split() { if (this.tw > .5) return; if (!this.stroke || this.stroke.t > .35) this.hop = 0 }
  dribble() { this.dr = 0 }
  /** World position of a ball resting in the fingers of the free hand. */
  tossHand() { const v = this.h.root.localToWorld(this.h.P.L.clone().add(this.holding && (this.dr ?? 9) < .5 ? V(0, -.045, -.02) : V(0, .05, -.03))); return { x: v.x, y: v.y, z: v.z } }
  /** Watches each shoe for landings and slides, and tells the court about them. */
  soles(dt) {
    if (!this.onFoot) return
    this.h.root.updateWorldMatrix(true, false)
    for (const n of ['R', 'L']) {
      const b = this.h.bone['foot' + n], o = (this.ft ??= {})[n] ??= { p: V(0, 0, 0), down: true, air: 0, seg: V(0, 0, 0), sl: 0 }, p = this.h.root.localToWorld(b.position.clone())
      const low = p.y - this.h.ankle < .022, v = Math.hypot(p.x - o.p.x, p.z - o.p.z) / dt, fall = (o.p.y - p.y) / dt; if (v > 14) { o.p.copy(p); o.seg.copy(p); o.down = low; continue }
      const f = V(0, 0, -1).applyQuaternion(b.quaternion); if (this.h.root.scale.x < 0) f.x *= -1; f.transformDirection(this.group.matrixWorld); const yaw = Math.atan2(f.x, f.z), at = { x: p.x + f.x * .07, z: p.z + f.z * .07 }
      const ev = { ...at, yaw, right: (n === 'R') === (this.h.root.scale.x > 0), v, speed: hypot(this.vx, this.vz), turn: hypot(this.ax, this.az), fall: max(0, fall) }
      if (low && !o.down) { if (o.air > .06) this.onFoot('land', ev); o.seg.copy(p) } // a new step
      if (low && o.down && v > 1.1) { const d = hypot(p.x - o.seg.x, p.z - o.seg.z); if (d > .05) { this.onFoot('slide', { ...ev, ax: o.seg.x + f.x * .05, az: o.seg.z + f.z * .05, x: p.x + f.x * .05, z: p.z + f.z * .05, first: !o.sl }); o.sl = 1; o.seg.copy(p) } } else if (low) { if (o.sl) this.onFoot('land', ev); o.sl = 0; o.seg.copy(p) }
      o.air = low ? 0 : o.air + dt; o.down = low; o.p.copy(p)
    }
  }
  update(dt, ballPos, track) {
    this.t += dt
    const dx = this.tx - this.x, dz = this.tz - this.z, d = hypot(dx, dz), want = min(this.max, d * 5.5), k = 1 - exp(-dt * 9)
    const px = this.vx, pz = this.vz
    this.vx += ((d > .01 ? dx / d * want : 0) - this.vx) * k; this.vz += ((d > .01 ? dz / d * want : 0) - this.vz) * k
    this.x += this.vx * dt; this.z += this.vz * dt
    const h = this.h, p = h.pose, st = this.stroke, f = this.s * this.m, sp = hypot(this.vx, this.vz)
    if (dt > 0) { const e = 1 - exp(-dt * 7); this.ax += ((this.vx - px) / dt - this.ax) * e; this.az += ((this.vz - pz) / dt - this.az) * e }
    h.step(dt, this.vx * f, this.vz * this.s)
    if (st) { st.t += dt; if (st.t > (st.type === 'sv' ? .9 : .8)) this.stroke = null }
    this.hop += dt
    const t = st ? st.t : -9, sv = st?.type === 'sv', kf = key(st?.k || 'fh', st ? t : -.8), lead = key(st?.k || 'fh', st ? t + .075 : -.8)
    const heavy = st && !sv ? max(0, this.power - .45) * bump(-.16, .02, .06, .26, t) * .13 : 0 // big swings leave the ground
    // Your own jumps, small or big, lift your player. Without a camera the hops are part of each stroke.
    if (track && track !== this.airT) { const n = track.air || 0, v = this.airT ? (n - this.airV) * 30 : 0; this.airTo = max(0, n + min(.12, max(-.12, v * .06))); if (track.landed) this.hop = .2; this.airV = n; this.airT = track }
    if (!track) this.airTo = 0
    this.air = (this.air || 0) + ((this.airTo || 0) - (this.air || 0)) * (1 - exp(-dt * 38)); const own = this.tw > .5
    const jmp = own ? this.air : (sv ? bump(-.2, -.01, .05, .3, t) * .2 : 0) + heavy + Math.sin(min(1, this.hop / .26) * Math.PI) * .07
    this.group.position.set(this.x, jmp, this.z)
    this.group.updateMatrixWorld(true)
    const loc = v => h.root.worldToLocal(v.clone())
    const q = this.smooth ??= { hand: kf.hand.clone(), rac: kf.rac.clone(), yaw: 0, left: kf.left.clone() }
    const r = 1 - exp(-dt * (st && st.t > -.3 && st.t < .3 ? 70 : 14))
    q.hand.lerp(kf.hand, r); q.rac.lerp(kf.rac, r).normalize(); q.yaw += (kf.yaw - q.yaw) * r; q.left.lerp(kf.left, r)
    p.handR.copy(q.hand); p.rac.copy(q.rac); p.yaw = q.yaw; p.handL.copy(q.left); p.leftOn = kf.on ? (st?.k === 'bh1' ? .27 : .13) : 0; p.elbowR = kf.elbow
    const breathe = Math.sin(this.t * (2.1 + sp * .5)) * .5
    p.pitch = sv ? -.3 * bump(-.85, -.45, -.2, .0, t) + .52 * bump(-.12, .14, .3, .75, t) : .15 + breathe * .012; p.roll = sv ? -.3 * bump(-.2, -.03, .05, .4, t) : 0
    p.face.set(st ? .25 : .7, .1, -.8).normalize(); p.pelvisYaw = undefined; p.kneeR = p.kneeL = null; p.hipX = p.hipZ = 0
    // lean into every start and stop
    p.pitch += min(.22, max(-.16, -this.az * this.s * .012)); p.roll += min(.2, max(-.2, this.ax * f * .013))
    // landing from the split step
    if (this.hop < .55) { const w = bump(.2, .3, .34, .55, this.hop); p.hipY -= .09 * w; p.footR.x += .1 * w; p.footL.x -= .1 * w }
    // arms pump while running, racquet carried low
    const go = ss(1.8, 4, sp) * (st ? ss(-.42, -.62, t) + ss(.42, .7, t) : 1)
    if (go > .01) { const a = Math.sin(h.gait * Math.PI * 2); p.handR.lerp(V(.3, 1.08 + a * .07, -.22 - a * .2), go * .75); p.rac.lerp(V(.25, .55, -.75), go * .7).normalize(); p.handL.lerp(V(-.27, 1.12 - a * .1, -.2 + a * .24), go); if (go > .3) p.leftOn = 0; p.yaw += a * .16 * go }
    if (this.rest && !st) { p.handR.set(.33, .94, -.14); p.rac.set(.12, -.5, -.85).normalize(); p.handL.set(-.33, .92, -.08); p.leftOn = 0; p.leftAxis = V(0, .2, -1).normalize(); p.pitch = .02 + breathe * .012; p.hipY = .925 } else if (!this.T) p.leftAxis = null
    // between points on serve: ball in the free hand, racquet hanging, a push down for each bounce
    this.hw = (this.hw || 0) + ((this.holding && !st ? 1 : 0) - (this.hw || 0)) * (1 - exp(-dt * 7)); this.dr = (this.dr ?? 9) + dt
    if (this.hw > .01) { const w = this.hw, d = bump(0, .13, .2, .45, this.dr); p.handR.lerp(V(.36, .92, -.3), w); p.rac.lerp(V(-.1, -.25, -.95), w).normalize(); p.handL.lerp(V(-.2, 1.04 - .2 * d, -.46), w); p.leftAxis = V(.75, .1, -.65).normalize(); if (w > .5) p.leftOn = 0; p.pitch += .16 * w; p.yaw += .3 * w }
    let low = 0
    if (st) {
      const side = st.type === 'bh' ? -1 : 1, act = sv ? 0 : bump(-.5, -.16, .16, .55, t)
      if (!sv) {
        // How far the ball is from a comfortable reach decides between a planted stroke and a lunge.
        if (st.ball && t < -.02) { const off = abs(st.ball.x - (this.x + this.vx * max(0, -t) * .6)), far = max(0, off - .92) / .6; st.lg = min(1, max(far, ss(.72, .4, st.ball.y) * .75, ss(2.6, 5, sp) * .55)) }
        const lg = this.lunge = (st.lg || 0) * act, load = bump(-.55, -.24, -.12, .02, t)
        p.pelvisYaw = lead.yaw * .66 // hips fire first, shoulders follow, arm last
        p.hipY -= .085 * load + .27 * lg + .03 * act; p.hipY += .035 * bump(-.04, .05, .1, .3, t) * (1 - lg)
        p.hipX = side * (.05 * act + .27 * lg); p.hipZ = .09 * load - .15 * bump(-.12, .06, .2, .5, t) - .1 * lg
        p.roll += side * (.07 * act + .24 * lg); p.pitch += .1 * act + .16 * lg
        const out = side > 0 ? 'footR' : 'footL', inn = side > 0 ? 'footL' : 'footR', w = act
        // outside leg takes the load; on a lunge it strides well out under the ball
        p[out].lerp(V(side * (.34 + .5 * lg), 0, -.02 - .32 * lg), w); p[inn].lerp(V(-side * (.27 + .16 * lg), 0, -.26 + .5 * lg), w)
        const push = bump(-.05, .1, .22, .5, t); p[side > 0 ? 'toeL' : 'toeR'] = -.2 * w - .85 * lg * w; p[side > 0 ? 'toeR' : 'toeL'] = -.75 * push * (1 - lg)
        p[out].y += .05 * push * (1 - lg)
        if (!kf.on) p.handL.lerp(V(-.62, 1.28, .02), lg * .8) // free arm flung out for balance
        low = lg
      } else {
        const load = bump(-.95, -.45, -.27, -.04, t), kick = bump(.02, .2, .32, .7, t)
        p.pelvisYaw = lead.yaw * .7; p.hipY += -.19 * load + .05 * bump(-.12, 0, .06, .2, t); p.hipZ = -.17 * load - .2 * bump(-.1, .1, .4, .85, t)
        const w = bump(-1.6, -1.3, .45, .85, t)
        p.footL.lerp(V(-.1, 0, -.3 - .16 * ss(0, .2, t)), w); p.footR.lerp(V(.12, .3 * kick, .16 - .1 * load + .42 * kick), w); p.toeR = -.75 * load * .5 - .9 * kick; p.toeL = -.55 * load * ss(-.35, -.2, t)
      }
      // pin planted feet to the ground they landed on
      if (!sv && t > -.17 && t < .3) {
        if (this.slides && st.lg > .3 && t < .04) st.plant = null // on clay the outside foot glides into the shot before it bites
        const P = st.plant ??= { R: h.root.localToWorld(p.footR.clone()), L: h.root.localToWorld(p.footL.clone()) }, w = bump(-.17, -.1, .16, .3, t)
        for (const n of ['R', 'L']) { const q = h.root.worldToLocal(P[n].clone()); q.y = p['foot' + n].y; if (q.distanceTo(p['foot' + n]) < .9) p['foot' + n].lerp(q, w) }
      }
      p.footR.y = max(p.footR.y, -jmp * .9 * 0); if (jmp > .01 && !own) { const hang = min(jmp, .12); p.toeR -= hang * 3; p.toeL -= hang * 3 }
    } else this.lunge = 0
    // the webcam body takes over whenever it is visible
    this.tw += ((track ? 1 : 0) - this.tw) * (1 - exp(-dt * 8))
    if (track) {
      const T = this.T ??= { w: 0, ...Object.fromEntries(Object.entries(track).map(([k, v]) => [k, v?.clone ? v.clone() : v])) }, a = 1 - exp(-dt * 34)
      for (const k of ['uaR', 'faR', 'uaL', 'faL', 'thR', 'snR', 'thL', 'snL']) { if (track !== this.tk0) (this.lead ??= {})[k] = this.tk0 ? track[k].clone().sub(this.tk0[k]).multiplyScalar(.8).clampLength(0, .35) : V(0, 0, 0); T[k].lerp(this.lead[k].clone().add(track[k]), a).normalize() } // a little ahead of the camera, to hide its delay
      for (const k of ['yaw', 'pitch', 'roll', 'hipYaw']) T[k] += (track[k] - T[k]) * a
      T.legs = track.legs; T.hands = track.hands; this.tk0 = track; if (track.grip) (this.gripD ??= track.grip.clone()).lerp(track.grip, 1 - exp(-dt * 16)).normalize(); else this.gripD = null
    }
    const T = this.T; p.track = null
    if (T && this.tw > .01) {
      const w = T.w = this.tw, mx = (a, b) => a + (b - a) * w
      p.track = T; p.yaw = mx(p.yaw, T.yaw); p.pitch = mx(p.pitch, T.pitch); p.roll = mx(p.roll, T.roll); p.pelvisYaw = mx(p.pelvisYaw ?? p.yaw * .5, T.hipYaw); if (w > .5) p.leftOn = T.hands < .2 ? .13 : 0 // both hands together means both hands on the handle
      const v = this.hv.clone().multiplyScalar(-.055), fast = min(1, this.hv.length() / 4)
      p.rac.lerp(T.faR.clone().multiplyScalar(.8).add(V(-.1, .75 * (1 - fast), -.25 * (1 - fast))).add(v).normalize(), w).normalize()
      if (this.gripD) p.rac.lerp(this.gripD, .55 * w * (1 - .4 * fast)).normalize()
      p.leftAxis = T.faL.clone().multiplyScalar(-.2).add(V(.2, .9, -.3)).normalize()
      if (fast > .3) p.face.copy(this.hv).normalize()
      const lw = T.legs ? w * (1 - ss(1.4, 2.8, sp)) * (1 - low) : 0
      if (lw > .01) {
        const R = T.thR.clone().multiplyScalar(.435).addScaledVector(T.snR, .426), Lg = T.thL.clone().multiplyScalar(.435).addScaledVector(T.snL, .426), hip = min(.93, max(-R.y, -Lg.y) + .09), px = (R.x + Lg.x) / 2, pz = (R.z + Lg.z) / 2
        p.hipY += (hip - p.hipY) * lw
        for (const [n, g, th, s] of [['R', R, T.thR, 1], ['L', Lg, T.thL, -1]]) { p['foot' + n].lerp(V(s * .095 + g.x - px, max(0, hip + g.y - .09), g.z - pz), lw); p['knee' + n] = V(s * .095, hip - .03, 0).addScaledVector(th, .435).lerp(V(s * .2, .5, -1), 1 - lw); if (jmp > .02) { const k = p['knee' + n], m = .095 + .16; k.x = max(-m, min(m, k.x)) } }
      }
    }
    if (own && jmp > .02) { const hang = min(jmp, .16); p.toeR = min(p.toeR, -hang * 4); p.toeL = min(p.toeL, -hang * 4) }
    p.magnet = 0
    if (st?.ball) {
      const hold = this.tw > .5
      p.magnet = hold ? ss(-.32, -.05, st.t) * ss(.13, .02, st.t) : ss(-.09, -.01, st.t) * ss(.1, .01, st.t)
      p.ballAt = loc(st.ball); p.hitDir = V((st.dir?.x || 0) * f, .05, -1).normalize()
    } else p.ballAt = null
    if (this.mood) { // celebrate or sag between points
      const c = max(0, this.mood), s = max(0, -this.mood), w = 1 - this.tw
      p.handR.lerp(V(.3, 1.72 + .05 * Math.sin(this.t * 9), -.3), c * w * .8); p.pitch += s * .25 * w - c * .08 * w
    }
    // eyes stay on the contact point for a beat after the strike
    if (st?.ball && t > -.03 && t < .16) this.look.lerp(st.ball, .6); else this.look.lerp(V(ballPos.x, ballPos.y, ballPos.z), 1 - exp(-dt * 16))
    p.look.copy(loc(this.look))
    h.apply()
    if (dt > 0) this.soles(dt)
    if (dt > 0) this.hv.lerp(h.P.R.clone().sub(this.lastHand).divideScalar(dt), .4); this.lastHand.copy(h.P.R)
  }
}
