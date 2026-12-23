// Signed-distance modelling and a surface-nets mesher: bodies, clothes, heads, hands.
import * as THREE from 'three'
const { hypot, sqrt, max, min, abs } = Math
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
export const smax = (a, b, k) => -smin(-a, -b, k)
export const ball = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r
export function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  x -= cx; y -= cy; z -= cz
  const k0 = hypot(x / rx, y / ry, z / rz)
  if (k0 < 1e-6) return -min(rx, ry, rz)
  return (k0 * (k0 - 1)) / hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz))
}
export function cone(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]
  const px = x - a[0], py = y - a[1], pz = z - a[2]
  const h = max(0, min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)))
  return hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h)
}
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  let u = x - i, v = y - j, w = z - k
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w)
  const l = (a, b, t) => a + (b - a) * t
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w)
}

export function mesh(f, lo, hi, h, color) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n
  const g = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    g[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
  const vid = new Int32Array(g.length).fill(-1), pos = [], nor = [], idx = [], col = []
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0
    for (let c = 0; c < 8; c++) { v[c] = g[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c }
    if (m === 0 || m === 255) continue
    let x = 0, y = 0, z = 0, q = 0
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b])
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; q++
    }
    x = lo[0] + (i + x / q) * h; y = lo[1] + (j + y / q) * h; z = lo[2] + (k + z / q) * h
    const e = h * 0.6
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e)
    const l = hypot(gx, gy, gz) || 1
    vid[id(i, j, k)] = pos.length / 3
    pos.push(x, y, z); nor.push(gx / l, gy / l, gz / l)
    if (color) col.push(...color(x, y, z))
  }
  const quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d)
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = g[id(i, j, k)] < 0
    if (s !== g[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s)
    if (s !== g[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s)
    if (s !== g[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s)
  }
  const G = new THREE.BufferGeometry()
  G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  if (color) G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  const uv = []
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] + pos[i + 2]) * 3, pos[i + 1] * 3)
  G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  G.setIndex(idx)
  return G
}
