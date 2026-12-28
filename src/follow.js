// From noisy pictures to smooth movement: what your player's body does with what the camera sees.
import * as THREE from 'three'
const { abs, exp, hypot, max, min } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

/** Cleans up the joints. Heavy smoothing while you are still, almost none in a full swing (a One Euro filter), and it does not believe everything:
 *  a joint that leaps somewhere for a single picture stays where it was, and one the camera cannot see well moves carefully. */
export class Steady {
  constructor(low = 1.3, beta = 4.2) { this.low = low; this.beta = beta; this.x = null }
  feed(t, pts) {
    const dt = min(.2, max(.005, t - (this.t ?? t - .033))), k = f => 1 / (1 + 1 / (6.283 * f * dt))
    if (!this.x || t - this.t > .5) { this.x = pts.map(p => ({ ...p, d: 0, vx: 0, vy: 0, vz: 0, no: null })); this.t = t; return this.x } this.t = t
    return this.x = pts.map((p, i) => {
      const o = this.x[i], leg = i > 22, gx = p.x - o.x, gy = p.y - o.y, gz = p.z - o.z
      const far = hypot(gx - o.vx * dt, gy - o.vy * dt), lost = far > ((p.visibility ?? 1) < .5 ? .1 + hypot(o.vx, o.vy) * dt : .12 + 9 * dt) && !(o.no && hypot(p.x - o.no.x, p.y - o.no.y) < .16) // hidden or impossibly fast, and seen there only once
      if (lost) return { ...o, x: o.x + o.vx * dt * .5, y: o.y + o.vy * dt * .5, vx: o.vx * .5, vy: o.vy * .5, vz: o.vz * .5, no: p, visibility: p.visibility }
      const kv = k(3), vx = o.vx + (gx / dt - o.vx) * kv, vy = o.vy + (gy / dt - o.vy) * kv, vz = o.vz + (gz / dt - o.vz) * kv, d = hypot(vx, vy, vz * .5) // the direction has to agree with itself to count as speed: a wobble does not
      const see = .3 + .7 * ss(.25, .7, p.visibility ?? 1), a = k((this.low * (leg ? .7 : 1) + this.beta * max(0, d - .2) * (leg ? .6 : 1)) * see)
      return { x: o.x + gx * a, y: o.y + gy * a, z: o.z + gz * a * (.45 + .55 * min(1, d)), visibility: p.visibility, d, vx, vy, vz, no: null }
    })
  }
}
/** A spring for directions. It turns along the sphere, so a racquet swinging right round never snaps through its middle. */
export class Aim {
  constructor(v) { this.x = v.clone().normalize(); this.v = V(0, 0, 0) }
  to(t, w, dt) {
    const n = t.clone().normalize(), ax = V(0, 0, 0).crossVectors(this.x, n), l = ax.length(), a = Math.atan2(l, this.x.dot(n)); if (l < 1e-5) ax.copy(this.v).normalize(); else ax.divideScalar(l)
    const y = ax.multiplyScalar(-a), j = this.v.clone().addScaledVector(y, w), e = exp(-w * dt), y1 = y.clone().addScaledVector(j, dt).multiplyScalar(e); this.v.addScaledVector(j, -w * dt).multiplyScalar(e)
    const d = y1.sub(y), k = d.length(); if (k > 1e-7) this.x.applyAxisAngle(d.divideScalar(k), k).normalize(); return t.copy(this.x)
  }
}

export const LIMBS = ['uaR', 'faR', 'uaL', 'faL', 'thR', 'snR', 'thL', 'snL'], TURNS = ['yaw', 'pitch', 'roll', 'hipYaw']
/** A camera takes 15 to 30 pictures a second, not evenly, and they take their time to be read. The screen shows 60 or more.
 *  This plays the pictures back by the time they were taken, not the time they arrived, and moves evenly from one to the next. */
