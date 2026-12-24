// Real cloth. Each garment is a net of a couple of thousand points that has weight, does not stretch, resists folding and
// lies on the body; the fine mesh you see is carried by that net on the graphics card.
import * as THREE from 'three'
import { wind } from './cloth.js'
const { min, max, sqrt, hypot, abs, exp } = Math
const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
export const REACH = 8 // how many points of the net carry each point of the mesh
// How far cloth may stray from where the body alone would carry it, by the place it has in the garment. x,y,z as cut; arm: 0 at the shoulder joint, 1 at the elbow.
const SHIRT = (x, y, arm) => abs(x) > .2 && arm > .02 ? .03 + .02 * ss(.08, .5, arm) : .003 + .032 * ss(.1, .2, abs(x)) * ss(1.3, 1.36, y) + .017 * ss(1.47, 1.34, y) + .075 * ss(1.36, .95, y)
const FREE = {
  shirt: (x, y, z, arm) => SHIRT(x, y, arm),
  tank: (x, y) => .0015 + .012 * ss(1.0, 1.08, y) * ss(1.2, 1.12, y),
  shorts: (x, y) => .002 + .045 * ss(.93, .72, y),
  skirt: (x, y) => .0005 + .1 * ss(.93, .72, y),
}
const BEND = { shirt: 2e-4, tank: 6e-4, shorts: 1.4e-4, skirt: 1.2e-4 }, STEP = { shirt: .0215, tank: .019, shorts: .019, skirt: .018 }

