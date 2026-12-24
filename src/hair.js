// Short hair, grown lock by lock from the scalp of whoever wears it: each lock runs over the skull the way it is combed.
import * as THREE from 'three'
const { sin, cos, min, max, abs, atan2, hypot, exp, PI, sign } = Math, clamp = (v, a, b) => min(b, max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }, mix = (a, b, k) => a + (b - a) * k
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** Where hair begins, measured up from the eyes, from the middle of the forehead (0) round past the temple and the ear to the nape (PI). */
const LINE = [[0, .060], [.42, .063], [.74, .048], [.98, .014], [1.14, -.018], [1.3, -.024], [1.42, .014], [1.92, .014], [2.08, -.026], [2.5, -.064], [PI, -.074]]
export const hairline = a => { let i = 0; while (i < LINE.length - 2 && a > LINE[i + 1][0]) i++; const [p, q] = [LINE[i], LINE[i + 1]]; return mix(p[1], q[1], ss(p[0], q[0], a)) }
export const HAIRLINE = `float hairline(float a){ float y=${LINE[0][1].toFixed(3)}; ${LINE.slice(1).map(([a, y], i) => `y=mix(y,${y.toFixed(3)},smoothstep(${LINE[i][0].toFixed(3)},${a.toFixed(3)},a));`).join(' ')} return y; }`
const STYLE = {
  short: { n: 5200, len: [.052, .026, .013], up: [.0145, .008, .003], w: .0052, curl: 0 },
  ponytail: { n: 6200, len: [.1, .1, .1], up: [.0075, .0065, .005], w: .0046, curl: 0, tied: true },
  braid: { n: 6200, len: [.1, .1, .1], up: [.0075, .0065, .005], w: .0046, curl: 0, tied: true, low: true },
  long: { n: 7600, len: [.1, .1, .1], up: [.0165, .0125, .010], w: .0062, curl: .16, floor: -.150 },
  bob: { n: 7600, len: [.1, .1, .1], up: [.0145, .0135, .012], w: .0060, curl: .05, floor: -.112, part: true },
  crop: { n: 5600, len: [.020, .013, .008], up: [.008, .005, .0025], w: .0040, curl: 0 },
}
export const grows = k => k in STYLE, ties = k => !!STYLE[k]?.tied
/** head: its geometry; eye: {y}; hat: how the band or cap presses it down, (x, y, z) => share of the radius left, or null. */
export function growHair(head, eye, kind, press, seed = 7, tail = null) {
  const S = STYLE[kind], P = head.attributes.position, ix = head.index.array; let r0 = seed; const rnd = () => (r0 = r0 * 16807 % 2147483647) / 2147483647
  let z0 = 9, z1 = -9; for (let i = 0; i < P.count; i++) if (P.getY(i) > eye.y + .03) { z0 = min(z0, P.getZ(i)); z1 = max(z1, P.getZ(i)) } const zc = (z0 + z1) / 2, C = V(0, eye.y + .005, zc)
  const ear = (x, y, z) => abs(x) > .0775 && y < eye.y + .012 && y > eye.y - .06 && z > -.08 && z < .0
  // the skull as distances from its middle, so that locks can run over it
  const NA = 64, NB = 32, R = new Float32Array(NA * NB), K = new Float32Array(NA * NB), dirOf = (x, y, z) => [(atan2(x, -(z - zc)) / (2 * PI) + .5) * NA, Math.acos(clamp((y - C.y) / hypot(x, y - C.y, z - zc), -1, 1)) / PI * NB]
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y < eye.y - .1 || ear(x, y, z)) continue; const [a, b] = dirOf(x, y, z), j = min(NB - 1, b | 0) * NA + (a | 0) % NA; R[j] += hypot(x, y - C.y, z - zc); K[j]++ }
  for (let j = 0; j < R.length; j++) if (K[j]) R[j] /= K[j]
  for (let n = 0; n < 12; n++) { const Q = R.slice(); for (let b = 0; b < NB; b++) for (let a = 0; a < NA; a++) { const j = b * NA + a; if (K[j] && n > 1) continue; let s = 0, c = 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = clamp(b + v, 0, NB - 1) * NA + (a + u + NA) % NA; if (Q[q]) { s += Q[q]; c++ } } if (c) R[j] = K[j] ? mix(Q[j], s / c, .4) : s / c } }
  const skull = p => { const [a, b] = dirOf(p.x, p.y, p.z), u = a - .5, v = clamp(b - .5, 0, NB - 1.001), i = Math.floor(u), j = v | 0, f = u - i, g = v - j, at = (x, y) => R[min(NB - 1, y) * NA + (x + NA) % NA]; return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g) }
  // hair that is tied back: the tail is a mesh of its own, and everything else is combed to where it starts
  let tie = null, tailIx = null
  if (tail) {
    const T = tail.attributes.position, q = V(), far = Float32Array.from({ length: T.count }, (_, i) => { q.fromBufferAttribute(T, i); return q.y < C.y - .11 ? 1 : q.distanceTo(C) - skull(q) }), s = V(); let c = 0
    for (let i = 0; i < T.count; i++) if (far[i] > .02 && far[i] < .04 && T.getY(i) > eye.y - .06 && T.getZ(i) > zc + .04) { s.add(q.fromBufferAttribute(T, i)); c++ } tie = c ? s.divideScalar(c) : V(0, eye.y + .02, z1 + .02)
    if (S.low) { let z = 0, k = 0; for (let i = 0; i < T.count; i++) if (T.getY(i) < eye.y - .092 && T.getY(i) > eye.y - .112) { z += T.getZ(i); k++ } tie = V(0, eye.y - .102, z / max(1, k)) }
    const I = tail.index.array; tailIx = []; for (let t = 0; t < I.length; t += 3) if (max(far[I[t]], far[I[t + 1]], far[I[t + 2]]) > .013 && max(T.getZ(I[t]), T.getZ(I[t + 1]), T.getZ(I[t + 2])) > zc + .03 && (S.low ? max(T.getY(I[t]), T.getY(I[t + 1]), T.getY(I[t + 2])) < eye.y - .084 && max(abs(T.getX(I[t])), abs(T.getX(I[t + 1])), abs(T.getX(I[t + 2]))) < .046 : min(T.getY(I[t]), T.getY(I[t + 1]), T.getY(I[t + 2])) < tie.y - .004)) tailIx.push(I[t], I[t + 1], I[t + 2])
  }
  // where on the head a lock may start
  const tri = [], A = V(), B = V(), D = V(), N = V(); let sum = 0
  for (let t = 0; t < ix.length; t += 3) { A.fromBufferAttribute(P, ix[t]); B.fromBufferAttribute(P, ix[t + 1]); D.fromBufferAttribute(P, ix[t + 2]); const x = (A.x + B.x + D.x) / 3, y = (A.y + B.y + D.y) / 3, z = (A.z + B.z + D.z) / 3; if (ear(x, y, z) || y < eye.y + hairline(atan2(abs(x), zc - z)) - .004) continue; N.crossVectors(B.clone().sub(A), D.clone().sub(A)); const m = N.length(); if (N.dot(V(x, y - C.y, z - zc)) < 0) continue; sum += m; tri.push([sum, t]) }
  const M = tie || S.floor ? 8 : 5, pos = [], nor = [], uv = [], sky = [], idx = [], p = V(), rad = V(), flow = V(), side = V(), was = V()
  for (let n = 0; n < S.n; n++) {
    const q = rnd() * sum; let lo = 0, hi = tri.length - 1; while (lo < hi) { const m = lo + hi >> 1; tri[m][0] < q ? lo = m + 1 : hi = m } const t = tri[lo][1]; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v }
    A.fromBufferAttribute(P, ix[t]); B.fromBufferAttribute(P, ix[t + 1]); D.fromBufferAttribute(P, ix[t + 2]); p.copy(A).addScaledVector(B.sub(A), u).addScaledVector(D.sub(A), v)
    const edge = p.y - eye.y - hairline(atan2(abs(p.x), zc - p.z)), wob = sin(p.x * 310 + p.z * 190) * .0022 + rnd() * .004; if (edge < wob) continue
    rad.copy(p).sub(C).normalize(); const top = ss(.35, .72, rad.y), nape = ss(.9, .3, -rad.z + 1) * ss(eye.y + .01, eye.y - .05, p.y), fade = ss(0, .022, edge), low = 1 - ss(eye.y - .02, eye.y + .055, p.y)
    const pick = a => mix(mix(a[1], a[0], top), a[2], max(low * .8, nape)), len = pick(S.len) * (.72 + .5 * rnd()) * (.45 + .55 * fade), layer = rnd() ** .7, up = pick(S.up) * (.25 + .85 * layer) * (.35 + .65 * fade)
    const lock = sin(p.x * 95 + 1.7) * .5 + sin(p.z * 80 + p.x * 40) * .5, lean = (rnd() - .5) * .3 + lock * .2, front = ss(-.2, -.75, rad.z) * top, base = pos.length / 3, turn = (rnd() - .5) * .9, id = n % 97
    let rise = 0, run = len; if (S.floor) run = (p.y - eye.y - S.floor) * (.78 + .3 * rnd()) + top * .075; if (tie) run = p.distanceTo(tie) * (S.low ? 1.35 : 1.12) * (rnd() < .3 ? .45 + .5 * rnd() : 1)
    for (let i = 0; i < M; i++) {
      const s = i / (M - 1); rad.copy(p).sub(C).normalize(); was.copy(p); const loose = S.low && p.y < eye.y - .04 && rad.z > .3, free = loose || S.floor && p.y < eye.y - .02 // past the ears it hangs
      if (free) rad.setY(0).normalize()
      flow.set(sign(p.x) * .22 * (1 - top) + p.x * 3.2 * top, mix(-.95, .1, top), mix(rad.z > .3 ? .1 : .72, 1, top)); flow.addScaledVector(rad, -flow.dot(rad)).normalize().applyAxisAngle(rad, lean + (S.curl ? sin(s * 9 + id) * S.curl : 0))
      if (S.part) { flow.set(sign(p.x) * mix(.12, 1, top), -mix(1, .35, top), mix(.1, .2, top)); flow.addScaledVector(rad, -flow.dot(rad)).normalize().applyAxisAngle(rad, lean * .3) }
      if (S.floor && free) flow.set(sin(s * 8 + id) * S.curl, -1, S.part ? .02 : .2).normalize()
      if (loose) flow.copy(tie).sub(p).normalize(); else if (tie) { // back over the crown first, then in to the tie
        const k = S.low ? ss(-.35, .55, rad.z) : 1; flow.copy(tie).sub(p).normalize().multiplyScalar(k); if (k < 1) flow.add(V(sign(p.x) * .12 * (1 - top), -.35 * (1 - top), 1).multiplyScalar(1 - k)); flow.addScaledVector(rad, -flow.dot(rad)).normalize().applyAxisAngle(rad, lean * .22 * (1 - s)) }
      rise = up * (1 - exp(-5.5 * s)) * (1 + front * .35 * sin(PI * min(1, s * 1.3))) + .0012
      const w = press ? press(p.x, p.y, p.z) : 1, r = skull(p) + rise * w; free ? p.addScaledVector(rad, loose ? 0 : -.0012) : p.copy(C).addScaledVector(rad, r + (S.part ? .010 * ss(.45, .1, rad.y) * ss(.6, .85, abs(rad.x)) * w : 0)) // over the ear
      side.crossVectors(flow, rad).normalize().applyAxisAngle(flow, turn); const h = S.w * (.75 + .5 * ((id * .618) % 1)) * (1 - .45 * s) / 2
      for (const e of [-1, 1]) { pos.push(p.x + side.x * h * e, p.y + side.y * h * e, p.z + side.z * h * e); const o = rad.clone().addScaledVector(side, e * .55).addScaledVector(flow, .12).normalize(); nor.push(o.x, o.y, o.z); uv.push(id + (e + 1) / 2 * .98 + .01, S.floor ? s * .78 : s); sky.push(min(1, (.42 + .58 * layer) * (.55 + .45 * ss(0, .5, s)))) }
      if (i) { const a = base + i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a) }
      p.addScaledVector(flow, tie ? min(run / (M - 1), p.distanceTo(tie) * .8) : S.floor ? run / (M - 1) : len / (M - 1))
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sky', new THREE.Float32BufferAttribute(sky, 1)); g.setIndex(idx)
  g.userData.tail = tailIx; return g
}
