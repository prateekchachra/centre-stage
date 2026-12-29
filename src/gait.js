// Footwork. Every foot is planted on the court until it is its turn to step, so shoes never skate.
// Works in the player's own court frame: x to the racquet side, z away from the net.
const { min, max, abs, sin, cos, PI, hypot, sqrt, atan2, exp, sign } = Math
const clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, k) => a + (b - a) * k
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
/** Critically damped spring: smooth starts and stops, no overshoot. o: {x, v} */
export function spring(o, to, w, dt) { const y = o.x - to, t = (o.v + w * y) * dt, e = exp(-w * dt); o.x = to + (y + t) * e; o.v = (o.v - w * t) * e; return o.x }
const out = (x, z, a) => [x * cos(a) - z * sin(a), z * cos(a) + x * sin(a)] // body frame to court frame

/** Speed to aim for: no faster than the ball demands, and always able to stop. */
export function pace(d, left, top, u = 0) {
  if (left == null) return { v: min(top * .42, 3, 1 + d * .7), a: 6 } // nobody hurries back to the middle
  // set off, hold one speed, brake: the slowest speed that still gets you there, given how fast you are already going
  const A = 17, L = max(.02, left), b = A * L + u, q = b * b - 4 * (A * d + u * u / 2)
  return q > 0 ? { v: clamp((b - sqrt(q)) / 2 * 1.04, min(.9, top), top), a: 18 } : { v: top, a: 25 }
}
// The split step: a short dip and push, free flight, then knees and hips give with the landing.
// Every part joins the next at the same speed, so the body is weightless in the air and never jolts.
export const HOP = { load: .1, air: .2 }, LAND = HOP.load + HOP.air, UP = 9.81 * HOP.air / 2
/** Height off the ground, `t` seconds after the call. */
export const hopLift = t => { const u = t - HOP.load; return u > 0 && u < HOP.air ? UP * u - 4.905 * u * u : 0 }
/** How far the hips sink towards the feet. */
export const hopSink = t => { if (t < HOP.load) { const q = max(0, t / HOP.load); return UP * HOP.load * q * q * (1 - q) } const u = (t - LAND) / .16; return u > 0 ? UP * .16 * u * exp(-u) : 0 }
/** A shoe rolls over its ball as the heel comes up, and over its heel as the toes come up: how far that carries the ankle, [forward, up]. */
export const roll = toe => toe < 0 ? [.13 - .13 * cos(toe) - .083 * sin(toe), .083 * cos(toe) - .13 * sin(toe) - .083] : [0, .083 * cos(toe) + .05 * sin(toe) - .083]
export class Gait {
  constructor() { this.turn = { x: 0, v: 0 }; this.body = { x: 0, v: 0 }; this.hip = { x: .88, v: 0 }; this.sway = { x: 0, v: 0 }; this.c = 0; this.f = {}; this.place(0, 0) }
  place(x, z) {
    this.go = false; this.hop = -1; this.g = 0; this.T = .5; this.duty = .55; this.run = this.walk = this.ahead = 0; this.turn.x = this.turn.v = this.body.x = this.body.v = 0
    for (const [n, m] of [['R', 1], ['L', -1]]) this.f[n] = { n, m, x: x + m * .2, z, y: 0, yaw: m * .22, toe: 0, sw: null }
  }
  lift(f, dur, to, yaw, h) { f.sw = { k: 0, dur: max(.09, dur), x: f.x, z: f.z, y: f.y, yaw: f.yaw, toe: f.toe, to, yawTo: yaw, h, v: f.sw ? [f.vx || 0, f.vz || 0, f.vy || 0] : null } }
  /** s: { x, z, vx, vz, left: metres still to go, walk, stance: {R:[x,z,yaw],L}, plan: {t, R:[[t0,t1,x,z,yaw,lift,slide]], L}, split, low } */
  step(dt, now) {
    const s = Object.assign(this.s ??= {}, now) // steps in flight keep aiming at the live position
    const sp = hypot(s.vx, s.vz), F = this.f, ang = atan2(s.vx, -s.vz), wk = this.walk += ((s.walk ? 1 : 0) - this.walk) * (1 - exp(-dt * 6)), ahead = this.ahead = (this.ahead || 0) + (ss(.55, .85, -s.vz / max(.01, sp)) * ss(.7, 2, sp) - (this.ahead || 0)) * (1 - exp(-dt * 14)), rn = this.run = max(ss(s.back ? 3 : 2.5, s.back ? 4.3 : 4, sp), .8 * ahead) * (1 - wk) /* going forward is a jog, one foot in front of the other, however slow: the wide low steps are for going sideways */ // pulled wide you turn and run back, and only the last couple of steps are side steps
    // where the hips point: along the path when walking or sprinting, at the net when shuffling
    let to = wk > .5 ? (sp > .3 && s.left > .22 ? ang : s.left > .22 && this.go ? this.turn.x : s.face || 0) : clamp(ang, -1.4, 1.4) * (s.back ? .6 : 1) * rn * (s.plan && s.plan.t > -.6 ? 0 : 1); to += Math.round((this.turn.x - to) / (2 * PI)) * 2 * PI
    const T0 = spring(this.turn, to, wk > .5 ? 5.5 : s.back ? 12 : 10, dt); spring(this.body, wk > .5 ? T0 : T0 * .5, 11, dt)
    if (abs(T0) > PI) { const w = sign(T0) * 2 * PI; this.turn.x -= w; this.body.x -= w } const turn = this.turn.x
    const T = this.T = mix(mix(s.calm ? .74 + .02 * sp : clamp(1 / max(.1, sp), .36, .54), clamp(.62 - .025 * sp, .46, .54), rn), clamp(1.4 - .25 * sp, .9, 1.25), wk), duty = this.duty = mix(mix(clamp(.5 / (max(.1, sp) * T), .5, .58), clamp(.78 / (max(1, sp) * T), .36, .52), rn), .58, wk) // a planted foot is left again before the body has gone half a metre past it
    const perp = abs(s.vx * cos(turn) + s.vz * sin(turn)), wide = mix(mix(max(.17, (perp * T / 2 + .1) / 2), .055, rn), .08, wk), still = sp < .28 && s.left < .12
    const spot = f => s.stance && still ? [s.x + s.stance[f.n][0], s.z + s.stance[f.n][1], s.stance[f.n][2]] : (() => { const w = still ? (wk > .5 ? .13 : s.calm ? .2 : .185) : wide + (s.calm ? .07 : 0), [a, b] = out(f.m * w, still ? f.m * .03 : 0, turn); return [s.x + a, s.z + b, turn + f.m * (still ? .28 : mix(.12, .02, rn))] })()
    this.spot = spot; this.sp = sp
    const near = (x, z, a) => { const dx = x - s.x, dz = z - s.z, d = hypot(dx, dz), k = d > .75 ? (.75 + .15 * (1 - exp(-(d - .75) / .15))) / d : 1; return [s.x + dx * k, s.z + dz * k, a] } // no leg reaches further than this
    // the split step: both feet leave together and land wide
    if (s.split && this.hop < 0) { this.hop = 0; for (const n of 'RL') this.lift(F[n], HOP.air, f => { const r = f.sw.dur * (1 - f.sw.k); return [s.x + s.vx * r + f.m * .3, s.z + s.vz * r + .02, f.m * .34] }, null, .015) }
    if (this.hop >= 0) { this.hop += dt; if (this.hop > HOP.air + .02) { this.hop = -1; this.go = false } }
    // set off with the foot nearest to where you are going
    const moving = !still && (sp > .28 || s.left > .1); if (!s.walk || !moving) this.n = 0; if (moving && !this.go && this.hop < 0) { const v = max(.01, sp), on = f => (f.x - s.x) * s.vx / v + (f.z - s.z) * s.vz / v, lead = s.walk ? (on(F.R) < on(F.L) ? 0 : .5) : (s.vx || 0) * cos(turn) + (s.vz || 0) * sin(turn) > 0 ? 0 : .5; this.c = (duty - lead + 1.001) % 1; this.first = !s.walk && !s.plan && !s.calm && abs(s.vx) > abs(s.vz) ? (lead ? 'L' : 'R') : null } this.go = moving; if (!moving || s.plan || sp > 3.4) this.first = null // the foot on the side you are going to steps out first
    this.c = (this.c + dt / T) % 1
    // waiting for the ball the feet never go dead: small quick steps on the spot, one shoe always down
    if (s.busy && still && !s.plan && this.hop < 0) { this.tap = (this.tap ?? .3) - dt; if (this.tap <= 0 && !F.R.sw && !F.L.sw) { const i = this.taps = (this.taps || 0) + 1, f = F[i % 2 ? 'R' : 'L'], w = [.16, .17, .195, .18][i % 4]; this.tap = .42 + .1 * sin(i * 2.4); this.lift(f, .24, () => { const [a, b] = out(f.m * w, .03 * sin(i * 1.7), turn); return [s.x + a, s.z + b, turn + f.m * .26] }, null, .035) } } else this.tap = .3
    for (const [n, ph] of [['R', 0], ['L', .5]]) {
      const f = F[n], x0 = f.x, y0 = f.y, z0 = f.z, o = F[n === 'R' ? 'L' : 'R'], u = (this.c + ph) % 1
      let held = false
      if (s.plan) for (const e of s.plan[n] || []) { if (s.plan.t >= e[0] && !e.on && !(o.sw && o.sw.k < .85 && (rn < .5 || sp < 2.2) && !s.leap)) { /* one foot at a time: however late the swing begins, the other shoe stays on the court */ e.on = true; this.lift(f, max(.15, e[1] - s.plan.t), () => { const sl = e[6], q = sl ? 1 - ss(e[1], e[1] + .36, max(e[1], s.plan ? s.plan.t + f.sw.dur * (1 - f.sw.k) : e[1])) : 0; return near(e[2] - (sl ? sl[0] * q : 0), e[3] - (sl ? sl[1] * q : 0), e[4]) }, null, e[5] || .05); f.sw.arc = e[7]; f.plan = e } held ||= e.on && s.plan.t < e[1] + (s.plan.t > .2 && s.left > .25 ? .03 : .3) } // once the ball has gone and the body leaves, the feet leave with it
      
      if (s.plan && s.plan.t < s.plan.hold && hypot(f.x - s.x, f.z - s.z) < .8) held = true // planted for the whole swing, unless the body has truly run on
      if (!s.plan) f.plan = null
      if (held && !s.leap && !f.plan?.[6] && sp > .7 && ((s.x - f.x) * s.vx + (s.z - f.z) * s.vz) / sp > mix(.34, .1, ss(1.5, 4, sp))) held = false // the body has moved on: the shoe goes with it, or you would topple over your own feet
      const far = hypot(f.x - s.x, f.z - s.z)
      if (!f.sw && this.hop < 0) {
        const p = spot(f), err = hypot(p[0] - f.x, p[1] - f.z) + abs(p[2] - f.yaw) * .12, due = u >= duty && u < .93, free = !o.sw || rn > .3 || wk < .5 && o.sw.k > .7
        // side-stepping, the leading foot reaches out first: the other one waits while it is behind the body
        const shuf = s.back && rn < .3 && wk < .5 && abs(s.vx) > 1.2 && abs(s.vx) > abs(s.vz), leads = shuf && f.m * s.vx > 0, lag = (s.x - (leads ? f : o).x) * sign(s.vx)
        // whichever foot the body is leaving behind steps next, whatever the beat says
        const back = q => moving && wk < .5 ? ((s.x - q.x) * s.vx + (s.z - q.z) * s.vz) / max(.01, sp) : 0, bh = back(f), late = !held && bh > mix(.32, .4, rn) && (o.sw ? o.sw.k > .45 && bh > .42 || bh > .56 : bh >= back(o))
        // going sideways the foot on that side always opens the step: until it is out in front, the other one has nowhere to land
        const side = moving && !s.calm && !s.leap && rn < .5 && wk < .5 && abs(s.vx) > .6 && abs(s.vx) > abs(s.vz) * 1.2, front = f.m * s.vx > 0, out1 = ((front ? f : o).x - s.x) * sign(s.vx) < .1 && !o.sw
        const open = side && front && out1 && !held && (f.on || 0) > .04, first = open || this.first === n && moving && (!o.sw || o.sw.k > .4), wait = this.first && !first || side && !front && out1 && far < .75; if (first) this.first = null
        if (late || first) this.c = (duty - ph + 1.001) % 1
        f.on = (f.on || 0) + dt; if (!wait && (!s.plan || s.leap || sp > 2.2 || !o.sw || o.sw.k > .85 || far > .55) && (first || late && f.on > .05 || !(shuf && !leads && !o.sw && lag > -.02) && !held && (free || far > .6 && wk < .5) && f.on > .09 && ((due && (moving || err > .12)) || moving && far > mix(mix(leads && lag > .1 ? .1 : .5, .66, rn), .56, wk)))) { f.plan = null; const beatC = min(duty * T, .84 / max(1, sp)) + .21, even = clamp((o.sw ? o.sw.dur * (1 - o.sw.k) : -(o.on || 0)) + beatC / 2, .15, .3) /* at a run every step lands half a stride after the other foot: a stride that has lost its rhythm finds it again in one step */; this.lift(f, wk < .5 && rn > .6 && sp > 2.5 && !first ? even : late || first ? mix(.16, .21, rn) : max(mix(.15, .23, rn), (due ? 1 - u : 1 - duty) * T * (s.walk && (this.n = (this.n || 0) + 1) < 3 ? .72 : 1)), () => {
          const r = f.sw.dur * (1 - f.sw.k), h = r + (f.sw.ahead ??= this.go ? this.duty * this.T * mix(mix(.5, .34, rn), .42, wk) : 0), q = this.spot(f), k = min(1, (s.left + .06) / max(.01, this.sp * h)); const bx = s.x + s.vx * r * k, X = bx + clamp(q[0] + s.vx * h * k - bx, -.68, .68), side = (1 - ss(.2, .8, rn)) * (1 - ss(.2, .6, wk)), gap = .24 - f.m * (X - o.x); const brace = f.sw.brace ??= wk < .5 && !s.calm && f.m * s.vx > 0 ? .17 * ss(1, .35, s.left) * ss(1.2, 2.8, this.sp) : 0 // the last step lands wide and stops you
          return [X + f.m * brace + (gap > 0 && !(s.stance && !moving) ? f.m * gap * side : 0), q[1] + s.vz * h * k, q[2]] // side steps push off a wide base: the shoes never meet
        }, null, mix(mix(.045 + .012 * min(4, sp), .36, rn), .05, wk)) }
      }
      const amp = mix(mix(.35, 1, rn), .95, wk) * (moving ? 1 : .3)
      if (f.sw) {
        const w = f.sw; w.k = min(1, w.k + dt / w.dur * (1 + wk * 2.2 * ss(.5, .7, hypot(o.x - s.x, o.z - s.z)))); // hurry when the other leg is running out of reach
         const k = w.k, e = k * k * k * (k * (k * 6 - 15) + 10), q0 = w.to(f), q = w.ahead === undefined ? q0 : w.q = w.q ? q0.map((v, i) => w.q[i] + (v - w.q[i]) * (1 - exp(-dt * 24))) : q0; let dy = q[2] - w.yaw; dy -= Math.round(dy / (2 * PI)) * 2 * PI
        f.x = mix(w.x, q[0], e); f.z = mix(w.z, q[1], e); if (w.arc) { const a = sin(PI * k) ** 2; f.x += w.arc[0] * a; f.z += w.arc[1] * a } if (w.v) { const q = (k - 6 * k ** 3 + 8 * k ** 4 - 3 * k ** 5) * w.dur; f.x += w.v[0] * q; f.z += w.v[1] * q } /* a foot already in the air changes its mind without stopping dead */ f.yaw = w.yaw + dy * e; f.y = max(0, w.v ? w.v[2] * (k - 6 * k ** 3 + 8 * k ** 4 - 3 * k ** 5) * w.dur : 0) + w.y * (1 - e) + w.h * sin(PI * k * (1 + (w.h > .1 ? .3 + .4 * rn : 0) * (1 - k))) ** 2;
        if (w.ahead !== undefined && sp > .6 && wk < .5) { // the foot travels with the body and only reaches as far ahead as it will land: the knee leads, the shin follows
          const vx = s.vx / sp, vz = s.vz / sp, p0 = this.spot(f), D = (p0[0] - s.x) * vx + (p0[1] - s.z) * vz + duty * T * mix(.5, .34, rn) * sp - .05, over = (f.x - s.x) * vx + (f.z - s.z) * vz - D; if (over > 0) { const q = (over - .2 * (1 - exp(-over / .2))) * ss(.6, 1.8, sp); f.x -= vx * q; f.z -= vz * q }
        } f.toe = mix(w.toe, mix(.16, .3, wk) * amp, ss(mix(.15, .05, wk), mix(.85, .8, wk), k)) - (w.h > .1 ? (.5 + .6 * rn) * sin(PI * min(1, k * 1.6)) ** 2 : 0)
        if (k >= 1) { f.y = 0; f.sw = null; f.on = 0; if (s.walk && this.n < 3) this.c = (duty + (n === 'R' ? .5 : 0)) % 1 } // the first steps follow each other promptly
      } else {
        const push = moving && !held ? -amp * ss(duty * mix(.55, .5, wk), duty, u) * (u < duty + .05 ? 1 : 0) : 0; f.toe += (push - f.toe) * (1 - exp(-dt * mix(30, 20, wk)))
        if (f.plan?.[6] && s.plan) { const [, t1, x, z, , , sl] = f.plan, q = 1 - ss(t1, t1 + .36, s.plan.t); [f.x, f.z] = near(x - sl[0] * q, z - sl[1] * q); if (q <= 0) f.plan = null } // gliding into the ball on clay
      }
      if (dt > 0) { f.vx = (f.x - x0) / dt; f.vy = (f.y - y0) / dt; f.vz = (f.z - z0) / dt }
    }
    // how far the right foot leads the left, along the way we face: drives hips, shoulders and arms
    this.g = clamp(((F.R.x - F.L.x) * sin(turn) - (F.R.z - F.L.z) * cos(turn)) / .85, -1, 1) * max(rn, wk) * ss(.2, 1, sp)
    const beat = cos(4 * PI * (this.c - duty / 2)), act = ss(.2, 1, sp); let hip = mix(mix(.855, .885, rn), .981, wk) - (s.low || 0) + act * (rn * -.032 * beat + wk * .016 * beat + (1 - rn) * (1 - wk) * -.012 * beat)
    // the hips can only be as high as both planted legs allow
    for (const n of 'RL') if (!F[n].sw) { const f = F[n], m = f.m, [hx, hz] = out(m * .09, 0, turn), [fw, up] = roll(f.toe), d = hypot(f.x + sin(f.yaw) * fw - s.x - hx - (s.hx || 0), f.z - cos(f.yaw) * fw - s.z - hz - (s.hz || 0)); hip = min(hip, sqrt(max(.18, mix(.672, .815, max(wk, .75 * (s.tall || 0))) - d * d)) + mix(.06, .073, max(wk, s.tall || 0)) + .019 * wk + up) }
    this.hipY = spring(this.hip, hip, mix(15, 24, wk), dt)
    const sup = (F.R.sw ? 0 : 1) - (F.L.sw ? 0 : 1); this.side = spring(this.sway, sup * mix(.02, .028, wk) * act, 12, dt)
    return this
  }
}
/** Getting around the court: how fast, how hard, and when to stop. */
export class Mover {
  /** by: seconds until you have to be there. Left out, the player recovers at an easy pace. */
  go(x, z, by = null, wait = 0) { this.tx = x; this.tz = z; this.by = by; this.wait = wait; this.stroll = 0; this.glide = false }
  /** Drift there without ever pushing off or braking hard: for shifting about while you wait. */
  drift(x, z) { this.go(x, z); this.glide = true }
  /** Walk there between points, quicker when it is far. */
  walk(x, z) { this.go(x, z); this.stroll = min(1.25, max(1.15, hypot(x - this.x, z - this.z) / 6)) }
  get there() { return hypot(this.tx - this.x, this.tz - this.z) < .15 }
  /** Accelerate like legs do: push off, cruise, brake in time. */
  travel(dt) {
    if (this.wait > 0) { this.wait -= dt } else if (this.by != null) this.by -= dt
    const dx = this.tx - this.x, dz = this.tz - this.z, d = hypot(dx, dz), P = this.stroll ? { v: this.stroll, a: 1.9 } : this.calm ? { v: .72, a: 2.6 } : pace(d, this.by == null ? null : max(0, this.by - .14), this.max, this.u ? max(0, (this.u.x * dx + this.u.z * dz) / max(.01, d)) : 0)
    const v = this.glide ? min(1.4, 4.4 * max(0, d - .13 * hypot(this.vx, this.vz))) : this.wait > 0 || d < .02 ? 0 : min(P.v, sqrt(2 * (this.stroll ? 2 : this.calm ? 1.1 : this.by == null ? 5 : 15) * max(0, d - (this.stroll || this.calm ? 0 : hypot(this.vx, this.vz) * (this.by == null ? .08 : .045))))) // the brakes take a moment to bite: begin that much sooner, and stop on the spot instead of past it
    const wx = d > .001 ? dx / d * v : 0, wz = d > .001 ? dz / d * v : 0
    const ex = wx - (this.u?.x ?? 0), ez = wz - (this.u?.z ?? 0); const e = hypot(ex, ez), lim = (this.glide ? 5 : max(P.a, this.stroll ? 1.9 : this.calm ? 2.6 : this.by == null ? 6 : 16)) * dt, k = e > lim ? lim / e : 1, px = this.vx, pz = this.vz
    const u = this.u ??= { x: this.vx, z: this.vz }; u.x += (wx - u.x) * k; u.z += (wz - u.z) * k; const soft = 1 - exp(-dt * (this.stroll || this.calm || this.glide ? 9 : this.by == null ? 14 : 24)) // a push builds up, it does not switch on
    this.vx += (u.x - this.vx) * soft; this.vz += (u.z - this.vz) * soft; this.x += this.vx * dt; this.z += this.vz * dt
    if (dt > 0) { const q = 1 - exp(-dt * 9); this.ax += ((this.vx - px) / dt - this.ax) * q; this.az += ((this.vz - pz) / dt - this.az) * q }
    return d
  }
}