/** Works out the net for one garment, once. `skin`: the body's own points and directions, to know how far off it the cloth lies. */
export function weave(geo, kind, skin, arm, under) {
  if (under) skin = Float32Array.from([...skin, ...under.attributes.position.array]) // what it is worn over
  const P = geo.attributes.position.array, N0 = geo.attributes.normal, U = geo.attributes.uv, ix = geo.index.array, n = P.length / 3, h = STEP[kind], nb = Array.from({ length: n }, () => []), seen = new Map()
  for (let t = 0; t < ix.length; t += 3) for (let k = 0; k < 3; k++) { const a = ix[t + k], b = ix[t + (k + 1) % 3], key = a < b ? a * 65536 + b : b * 65536 + a; if (!seen.has(key)) { nb[a].push(b); nb[b].push(a) } seen.set(key, (seen.get(key) || 0) + 1) }
  const edge = new Uint8Array(n), turned = i => U.getX(i) > .5; for (const [k, c] of seen) if (c === 1) { const a = Math.floor(k / 65536), b = k % 65536; if (!turned(a)) edge[a] = 1; if (!turned(b)) edge[b] = 1 }
  for (let i = 0; i < n; i++) if (!turned(i) && nb[i].some(turned)) edge[i] = 1
  // points of the net: first along the hems, then everywhere, no two closer than h
  const near = Array.from({ length: n }, () => []), mark = new Int32Array(n).fill(-1), node = [], order = [...Array(n).keys()].filter(i => !turned(i) && nb[i].length).sort((a, b) => edge[b] - edge[a] || (Math.imul(a, 2654435761) >>> 0) - (Math.imul(b, 2654435761) >>> 0))
  const flood = (i, R, f) => { const st = [i]; mark[i] = i; for (let q = 0; q < st.length; q++) { const v = st[q], d = hypot(P[v * 3] - P[i * 3], P[v * 3 + 1] - P[i * 3 + 1], P[v * 3 + 2] - P[i * 3 + 2]); if (d > R) continue; f(v, d); for (const w of nb[v]) if (mark[w] !== i) { mark[w] = i; st.push(w) } } }
  const taken = new Uint8Array(n); for (const i of order) if (!taken[i]) { node.push(i); flood(i, edge[i] ? h * .8 : h * .86, v => { taken[v] = 1 }) }
  mark.fill(-1); node.forEach((i, k) => flood(i, h * 2.6, (v, d) => near[v].push([d, k])))
  const m = node.length, own = new Int32Array(n), ids = new Uint16Array(n * REACH), ws = new Float32Array(n * REACH)
  for (let v = 0; v < n; v++) {
    const L = near[v].sort((a, b) => a[0] - b[0]).slice(0, REACH); if (!L.length) L.push([0, 0]); own[v] = L[0][1]
    const R = max(h * 1.5, L[L.length - 1][0] * 1.02), w = L.map(([d]) => (1 - (d / R) ** 2) ** 2), s0 = w.reduce((a, b) => a + b, 0) || 1; for (let i = 0; i < w.length; i++) w[i] /= s0
    // weights that also carry the slope, so a hem is not pulled inward by having neighbours on one side only
    const D = L.map(([, k]) => [0, 1, 2].map(c => P[node[k] * 3 + c] - P[v * 3 + c])), c = [0, 0, 0], M = [0, 0, 0, 0, 0, 0]; D.forEach((d, i) => { for (let a = 0; a < 3; a++) c[a] += w[i] * d[a] })
    D.forEach((d, i) => { const e = d.map((x, a) => x - c[a]); M[0] += w[i] * e[0] * e[0]; M[1] += w[i] * e[0] * e[1]; M[2] += w[i] * e[0] * e[2]; M[3] += w[i] * e[1] * e[1]; M[4] += w[i] * e[1] * e[2]; M[5] += w[i] * e[2] * e[2] })
    const r = h * h * .025; M[0] += r; M[3] += r; M[5] += r; const [a, b, d, e, f, g] = M, det = a * (e * g - f * f) - b * (b * g - f * d) + d * (b * f - e * d)
    if (det > 1e-18) { const q = c.map(x => -x), X = [(q[0] * (e * g - f * f) - b * (q[1] * g - f * q[2]) + d * (q[1] * f - e * q[2])) / det, (a * (q[1] * g - f * q[2]) - q[0] * (b * g - f * d) + d * (b * q[2] - q[1] * d)) / det, (a * (e * q[2] - q[1] * f) - b * (b * q[2] - q[1] * d) + q[0] * (b * f - e * d)) / det]; D.forEach((dd, i) => { const s = w[i] * dd.reduce((t, x, k) => t + (x - c[k]) * X[k], 0); w[i] += s }) }
    L.forEach(([, k], i) => { ids[v * REACH + i] = k; ws[v * REACH + i] = w[i] })
  }
  // threads along the net, and stiffer ones across each fold
  const tri = [], had = new Set(), across = new Map(), E = [], B = []
  for (let t = 0; t < ix.length; t += 3) { const a = own[ix[t]], b = own[ix[t + 1]], c = own[ix[t + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (!had.has(k)) { had.add(k); tri.push(a, b, c) } }
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3], o = tri[t + (k + 2) % 3], key = min(a, b) * 65536 + max(a, b); if (across.has(key)) { const q = across.get(key); if (q >= 0 && q !== o) B.push(q, o); across.set(key, -1) } else { across.set(key, o); E.push(a, b) } }
  // the cloth is cut to its ironed shape: folds it was modelled with must not leave it too wide
  let flat = Float64Array.from({ length: m * 3 }, (_, i) => P[node[Math.floor(i / 3)] * 3 + i % 3]); const lone = new Uint8Array(m); node.forEach((v, k) => { lone[k] = edge[v] })
  if (kind !== 'skirt') for (let r = 0; r < 70; r++) { const f = r % 2 ? -.52 : .5, q = new Float64Array(m * 3), c = new Float64Array(m); for (let i = 0; i < E.length; i += 2) { const a = E[i], b = E[i + 1]; for (let k = 0; k < 3; k++) { q[a * 3 + k] += flat[b * 3 + k]; q[b * 3 + k] += flat[a * 3 + k] } c[a]++; c[b]++ } flat = flat.map((v, i) => { const k = Math.floor(i / 3); return lone[k] || !c[k] ? v : v + (q[i] / c[k] - v) * f }) }
  const at = (a, b) => hypot(flat[a * 3] - flat[b * 3], flat[a * 3 + 1] - flat[b * 3 + 1], flat[a * 3 + 2] - flat[b * 3 + 2])
  const g = { kind, m, ids, ws, tri: Uint16Array.from(tri), E: Uint16Array.from(E), B: Uint16Array.from(B), Le: new Float32Array(E.length / 2), Lb: new Float32Array(B.length / 2), rest: new Float32Array(m * 3), nor: new Float32Array(m * 3), free: new Float32Array(m), gap: new Float32Array(m), ji: new Uint8Array(m * 4), jw: new Float32Array(m * 4), hemmed: new Uint8Array(m) }
  for (let i = 0; i < g.Le.length; i++) g.Le[i] = at(E[i * 2], E[i * 2 + 1]) * (kind === 'shirt' ? .985 : 1); for (let i = 0; i < g.Lb.length; i++) g.Lb[i] = at(B[i * 2], B[i * 2 + 1])
  const fn = new Float64Array(m * 3); for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3], u = [0, 1, 2].map(k => flat[b + k] - flat[a + k]), v = [0, 1, 2].map(k => flat[c + k] - flat[a + k]), q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) fn[i + k] += q[k] }
  const SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, cell = new Map(), C = .04, ck = (x, y, z) => `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)}`
  for (let i = 0; i < skin.length; i += 3) { const k = ck(skin[i], skin[i + 1], skin[i + 2]); (cell.get(k) || cell.set(k, []).get(k)).push(i) }
  node.forEach((v, k) => {
    const x = flat[k * 3], y = flat[k * 3 + 1], z = flat[k * 3 + 2], a = kind === 'skirt' ? [N0.getX(v), N0.getY(v), N0.getZ(v)] : [fn[k * 3], fn[k * 3 + 1], fn[k * 3 + 2]], l = hypot(...a) || 1; g.rest.set([x, y, z], k * 3); g.nor.set(a.map(q => q / l), k * 3); g.hemmed[k] = edge[v]
    g.free[k] = FREE[kind](x, y, z, arm(x, y, z)); let s = 0; for (let q = 0; q < 4; q++) { g.ji[k * 4 + q] = SI.getComponent(v, q); s += g.jw[k * 4 + q] = SW.getComponent(v, q) } for (let q = 0; q < 4; q++) g.jw[k * 4 + q] /= s || 1
    let best = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let o = -1; o < 2; o++) for (const p of cell.get(ck(x + i * C, y + j * C, z + o * C)) || []) { const dx = x - skin[p], dy = y - skin[p + 1], dz = z - skin[p + 2], along = (dx * a[0] + dy * a[1] + dz * a[2]) / l, side = sqrt(max(0, dx * dx + dy * dy + dz * dz - along * along)); if (side < .022 && along > -.01) best = min(best, along) }
    g.gap[k] = best === 9 ? .05 : max(.002, best) // cloth this far off the skin may sink no deeper than the skin
  })
  return g
}

