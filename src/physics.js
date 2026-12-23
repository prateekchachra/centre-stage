// Ball flight in SI units. Court centre is the origin, y is up, z runs along the court.
export const R = 0.0335
const G = 9.81
const K = (1.21 * Math.PI * R * R) / (2 * 0.0577) // rho*A/2m
const CD = 0.55
const ALPHA = 0.55 // hollow-sphere inertia factor
export const COURT = { half: 11.885, single: 4.115, double: 5.485, service: 6.4, post: 6.4 }

export const netHeight = x => 0.914 + 0.156 * Math.min(1, Math.abs(x) / COURT.post)

export const makeBall = () => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 })
export const speedOf = b => Math.hypot(b.vx, b.vy, b.vz)

export function step(b, dt, surf) {
  const v = speedOf(b)
  let ax = 0, ay = -G, az = 0
  if (v > 0.01) {
    const w = Math.hypot(b.wx, b.wy, b.wz)
    const d = K * CD * v
    ax -= d * b.vx; ay -= d * b.vy; az -= d * b.vz
    if (w > 1) {
      const cl = 1 / (2 + v / (R * w))
      const f = (K * cl * v) / w // |w x v| <= w*v
      ax += f * (b.wy * b.vz - b.wz * b.vy)
      ay += f * (b.wz * b.vx - b.wx * b.vz)
      az += f * (b.wx * b.vy - b.wy * b.vx)
    }
  }
  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
  if (b.y < R && b.vy < 0) { const real = b.vy < -.35; bounce(b, surf); if (!real) { const k = Math.exp(-dt * 1.3); b.vx *= k; b.vz *= k } return real } // below that it is rolling, not bouncing
  return false
}

export function bounce(b, surf) {
  b.y = R
  const vn = -b.vy
  b.vy = vn < 0.35 ? 0 : surf.e * vn
  // slip velocity of the contact patch: v + w x (0,-R,0)
  const sx = b.vx + b.wz * R, sz = b.vz - b.wx * R
  const s = Math.hypot(sx, sz)
  if (s > 1e-4) {
    const j = Math.min(surf.mu * (1 + surf.e) * vn, s / (1 + 1 / ALPHA))
    const dx = (-j * sx) / s, dz = (-j * sz) / s
    b.vx += dx; b.vz += dz
    // dw = (-R up) x dv / (alpha R^2)
    b.wx += -dz / (ALPHA * R)
    b.wz += dx / (ALPHA * R)
  }
  b.wy *= 0.7
}

/** Samples of the flight ahead, with the running bounce count. Ignores the net. */
export function predict(b0, surf, T = 4, dt = 1 / 120) {
  const b = { ...b0 }, out = []
  let n = 0
  for (let t = dt; t < T; t += dt) {
    if (step(b, dt, surf)) n++
    out.push({ t, x: b.x, y: b.y, z: b.z, vy: b.vy, n })
    if (n > 1) break
  }
  return out
}

export function launch(from, yaw, pitch, speed, top, side = 0) {
  const c = Math.cos(pitch), hx = Math.sin(yaw), hz = -Math.cos(yaw)
  const b = { x: from.x, y: from.y, z: from.z, vx: hx * c * speed, vy: Math.sin(pitch) * speed, vz: hz * c * speed, wx: 0, wy: side, wz: 0 }
  // topspin axis is up x heading
  b.wx = top * hz; b.wz = -top * hx
  return b
}

function fly(b0) {
  const b = { ...b0 }, dt = 1 / 150, s = Math.sign(b.z) || 1
  let clear = null
  for (let i = 0; i < 700; i++) {
    const pz = b.z, py = b.y, px = b.x
    if (step(b, dt, { e: 0, mu: 0 })) return { x: b.x, z: b.z, clear, t: i * dt }
    if (clear === null && pz * s > 0 && b.z * s <= 0) {
      const k = pz / (pz - b.z)
      clear = py + (b.y - py) * k - netHeight(px + (b.x - px) * k)
    }
  }
  return { x: b.x, z: b.z, clear, t: 5 }
}

/** The drop shot: the flattest gentle arc that clears the net, lands on `to` and bounces twice inside the service box, whatever pace that takes. Slick courts ask for a higher one. */
export function solveDrop(from, to, top, margin = .15, surf = null) {
  const want = Math.hypot(to.x - from.x, to.z - from.z), yaw = Math.atan2(to.x - from.x, -(to.z - from.z)); let b = null
  for (let p = .12; p < 1; p += .04) {
    let lo = 5, hi = 24
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2, l = fly(launch(from, yaw, p, m, top)); Math.hypot(l.x - from.x, l.z - from.z) < want ? (lo = m) : (hi = m) }
    b = launch(from, yaw, p, (lo + hi) / 2, top); const l = fly(b); b.clear = l.clear; b.flight = l.t
    if (l.clear > margin && (!surf || Math.abs(predict(b, surf, 5).at(-1).z) < 5.9)) break
  }
  return b
}

/** Launch that lands on `to`. Slows the shot until it clears the net by `margin`. */
export function solve(from, to, speed, top, { margin = 0.12, side = 0, lob = false } = {}) {
  const want = Math.hypot(to.x - from.x, to.z - from.z)
  for (let tries = 0; tries < 26; tries++, speed *= 0.95) {
    let yaw = Math.atan2(to.x - from.x, -(to.z - from.z)), b
    let ok = true
    for (let k = 0; k < 3; k++) {
      const range = p => { const l = fly(launch(from, yaw, p, speed, top, side)); return Math.hypot(l.x - from.x, l.z - from.z) }
      let lo, hi
      if (lob) { lo = 1.35; hi = 0.72 } else { lo = -0.32; hi = 0.62 }
      if (range(hi) < want || range(lo) > want) { ok = false; break }
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; range(m) < want ? (lo = m) : (hi = m) }
      b = launch(from, yaw, (lo + hi) / 2, speed, top, side)
      const l = fly(b)
      yaw += Math.atan2(to.x - from.x, -(to.z - from.z)) - Math.atan2(l.x - from.x, -(l.z - from.z))
      b.clear = l.clear; b.flight = l.t
    }
    if (ok && b.clear !== null && b.clear > margin) return b
    if (!ok && !lob) speed *= 1.0
    if (lob && !ok) speed *= 1.12
  }
  return launch(from, Math.atan2(to.x - from.x, -(to.z - from.z)), 0.3, 21, 100)
}