export class Glide {
  constructor(ahead = 1) { this.q = []; this.ahead = ahead }
  to(track, now) {
    const q = this.q; if (track !== this.last) {
      this.last = track; const t = track.t ?? now, p = q.at(-1); if (p && (t <= p.t || t - p.t > .5)) q.length = 0
      const behind = now - t; this.behind = this.behind === undefined || !q.length && Math.abs(behind - this.behind) > .3 ? behind : this.behind + (behind - this.behind) * (behind > this.behind ? .12 : .05) // how long a picture takes to get here
      if (p && q.length) this.gap = this.gap ? this.gap + (min(.14, t - p.t) - this.gap) * .1 : min(.14, t - p.t)
      q.push({ t, k: track }); while (q.length > 5) q.shift()
    }
    const at = now - this.behind - (this.gap || 0) * (1 - this.ahead); let i = q.length - 1; while (i > 1 && q[i - 1].t > at) i--
    const b = q[i], a = q[i - 1]; if (!a) return b.k
    const u = min(1.6, max(0, (at - a.t) / (b.t - a.t))), w = u > 1 ? 1 + (u - 1) * (1 - (u - 1) * .55) : u, n = {} // past the newest picture it carries on a little, ever more slowly
    for (const k of LIMBS) n[k] = a.k[k].clone().lerp(b.k[k], w).normalize(); for (const k of TURNS) n[k] = a.k[k] + (b.k[k] - a.k[k]) * w
    n.look = a.k.look && b.k.look ? Object.fromEntries(Object.keys(b.k.look).map(k => [k, a.k.look[k] + (b.k.look[k] - a.k.look[k]) * w])) : b.k.look || null
    return n
  }
}
/** Which way your face points, from the nose and the two ears: yaw to your right, pitch up, roll toward your right shoulder. null when they cannot be seen. */
export function facing(w, lefty) {
  const m = lefty ? 1 : -1, p = i => V(w[i].x * m, -w[i].y, w[i].z), [r, l] = lefty ? [7, 8] : [8, 7], vis = i => w[i].visibility ?? 1
  if (vis(0) < .5 || Math.max(vis(7), vis(8)) < .4) return null
  const e = p(r).sub(p(l)), f = p(0).sub(p(r).add(p(l)).multiplyScalar(.5)); if (e.length() < .05 || e.length() > .4 || f.length() < .03) return null
  const flat = Math.hypot(f.x, f.z), cl = (v, a) => Math.max(-a, Math.min(a, v)), nose = Math.atan2(f.x, -f.z), ears = Math.atan2(e.z, e.x); if (abs(nose) > 2) return null
  return { yaw: cl(nose * .65 + cl(ears, 1.5) * .35, 1.4), pitch: cl(Math.atan2(f.y, flat), 1), roll: cl(-Math.atan2(e.y, Math.hypot(e.x, e.z)), .7) }
}
/** World landmarks -> limb directions in the avatar's space (right +x, up +y, forward -z). */
export function retarget(w, lefty) {
  const m = lefty ? 1 : -1, p = i => V(w[i].x * m, -w[i].y, w[i].z)
  const I = lefty ? { shR: 11, shL: 12, elR: 13, elL: 14, wrR: 15, wrL: 16, hiR: 23, hiL: 24, knR: 25, knL: 26, anR: 27, anL: 28 } : { shR: 12, shL: 11, elR: 14, elL: 13, wrR: 16, wrL: 15, hiR: 24, hiL: 23, knR: 26, knL: 25, anR: 28, anL: 27 }
  const J = Object.fromEntries(Object.entries(I).map(([k, i]) => [k, p(i)])), dir = (a, b) => J[b].clone().sub(J[a]).normalize()
  const sh = J.shR.clone().sub(J.shL), up = J.shR.clone().add(J.shL).sub(J.hiR).sub(J.hiL).normalize(), hp = J.hiR.clone().sub(J.hiL)
  const vis = i => w[i].visibility ?? 1, legs = [I.knR, I.knL, I.anR, I.anL].every(i => vis(i) > .55)
  // the knuckle line, little finger to index, is the way the handle points
  const k = lefty ? [15, 17, 19] : [16, 18, 20], grip = p(k[2]).sub(p(k[1])), sure = Math.min(vis(k[1]), vis(k[2])) > .5 && grip.length() > .02
  const cl = (v, a) => Math.max(-a, Math.min(a, v))
  return {
    uaR: dir('shR', 'elR'), faR: dir('elR', 'wrR'), uaL: dir('shL', 'elL'), faL: dir('elL', 'wrL'),
    thR: dir('hiR', 'knR'), snR: dir('knR', 'anR'), thL: dir('hiL', 'knL'), snL: dir('knL', 'anL'),
    yaw: cl(Math.atan2(sh.z, sh.x), 1.5), hipYaw: cl(Math.atan2(hp.z, hp.x), 1.2), pitch: cl(Math.atan2(-up.z, up.y) * .6 + .04, .5), roll: cl(Math.atan2(up.x, up.y), .5), legs, look: facing(w, lefty), grip: sure ? grip.normalize() : null, hands: J.wrR.distanceTo(J.wrL),
  }
}