/** One garment on one body. */
export class Garment {
  constructor(net) {
    const m = net.m; this.net = net; this.x = new Float64Array(m * 3); this.p = new Float64Array(m * 3); this.s = new Float64Array(m * 3); this.o = new Float64Array(m * 3); this.b = new Float64Array(m * 3); this.n = new Float64Array(m * 3); this.fresh = true; this.mid = new Float64Array(m * 3)
    this.data = new Float32Array(m * 4 * 4); this.tex = new THREE.DataTexture(this.data, m, 4, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; this.u = { uNet: { value: this.tex } }
  }
  /** bones: 12 numbers each, body space. root: body space to world. */
  step(dt, bones, root, inv, bars, sub = 5) {
    const { m, rest, nor, ji, jw, E, B, Le, Lb, tri, free, gap, kind } = this.net, { x, p, s, o, b, n, mid, data } = this, R = root.elements, scale = hypot(R[0], R[1], R[2]), first = this.fresh
    if (!first) o.set(s)
    for (let i = 0; i < m; i++) { // where the body alone would carry every point, and which way is out
      const i3 = i * 3, X = rest[i3], Y = rest[i3 + 1], Z = rest[i3 + 2], U = nor[i3], V = nor[i3 + 1], W = nor[i3 + 2]; let a = 0, c = 0, d = 0, e = 0, f = 0, g = 0
      for (let q = 0; q < 4; q++) { const w = jw[i * 4 + q]; if (w === 0) continue; const k = ji[i * 4 + q] * 12; a += w * (bones[k] * X + bones[k + 3] * Y + bones[k + 6] * Z + bones[k + 9]); c += w * (bones[k + 1] * X + bones[k + 4] * Y + bones[k + 7] * Z + bones[k + 10]); d += w * (bones[k + 2] * X + bones[k + 5] * Y + bones[k + 8] * Z + bones[k + 11]); e += w * (bones[k] * U + bones[k + 3] * V + bones[k + 6] * W); f += w * (bones[k + 1] * U + bones[k + 4] * V + bones[k + 7] * W); g += w * (bones[k + 2] * U + bones[k + 5] * V + bones[k + 8] * W) }
      mid[i3] = a; mid[i3 + 1] = c; mid[i3 + 2] = d; s[i3] = R[0] * a + R[4] * c + R[8] * d + R[12]; s[i3 + 1] = R[1] * a + R[5] * c + R[9] * d + R[13]; s[i3 + 2] = R[2] * a + R[6] * c + R[10] * d + R[14]
      const l = scale * (hypot(e, f, g) || 1); b[i3] = (R[0] * e + R[4] * f + R[8] * g) / l; b[i3 + 1] = (R[1] * e + R[5] * f + R[9] * g) / l; b[i3 + 2] = (R[2] * e + R[6] * f + R[10] * g) / l
    }
    if (!first) { const jump = hypot(s[0] - o[0], s[1] - o[1], s[2] - o[2]); if (!(jump < .6)) this.fresh = true }
    let N = sub, run = dt; if (this.fresh) { x.set(s); p.set(s); o.set(s); N = 40; run = .5; this.fresh = false } else if (!(dt > 0)) N = 0; run = min(run, N > sub ? .5 : 1 / 28)
    const H = run / max(1, N), damp = exp(-H * 2.6), drag = 1 - exp(-H * (kind === 'skirt' ? 3.2 : 2.4)), ab = BEND[kind] / (H * H), fall = -9.81 * H * H, S = scale
    for (let k = 1; k <= N; k++) {
      const u = k / N; this.outs()
      for (let i = 0; i < m; i++) { const i3 = i * 3; let vx = (x[i3] - p[i3]) * damp, vy = (x[i3 + 1] - p[i3 + 1]) * damp, vz = (x[i3 + 2] - p[i3 + 2]) * damp // air pushes on what faces it
        const wx = wind.x * H - vx, wz = wind.z * H - vz, f = (wx * n[i3] - vy * n[i3 + 1] + wz * n[i3 + 2]) * drag * 1.6; vx += n[i3] * f; vy += n[i3 + 1] * f + fall; vz += n[i3 + 2] * f; const v2 = vx * vx + vy * vy + vz * vz, cap = 14 * H; if (v2 > cap * cap) { const q = cap / sqrt(v2); vx *= q; vy *= q; vz *= q }
        p[i3] = x[i3]; p[i3 + 1] = x[i3 + 1]; p[i3 + 2] = x[i3 + 2]; x[i3] += vx; x[i3 + 1] += vy; x[i3 + 2] += vz }
      for (let j = 0; j < Lb.length; j++) { const a = B[j * 2] * 3, c = B[j * 2 + 1] * 3, dx = x[c] - x[a], dy = x[c + 1] - x[a + 1], dz = x[c + 2] - x[a + 2], d = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, q = (d - Lb[j] * S) / d / (2 + ab); x[a] += dx * q; x[a + 1] += dy * q; x[a + 2] += dz * q; x[c] -= dx * q; x[c + 1] -= dy * q; x[c + 2] -= dz * q }
      { const nE = Le.length, back = 0; for (let j0 = 0; j0 < nE; j0++) { const j = back ? nE - 1 - j0 : j0, a = E[j * 2] * 3, c = E[j * 2 + 1] * 3, dx = x[c] - x[a], dy = x[c + 1] - x[a + 1], dz = x[c + 2] - x[a + 2], d = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, e = d - Le[j] * S, q = e / d * (e > 0 ? .5 : .32); x[a] += dx * q; x[a + 1] += dy * q; x[a + 2] += dz * q; x[c] -= dx * q; x[c + 1] -= dy * q; x[c + 2] -= dz * q } }
      for (let i = 0; i < m; i++) { const i3 = i * 3, tx = o[i3] + (s[i3] - o[i3]) * u, ty = o[i3 + 1] + (s[i3 + 1] - o[i3 + 1]) * u, tz = o[i3 + 2] + (s[i3 + 2] - o[i3 + 2]) * u
        let dx = x[i3] - tx, dy = x[i3 + 1] - ty, dz = x[i3 + 2] - tz; const l = sqrt(dx * dx + dy * dy + dz * dz), F = free[i] * S; if (l > F) { const q = F / l; dx *= q; dy *= q; dz *= q }
        const deep = dx * b[i3] + dy * b[i3 + 1] + dz * b[i3 + 2] + (gap[i] - .0025) * S; if (deep < 0) { dx -= b[i3] * deep; dy -= b[i3 + 1] * deep; dz -= b[i3 + 2] * deep; const g = kind === 'shirt' ? .06 : .3, qx = x[i3] - p[i3], qy = x[i3 + 1] - p[i3 + 1], qz = x[i3 + 2] - p[i3 + 2], mx = (s[i3] - o[i3]) / N, my = (s[i3 + 1] - o[i3 + 1]) / N, mz = (s[i3 + 2] - o[i3 + 2]) / N; p[i3] += (qx - mx) * g; p[i3 + 1] += (qy - my) * g; p[i3 + 2] += (qz - mz) * g } // it rubs on skin
        x[i3] = tx + dx; x[i3 + 1] = ty + dy; x[i3 + 2] = tz + dz }
    }
    if (bars && N) for (const [ax, ay, az, bx, by, bz, r] of bars) { // a lifted thigh pushes the hem out
      const ex = bx - ax, ey = by - ay, ez = bz - az, ll = ex * ex + ey * ey + ez * ez
      for (let i = 0; i < m; i++) { if (kind === 'shirt' && (rest[i * 3 + 1] > 1.06 || abs(rest[i * 3]) > .24)) continue; const i3 = i * 3, wx = x[i3] - ax, wy = x[i3 + 1] - ay, wz = x[i3 + 2] - az, q = (wx * ex + wy * ey + wz * ez) / ll; if (q < 0 || q > .75) continue; const dx = wx - ex * q, dy = wy - ey * q, dz = wz - ez * q, d = sqrt(dx * dx + dy * dy + dz * dz), R0 = r * (1 - .18 * q) * S; if (d > R0 || d < 1e-5 || q < .12) continue; const k = (R0 - d) / d; x[i3] += dx * k; x[i3 + 1] += dy * k; x[i3 + 2] += dz * k; p[i3] += dx * k; p[i3 + 1] += dy * k; p[i3 + 2] += dz * k } }
    this.outs(); const I = inv.elements, r1 = m * 4, r2 = m * 8, r3 = m * 12
    for (let i = 0; i < m; i++) { const i3 = i * 3, q = i * 4, dx = x[i3] - s[i3], dy = x[i3 + 1] - s[i3 + 1], dz = x[i3 + 2] - s[i3 + 2]
      data[q] = mid[i3]; data[q + 1] = mid[i3 + 1]; data[q + 2] = mid[i3 + 2]; data[r1 + q] = I[0] * dx + I[4] * dy + I[8] * dz; data[r1 + q + 1] = I[1] * dx + I[5] * dy + I[9] * dz; data[r1 + q + 2] = I[2] * dx + I[6] * dy + I[10] * dz; data[r1 + q + 3] = ss(.003, .03, free[i])
      const nx = n[i3], ny = n[i3 + 1], nz = n[i3 + 2]; data[r2 + q] = (I[0] * nx + I[4] * ny + I[8] * nz) * scale; data[r2 + q + 1] = (I[1] * nx + I[5] * ny + I[9] * nz) * scale; data[r2 + q + 2] = (I[2] * nx + I[6] * ny + I[10] * nz) * scale
      const bx = b[i3], by = b[i3 + 1], bz = b[i3 + 2]; data[r3 + q] = (I[0] * bx + I[4] * by + I[8] * bz) * scale; data[r3 + q + 1] = (I[1] * bx + I[5] * by + I[9] * bz) * scale; data[r3 + q + 2] = (I[2] * bx + I[6] * by + I[10] * bz) * scale }
    this.tex.needsUpdate = true
  }
  /** Which way every point of the net faces now. */
  outs() {
    const { tri, m } = this.net, { x, n, b } = this; n.fill(0)
    for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, c = tri[t + 1] * 3, d = tri[t + 2] * 3, ax = x[c] - x[a], ay = x[c + 1] - x[a + 1], az = x[c + 2] - x[a + 2], bx = x[d] - x[a], by = x[d + 1] - x[a + 1], bz = x[d + 2] - x[a + 2]; const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
      n[a] += nx; n[a + 1] += ny; n[a + 2] += nz; n[c] += nx; n[c + 1] += ny; n[c + 2] += nz; n[d] += nx; n[d + 1] += ny; n[d + 2] += nz }
    let s = 0; for (let i = 0; i < m; i++) { const q = i * 3, l = 1 / (sqrt(n[q] * n[q] + n[q + 1] * n[q + 1] + n[q + 2] * n[q + 2]) || 1); n[q] *= l; n[q + 1] *= l; n[q + 2] *= l; s += n[q] * b[q] + n[q + 1] * b[q + 1] + n[q + 2] * b[q + 2] }
    if (s < 0) for (let i = 0; i < m * 3; i++) n[i] = -n[i] // a left-hander is a mirror image
  }
}
const NET = `attribute vec4 net0,net1,netw0,netw1; uniform sampler2D uNet; vec3 netM,netO,netN,netB; float netF;
void netAt(){ netM=netO=netN=netB=vec3(0.); netF=0.; for(int i=0;i<8;i++){ int k=int((i<4?net0[i]:net1[i-4])+.5); float w=i<4?netw0[i]:netw1[i-4]; netM+=w*texelFetch(uNet,ivec2(k,0),0).xyz; vec4 o=texelFetch(uNet,ivec2(k,1),0); netO+=w*o.xyz; netF+=w*o.w; netN+=w*texelFetch(uNet,ivec2(k,2),0).xyz; netB+=w*texelFetch(uNet,ivec2(k,3),0).xyz; } netF=clamp(netF,0.,1.); }`
/** Counts as this many metres further off than it is, so what is worn over it always hides it. */
export const behind = m => `{ float w9=gl_Position.w; gl_Position.z=w9-(w9-gl_Position.z)*w9/(w9+${m}); }`
/** Lets the net carry a material's points, or those of the depth material its shadow is drawn with. */
export function carried(sh, u, kind) {
  Object.assign(sh.uniforms, u)
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${NET}`)
    .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>\nnetAt(); vec3 own9=objectNormal; objectNormal=normalize(normalize(netN)+(normalize(objectNormal)-normalize(netB))*${kind === 'skirt' ? '.95' : '.12'}); objectNormal=normalize(mix(normalize(own9),objectNormal,netF));`)
    .replace('#include <skinning_vertex>', `#include <skinning_vertex>\nnetAt(); transformed=netM+netO+(transformed-netM)*${kind === 'skirt' ? '1.' : 'mix(1.,.18,netF)'};`)
    .replace('#include <project_vertex>', kind === 'shorts' ? '#include <project_vertex>\n' + behind('.06*smoothstep(.74,.84,position.y)') : '$&') // the shirt always wins over the top of the shorts under it
}
/** The mesh with its ties to the net. */
export function tied(geo, net) {
  const g = geo.clone(), n = geo.attributes.position.count, a = [0, 1].map(() => new Uint16Array(n * 4)), w = [0, 1].map(() => new Float32Array(n * 4))
  for (let i = 0; i < n; i++) for (let k = 0; k < REACH; k++) { a[k >> 2][i * 4 + (k & 3)] = net.ids[i * REACH + k]; w[k >> 2][i * 4 + (k & 3)] = net.ws[i * REACH + k] }
  // shade baked for the modelled folds is evened out: only the broad shade of armpit and waist stays
  if (geo.attributes.sky && net.kind !== 'skirt') { const A = geo.attributes.sky; let s = Float32Array.from({ length: n }, (_, i) => A.getX(i)); for (let r = 0; r < 3; r++) { const q = new Float32Array(net.m), c = new Float32Array(net.m); for (let i = 0; i < n; i++) for (let k = 0; k < REACH; k++) { const j = net.ids[i * REACH + k], u = max(0, net.ws[i * REACH + k]); q[j] += s[i] * u; c[j] += u } s = s.map((_, i) => { let v = 0, z = 0; for (let k = 0; k < REACH; k++) { const j = net.ids[i * REACH + k], u = max(0, net.ws[i * REACH + k]); v += q[j] / (c[j] || 1) * u; z += u } return v / (z || 1) }) } g.setAttribute('sky', new THREE.BufferAttribute(s, 1)) }
  for (const k of [0, 1]) { g.setAttribute('net' + k, new THREE.BufferAttribute(a[k], 4)); g.setAttribute('netw' + k, new THREE.BufferAttribute(w[k], 4)) } return g
}
