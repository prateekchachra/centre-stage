// A tennis player: a Blender-built person on a flat skeleton, posed entirely by IK
// so the same body can follow either scripted strokes or a webcam.
import * as THREE from 'three'
import { skim } from './glow.js'
import { smin, smax, ball, ell, mesh } from './sdf.js'
import { spring, roll } from './gait.js'
import { makeRacquet } from './racquet.js'
import { RIG, BONES } from './rig.js'
import { people } from './people.js'
import { Neck } from './neck.js'
import { surf } from './surface.js'
import { smiling, following } from './face.js'
import { Cloth, FLOWS, flowing } from './cloth.js'
import { growHair, grows, ties, HAIRLINE } from './hair.js'
import { weave, tied, carried, behind, Garment } from './drape.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { abs, sin, min, max, PI } = Math
const clamp = (v, a, b) => min(b, max(a, v))
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }

// Rest joints, right side (+x). Forward is -z.
const J = { pelvis: V(0, .98, 0), spine: V(0, 1.05, 0), chest: V(0, 1.28, 0), ...Object.fromEntries(['sh', 'el', 'wr', 'hip', 'kn', 'an', 'neck', 'skull'].map(k => [k, V(...RIG[k])])) }
const L = { ua: J.sh.distanceTo(J.el), fa: J.el.distanceTo(J.wr), th: J.hip.distanceTo(J.kn), sh: J.kn.distanceTo(J.an) }
/** Free up to 60% of the limit, then stiffer and stiffer, and never past it. */
export const within = (x, m) => { const a = Math.abs(x), k = m * .6; return a <= k ? x : Math.sign(x) * (k + (m - k) * Math.tanh((a - k) / (m - k))) }
const mir = v => V(-v.x, v.y, v.z)

// ---- hats: sculpted, then fitted to whichever head wears them ------------------------------------
const capSdf = (x, y, z) => {
  let d = smax(ell(x, y, z, 0, 1.765, .016, .089, .108, .108), 1.772 - y + (z + .02) * -.08, .006)
  const br = smax(abs(y - 1.777 + (z + .13) * -.18 + x * x * 2.2) - .0035, ell(x, 0, z, 0, 0, -.1, .078, 1, .1), .004)
  return smin(d, br, .008)
}
const panamaSdf = (x, y, z) => {
  let d = smax(ell(x, y, z, 0, 1.79, .016, .09, .1, .11), 1.783 - y, .006)
  d = smax(d, -(ball(x, y, z, 0, 1.935, .016, .062)), .02)
  return smin(d, smax(abs(y - 1.787 - x * x * .9 + (z - .02) * .08) - .004, ell(x, 0, z, 0, 0, .012, .155, 1, .175), .004), .012)
}
const bandSdf = (x, y, z) => smax(ell(x, y, z, 0, 1.76, .018, .0905, .109, .1105), abs(y - 1.785 - z * .1) - .018, .005)

const HAT = { cap: [capSdf, [-.11, 1.72, -.22], [.11, 1.89, .14], .004], panama: [panamaSdf, [-.17, 1.76, -.18], [.17, 1.91, .2], .005], band: [bandSdf, [-.11, 1.74, -.11], [.11, 1.83, .14], .004] }
const hatG = {}
const hatGeo = k => hatG[k] ??= mesh(...HAT[k])
// where hats sit on this head: scale and offset that wrap the skull with a few millimetres to spare
function fit(i) {
  const g = people.geo['head' + i]; if (g.fit) return g.fit
  const p = g.attributes.position; let top = 0, x = 0, z0 = 9, z1 = -9
  for (let k = 0; k < p.count; k++) top = max(top, p.getY(k))
  for (let k = 0; k < p.count; k++) if (p.getY(k) > top - .1 && p.getY(k) < top - .05) { x = max(x, abs(p.getX(k))); z0 = min(z0, p.getZ(k)); z1 = max(z1, p.getZ(k)) }
  return g.fit = { top, sx: (x + .006) / .083, sz: ((z1 - z0) / 2 + .006) / .1, z: (z0 + z1) / 2, y: top - 1.866 }
}
const hats = {}
function placedHat(k, i) {
  return hats[k + i] ??= (() => { const f = fit(i), g = hatGeo(k).clone(), p = g.attributes.position; for (let n = 0; n < p.count; n++) p.setXYZ(n, p.getX(n) * f.sx, p.getY(n) + f.y, (p.getZ(n) - .016) * f.sz + f.z); g.computeVertexNormals(); return g })()
}
const grown = new WeakMap() // hair that was grown on a head, by style and hat
function strands(head, k, i, top) {
  const all = grown.get(head) || grown.set(head, {}).get(head); return all[k + top] ??= (() => {
    const f = fit(i), y0 = f.y + 1.786, press = top === 'none' ? null : (x, y, z) => top === 'band' ? 1 - .93 * ss(.03, .016, abs(y - y0 - z * .1)) : 1 - .9 * ss(y0 - .022, y0 - .006, y)
    const g = growHair(head, people.eyeAt(i), k, press, 7, ties(k) ? people.geo[`hair_${k}${i}`] : null), n = g.attributes.position.count, h = people.geo['head' + i], sk = h.attributes.skinIndex, sw = h.attributes.skinWeight, P = h.attributes.position; let v = 0; for (let q = 0; q < P.count; q++) if (P.getY(q) > P.getY(v)) v = q
    const a = new Uint16Array(n * 4), b = new Float32Array(n * 4); for (let q = 0; q < n; q++) for (let c = 0; c < 4; c++) { a[q * 4 + c] = sk.getComponent(v, c); b[q * 4 + c] = sw.getComponent(v, c) } g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(b, 4)); return g
  })()
}
// A sweatband moulded round the wrist that wears it: soft, thicker in the middle, its edges tucked against the skin.
const bandGeo = body => people['cuff' + body.id] ??= (() => {
  const P = body.attributes.position, d = J.wr.clone().sub(J.el), L = d.length(); d.divideScalar(L); const u = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), v = V().crossVectors(d, u), q = V(), at = [], NA = 40, NT = 13, T0 = .70, T1 = .93
  for (let i = 0; i < P.count; i++) { if (P.getX(i) < .2) continue; q.fromBufferAttribute(P, i).sub(J.el); const t = q.dot(d) / L; if (t < T0 - .05 || t > T1 + .04) continue; const x = q.dot(u), y = q.dot(v); if (x * x + y * y < .0025) at.push([t, x, y]) }
  const mid = t => { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [s, x, y] of at) if (abs(s - t) < .05) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2] }, A = mid(.75), B = mid(.88), pos = [], idx = []
  for (let k = 0; k < NT; k++) { const f = k / (NT - 1), t = T0 + (T1 - T0) * f, m = clamp((t - .75) / .13, 0, 1), [cx, cy, rx, ry] = A.map((a, i) => a + (B[i] - a) * m), e = 1 - (2 * f - 1) ** 2, puff = -.001 + .0068 * e ** .36
    for (let a = 0; a < NA; a++) { const g = a / NA * 2 * PI; q.copy(d).multiplyScalar(t * L).addScaledVector(u, cx + Math.cos(g) * (rx + puff)).addScaledVector(v, cy + sin(g) * (ry + puff)); pos.push(q.x, q.y, q.z); if (k) { const b = (k - 1) * NA + a, c = (k - 1) * NA + (a + 1) % NA; idx.push(b, c, b + NA, c, c + NA, b + NA) } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('sky', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; q.fromBufferAttribute(n, NA * 6); if (q.dot(V(pos[NA * 18], pos[NA * 18 + 1], pos[NA * 18 + 2]).addScaledVector(d, -.8 * L)) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals() } return g
})()
const packed = {} // hair pressed flat under a hat
function hairGeo(k, i, top) {
  const g0 = people.geo[`hair_${k}${i}`]; if (top === 'none') return g0
  return packed[k + i + top] ??= (() => {
    const f = fit(i), g = g0.clone(), p = g.attributes.position.clone(), cy = f.top - .1, y0 = f.y + (top === 'band' ? 1.768 : 1.774); g.setAttribute('position', p)
    for (let n = 0; n < p.count; n++) {
      const x = p.getX(n), y = p.getY(n), z = p.getZ(n) - f.z, w = top === 'band' ? ss(.034, .012, abs(y - f.y - 1.786 - z * .1)) : ss(y0 - .02, y0 + .012, y); if (w <= 0) continue
      const r = Math.hypot(x / (.0835 * f.sx), z / (.103 * f.sz), top === 'band' ? 0 : max(0, y - cy) / .096), c = r > .97 ? 1 + (.97 / r - 1) * w : 1
      p.setXYZ(n, x * c, top === 'band' ? y : cy + (y - cy) * c, z * c + f.z)
    }
    return g
  })()
}
// Your own face: the head is reshaped to the captured one and the photo is blended into its skin, so there is no edge to see.
const EYE = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]], LIPS = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
export function faceHead(n, face) {
  const done = face.mesh.heads ??= {}; if (done[n]) return done[n]
  const g0 = people.geo['head' + n], P0 = g0.attributes.position, e = people.eyeAt(n), E = people.geo['eyes' + n].attributes.position; let ex = 0, ec = 0, zf = 9, chin = 9
  for (let i = 0; i < E.count; i++) if (E.getX(i) > 0) { ex += E.getX(i); ec++ } ex /= ec
  const prof = []; for (let i = 0; i < P0.count; i++) { const y = P0.getY(i) - e.y; if (abs(P0.getX(i)) < .007 && y < -.075 && y > -.15) { prof.push([y, P0.getZ(i)]); zf = min(zf, P0.getZ(i)) } } for (const [y, z] of prof) if (z < zf + .014) chin = min(chin, y)
  // line the capture up with this head by the eyes and the chin
  const f = i => [face.pos[i * 3], face.pos[i * 3 + 1], face.pos[i * 3 + 2]], mid = (...a) => [0, 1, 2].map(k => a.reduce((s, i) => s + f(i)[k], 0) / a.length), R0 = mid(33, 133), L0 = mid(263, 362), c = [0, 1, 2].map(k => (R0[k] + L0[k]) / 2)
  const sx = 2 * ex / Math.hypot(R0[0] - L0[0], R0[1] - L0[1]), sy = clamp(chin / (f(152)[1] - c[1]), sx * .86, sx * 1.18), q = Array.from({ length: 468 }, (_, i) => { const p = f(i); return [(p[0] - c[0]) * sx, (p[1] - c[1]) * sy, (p[2] - c[2]) * sx, face.uv[i * 2], face.uv[i * 2 + 1]] })
  const tri = [...face.idx]; for (const l of [...EYE, LIPS]) for (let i = 1; i < l.length - 1; i++) tri.push(l[0], l[i], l[i + 1])
  // draw it into a small height and photo-position map
  const N = 176, S = .19, X0 = -S / 2, Y0 = -.125, G = new Float32Array(N * N * 3).fill(NaN), cell = (v, o) => (v - o) / S * N
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, d] = [q[tri[t]], q[tri[t + 1]], q[tri[t + 2]]], A = [cell(a[0], X0), cell(a[1], Y0)], B = [cell(b[0], X0), cell(b[1], Y0)], D = [cell(d[0], X0), cell(d[1], Y0)], den = (B[1] - D[1]) * (A[0] - D[0]) + (D[0] - B[0]) * (A[1] - D[1]); if (abs(den) < 1e-6) continue
    for (let y = max(0, Math.floor(min(A[1], B[1], D[1]))); y <= min(N - 1, Math.ceil(max(A[1], B[1], D[1]))); y++) for (let x = max(0, Math.floor(min(A[0], B[0], D[0]))); x <= min(N - 1, Math.ceil(max(A[0], B[0], D[0]))); x++) {
      const u = ((B[1] - D[1]) * (x - D[0]) + (D[0] - B[0]) * (y - D[1])) / den, v = ((D[1] - A[1]) * (x - D[0]) + (A[0] - D[0]) * (y - D[1])) / den, w = 1 - u - v; if (u < -.02 || v < -.02 || w < -.02) continue
      const o = (y * N + x) * 3, z = a[2] * u + b[2] * v + d[2] * w; if (!(z >= G[o])) { G[o] = z; G[o + 1] = a[3] * u + b[3] * v + d[3] * w; G[o + 2] = a[4] * u + b[4] * v + d[4] * w }
    }
  }
  const at = (x, y) => { const u = cell(x, X0), v = cell(y, Y0), i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return null; const o = [0, 0, 0]; let s = 0; for (const [a, b, w] of [[0, 0, (1 - u + i) * (1 - v + j)], [1, 0, (u - i) * (1 - v + j)], [0, 1, (1 - u + i) * (v - j)], [1, 1, (u - i) * (v - j)]]) { const k = ((j + b) * N + i + a) * 3; if (G[k] === G[k]) { s += w; for (let m = 0; m < 3; m++) o[m] += G[k + m] * w } } return s > .2 ? o.map(m => m / s) : null }
  const rim = face.rim.map(i => q[i]), edge = (x, y) => { let d = 9, ins = false; for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) { const [ax, ay] = rim[j], [bx, by] = rim[i], t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 + 1e-9), 0, 1); d = min(d, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t)); if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) ins = !ins } return ins ? d : -d }
  const eyeW = (x, y) => ss(1.25, .95, Math.hypot((abs(x) - ex) / .024, y / .016)), n0 = P0.count, W = [], H = []; let off = 0, on = 0
  for (let i = 0; i < n0; i++) { const x = P0.getX(i), y = P0.getY(i) - e.y, z = P0.getZ(i), w = z < e.z + .085 ? ss(.003, .021, edge(x, y)) * ss(e.z + .085, e.z + .055, z) : 0, s = w > 0 ? at(x, y) : null; W.push(s ? w : 0); H.push(s); if (s && w > .8 && eyeW(x, y) === 0) { off += z - s[0]; on++ } }
  off /= max(1, on)
  const NX = 18, NY = 12, extra = 2 * NX * NY, pos = new Float32Array((n0 + extra) * 3), uv = new Float32Array((n0 + extra) * 2), fu = new Float32Array((n0 + extra) * 3), si = new Uint8Array((n0 + extra) * 4), sw = new Float32Array((n0 + extra) * 4), ix = [...g0.index.array], U = g0.attributes.uv, SI = g0.attributes.skinIndex, SW = g0.attributes.skinWeight
  for (let i = 0; i < n0; i++) {
    const x = P0.getX(i), y = P0.getY(i), z = P0.getZ(i), h = H[i], w = W[i], k = eyeW(x, y - e.y); let dz = 0; if (h) { dz = h[0] + off - z; dz = clamp(dz, -.013, .013) * (1 - k) + dz * k; dz *= w }
    pos.set([x, y, z + dz], i * 3); uv.set([U.getX(i), U.getY(i)], i * 2); if (h) fu.set([h[1], h[2], w], i * 3); for (let m = 0; m < 4; m++) { si[i * 4 + m] = SI.getComponent(i, m); sw[i * 4 + m] = SW.getComponent(i, m) }
  }
  let v = n0; for (const s of [-1, 1]) { // the eye openings are closed with the photographed eyes
    const b = v; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++, v++) { const x = s * ex + (i / (NX - 1) - .5) * .046, y = (j / (NY - 1) - .5) * .03, h = at(x, y) || [0, 0, 0]; pos.set([x, y + e.y, h[0] + off + .0007], v * 3); fu.set([h[1], h[2], 1], v * 3); si.set([BONES.indexOf('head'), 0, 0, 0], v * 4); sw.set([1, 0, 0, 0], v * 4); if (i && j) ix.push(v, v - 1, v - NX - 1, v, v - NX - 1, v - NX) }
  }
  const g = new THREE.BufferGeometry(), nor = new Float32Array(pos.length), acc = new Map(), key = i => i >= n0 ? 'p' + i : P0.getX(i).toFixed(5) + P0.getY(i).toFixed(5) + P0.getZ(i).toFixed(5), keys = Array.from({ length: n0 + extra }, (_, i) => key(i)), a = V(), b2 = V(), d2 = V()
  for (let t = 0; t < ix.length; t += 3) { const [i, j, k] = [ix[t], ix[t + 1], ix[t + 2]]; a.fromArray(pos, i * 3); b2.fromArray(pos, j * 3).sub(a); d2.fromArray(pos, k * 3).sub(a); b2.cross(d2); if (i >= n0 && b2.z > 0) { ix[t + 1] = k; ix[t + 2] = j; b2.negate() } for (const m of [i, j, k]) { const o = acc.get(keys[m]) || acc.set(keys[m], V(0, 0, 0)).get(keys[m]); o.add(b2) } }
  const N0 = g0.attributes.normal; for (let i = 0; i < n0 + extra; i++) { const o = acc.get(keys[i]); if (o) o.normalize(); else continue; if (i < n0) { a.set(N0.getX(i), N0.getY(i), N0.getZ(i)); o === a || a.lerp(o, W[i]).normalize(); nor.set([a.x, a.y, a.z], i * 3) } else nor.set([o.x, o.y, o.z], i * 3) }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('sky', new THREE.BufferAttribute(Float32Array.from({ length: n0 + extra }, (_, i) => i < n0 && g0.attributes.sky ? g0.attributes.sky.getX(i) : 1), 1)); g.setAttribute('fuv', new THREE.BufferAttribute(fu, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setIndex(ix)
  return done[n] = g
}

// ---- materials ------------------------------------------------------------------------------------
let mark // the Tramline mark: two lines and a ball
function markTex() {
  if (mark) return mark
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'
  for (const x of [58, 112]) { g.beginPath(); g.moveTo(x, 196); g.lineTo(x + 62, 60); g.lineTo(x + 90, 60); g.lineTo(x + 28, 196); g.fill() }
  g.beginPath(); g.arc(205, 176, 20, 0, 7); g.fill()
  mark = new THREE.CanvasTexture(c); mark.anisotropy = 8; return mark
}
const N3 = `float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float f3(vec3 p){ return n3(p)*.5+n3(p*2.1+3.)*.28+n3(p*4.3+7.)*.15; }
float rid(vec3 p){ float a=1.-abs(n3(p)*2.-1.); return a*a; }`
// Baked weave, knit or pores laid over the body from three sides, blended by which way each point faces.
const FABRIC = `uniform sampler2D uFab; vec3 gN=vec3(0.); float gA=1.; varying float vSky;
void fab(float size,float k,float deep){ float px9=length(fwidth(vR))/size, far9=1.-smoothstep(.06,.30,px9); k*=far9; deep*=.35+.65*far9; vec3 w=pow(abs(vN0),vec3(5.)); w/=w.x+w.y+w.z; vec3 a=texture2D(uFab,vR.xy/size).xyz, b=texture2D(uFab,vR.zy/size).xyz, c=texture2D(uFab,vR.xz/size).xyz;
 gN-=k*(w.z*vec3(a.xy*2.-1.,0.)+w.x*vec3(0.,b.y*2.-1.,b.x*2.-1.)+w.y*vec3(c.x*2.-1.,0.,c.y*2.-1.)); gA*=mix(1.,w.z*a.z+w.x*b.z+w.y*c.z,deep); }`
// Creases the size of a finger: hanging from the chest, pulling out of the armpits, bunching at the waist and the crotch.
const FOLDS = `float foldS(vec3 q){ float s=q.x>0.?1.:-1.; vec3 w=vec3(n3(q*5.+3.),n3(q*5.+11.),n3(q*5.+23.))-.5; vec3 u=q+w*.07;
 float hang=rid(vec3(u.x*15.,u.y*3.2+s,u.z*15.))*smoothstep(1.34,1.05,q.y)*step(abs(q.x),.24); vec2 a=vec2(abs(u.x)-.175,u.y-1.33); float R=length(a), an=atan(a.y,-a.x);
 float pull=rid(vec3(an*1.7+s*2.,R*7.,q.z>0.?4.:9.))*smoothstep(.27,.07,R)*smoothstep(.015,.06,R); float waist=rid(vec3(u.x*5.+4.,u.y*17.-abs(u.x)*7.,u.z*5.))*smoothstep(.86,.93,q.y)*smoothstep(1.1,.98,q.y);
 float sleeve=rid(vec3(u.x*16.,u.y*5.+u.x*s*9.,u.z*7.+s))*smoothstep(.2,.25,abs(q.x)); return .0052*hang+.0036*pull+.0042*waist+.0036*sleeve; }
float foldP(vec3 q){ float s=q.x>0.?1.:-1.; vec3 w=vec3(n3(q*6.+3.),n3(q*6.+11.),n3(q*6.+23.))-.5; vec3 u=q+w*.06; vec2 a=vec2(abs(u.x),u.y-.8); float R=length(a);
 return .0046*rid(vec3(u.x*13.+s,u.y*3.4,u.z*13.))*smoothstep(.96,.8,q.y)+.0055*rid(vec3(atan(a.y,a.x)*2.6+s*3.,R*6.,q.z>0.?2.:7.))*smoothstep(.17,.05,R)*smoothstep(.01,.04,R); }
#define FOLD(F,k) { float f0=F(q), e=.0035; vec3 fg=vec3(F(q+vec3(e,0.,0.)),F(q+vec3(0.,e,0.)),F(q+vec3(0.,0.,e)))-f0; float fk=k*(1.-smoothstep(9.,26.,length(vViewPosition))); gN+=fg/e*fk; gA*=1.-.38*fk*(1.-smoothstep(.0002,.0035,f0)); }
`
// Arms and legs as drawn by blender/limbs.py, wrapped round the bone: muscle, tendons, veins, creases, hair. \`q\` is mirrored so both sides share one drawing.
const v3 = v => `vec3(${v.toArray().map(x => x.toFixed(4))})`
const LIMB = () => `uniform sampler2D uLimbN,uLimbC; vec3 limbC=vec3(1.); float limbS=0.;
void strip(vec3 q,vec3 dx,vec3 dy,vec3 A,vec3 B,float n,float k){ if(k<.002) return; vec3 a=B-A; float L=length(a); a/=L; vec3 d=q-A, f=normalize(vec3(0.,0.,-1.)+a*a.z), t=cross(a,f); if(t.x<0.) t=-t;
 float x=dot(d,f), y=dot(d,t), r2=max(x*x+y*y,1e-6), r=sqrt(r2), u=(dot(d,a)/L+.12)/1.24; vec2 c=vec2(atan(y,x)/6.28319,clamp(u,.006,.994)); vec2 gx=vec2((dot(dx,t)*x-dot(dx,f)*y)/r2/6.28319,dot(dx,a)/L/1.24), gy=vec2((dot(dy,t)*x-dot(dy,f)*y)/r2/6.28319,dot(dy,a)/L/1.24);
 vec2 s=vec2(1.,.125), o=vec2(0.,n/8.); float h1=textureGrad(uLimbN,c*s+o,gx*s,gy*s).g-.5, h2=textureGrad(uLimbN,c*s+o+vec2(0.,.5),gx*s,gy*s).g-.5; vec3 col=textureGrad(uLimbC,c*vec2(1.,.25)+vec2(0.,n/4.),gx*vec2(1.,.25),gy*vec2(1.,.25)).rgb*1.5;
 vec3 g=((t*x-f*y)/r*h1+a*h2)*1.6*k; g.x*=vR.x<0.?-1.:1.; gN+=g*LIMBK; limbC*=mix(vec3(1.),col,k*(HERS==1?.35:.5)); limbS+=k; }
void limbs(){ vec3 q=vec3(abs(vR.x),vR.yz), dx=dFdx(vR), dy=dFdy(vR); float m=vR.x<0.?-1.:1.; dx.x*=m; dy.x*=m; vec3 el=${v3(J.el)}, wr=${v3(J.wr)}, sh=${v3(J.sh)}, hi=${v3(J.hip)}, kn=${v3(J.kn)}, an=${v3(J.an)};
 if(q.x>.2&&q.y>.9){ vec3 b=normalize(normalize(el-sh)+normalize(wr-el)); float k=smoothstep(.004,.034,dot(q-el,b)), w=1.-smoothstep(1.,1.1,dot(q-el,wr-el)/dot(wr-el,wr-el)); strip(q,dx,dy,sh,el,1.,1.-k); strip(q,dx,dy,el,wr,0.,k*w); }
 else if(q.y<.86&&q.x<.4){ float k=smoothstep(.02,.055,kn.y-q.y); strip(q,dx,dy,hi,kn,2.,1.-k); strip(q,dx,dy,kn,an,3.,k); } }`
const LOGO = `float logo(vec2 c,float s){ vec2 u=(vec2(-vR.x,vR.y)-c)/s+.5; return all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))?texture2D(uMark,u).a:0.; }`
// Surface detail in rest-pose space, so pores, weave and seams travel with the body.
const SURF = {
  skin: `if(vR.y<SOCK) discard; if(HERS==0&&vR.y>.685&&vR.y<1.02&&abs(vR.x)<.28) discard; if(HERS==0&&vR.y>1.&&vR.y<NECKY+.012-.075*smoothstep(-.02,-.06,vR.z-NECKZ)&&abs(vR.x)<.19&&length(vec2(vR.x/.071,(vR.z-NECKZ)/.083))>1.) discard; { vec3 a=vec3(abs(vR.x),vR.yz)-ARM0; float t=dot(a,ARMD); if(HERS==0&&vR.y>.98&&a.x>-.05&&t<.585-.5*(vR.x>0.?uUp.x:uUp.y)) discard; } // hidden under the kit, but an arm held high leaves its sleeve behind and has to show inside it
 if(uHat>0.){ float a9=atan(abs(vR.x),uHatS-vR.z), e9=vR.y-uHat-hairline(a9); if(e9>-.02&&!(abs(vR.x)>.0775&&vR.y<uHat+.012&&vR.z>-.08&&vR.z<0.)){ vec2 sc=normalize(vec2(vR.x,vR.z-uHatS)); float s1=n3(vec3(sc*120.,vR.y*60.)), s2=n3(vR*900.); diffuseColor.rgb=mix(diffuseColor.rgb,uCol*(.6+.7*s1),smoothstep(-.005,.011,e9+(s2-.5)*.009+(s1-.5)*.006)*.96); } } // the scalp showing dark between the roots
 float m=n3(vR*30.)*.6+n3(vR*70.)*.4, fine2=n3(vR*420.); gB=0.; fab(.024,.6+.4*fine2,1.); diffuseColor.rgb*=.95+.1*m; limbs(); diffuseColor.rgb*=limbC;
 float wet=smoothstep(.40,.72,n3(vR*vec3(47.,39.,47.)+9.)*.6+n3(vR*105.)*.4); gR=.54+.12*m-.12*wet-.05*smoothstep(1.7,1.76,vR.y); gW=.35+.65*wet; if(uSuit.x>=0.){ float leg=step(vR.y,1.)*step(abs(vR.x),.3), arm=step(1.05,vR.y)*step(.25,abs(vR.x))*step(dot(vec3(abs(vR.x),vR.yz)-ARM0,ARMD),1.75); if(leg+arm>.5){ float wv=n3(vR*vec3(700.,240.,700.)), cr=n3(vR*vec3(26.,11.,26.)); diffuseColor.rgb=(leg>.5?uSuit:uInk)*(.8+.25*wv+.2*cr); gR=.92; gW=0.; gB=cr*.004+wv*.0002; } } `,
  shirt: `vec3 q=vR; float up9=HERS==1?-9.:dot(vec3(abs(q.x),q.yz)-ARM0,ARMD); float kx=sin((abs(vN0.x)>.7?q.z:q.x)*5200.), ky=sin(q.y*4200.); float wf=1.-smoothstep(.4,1.4,fwidth(q.y*4200.)+fwidth(q.x*5200.)); gB=0.; fab(.0165,.8,.85); DRAWN(FOLD(foldS,.42*DRAWK)) float mesh2=n3(q*vec3(900.,600.,900.)); diffuseColor.rgb*=.8+.3*gA;
 float side=smoothstep(.052,.05,abs(q.z+.005))*smoothstep(1.262,1.255,q.y)*step(abs(q.x),.24)*step(.09,abs(q.x)), pipe=exp(-pow((abs(q.z+.005)-.051)/.0016,2.))*smoothstep(1.262,1.255,q.y)*step(.09,abs(q.x))*step(abs(q.x),.24);
 float yk=q.y-1.445+abs(q.x)*.12, yoke=exp(-pow(yk/.0011,2.))*step(abs(q.x),.2), arm=exp(-pow((abs(q.x)-.212+(q.y-1.4)*.12)/.0011,2.))*step(1.27,q.y); float seam=clamp(yoke+arm,0.,1.)*(1.-smoothstep(1.6,4.,length(vViewPosition))); diffuseColor.rgb*=1.-.22*seam;
 diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,side*.88); diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,pipe*.6); if(side>.5) diffuseColor.rgb*=.86+.2*step(.5,fract(q.y*260.))*step(.5,fract(q.z*260.+floor(q.y*260.)*.5));
 float tr=smoothstep(.45,.55,vU.x)*smoothstep(2.6,2.4,vU.x); diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,tr);  if(up9>CUFF-.081&&q.y>1.05&&abs(q.x)>.245) diffuseColor.rgb=up9<CUFF-.075?diffuseColor.rgb*.75:uTrim*(.9+.1*smoothstep(CUFF,CUFF-.02,up9)); float hem=smoothstep(2.5,2.9,vU.x); diffuseColor.rgb*=1.-.1*hem;
 if(q.z<-.02) diffuseColor.rgb=mix(diffuseColor.rgb,uInk,logo(vec2(.082,1.36),.062)*step(abs(q.x),.17)); if(q.z>.0) diffuseColor.rgb=mix(diffuseColor.rgb,uInk,logo(vec2(0.,1.47),.045)*step(.02,q.z));
 float sw=smoothstep(.55,.75,n3(q*vec3(9.,5.,9.))*.6+.45*exp(-pow(q.x/.07,2.))*smoothstep(1.,1.35,q.y)-.05); diffuseColor.rgb*=(1.-.13*sw)*(.96+.06*mesh2); gR=.93-.16*sw;`,
  shorts: `vec3 q=vR; gB=0.; fab(.0135,.55,.7); DRAWN(FOLD(foldP,.3*DRAWK)) diffuseColor.rgb*=.85+.22*gA; float st=smoothstep(.0,.001,.016-abs(q.z-.004))*step(.12,abs(q.x)), pin=exp(-pow((abs(q.z-.004)-.023)/.0016,2.))*step(.12,abs(q.x)); diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,gl_FrontFacing?clamp(st+pin,0.,1.)*.92:0.);
 float sm=exp(-pow((q.y-.69)/.0012,2.))+exp(-pow(q.x/.0014,2.))*step(.78,q.y); diffuseColor.rgb*=1.-.22*clamp(sm,0.,1.); if(q.z<0.) diffuseColor.rgb=mix(diffuseColor.rgb,uInk,logo(vec2(.145,.735),.045)); diffuseColor.rgb*=.93+.1*n3(q*vec3(700.)); gR=.74;`,
  skirt: `vec3 q=vR; gB=0.; fab(.0135,.5,.7); diffuseColor.rgb*=.86+.2*gA; float hem=exp(-pow((q.y-.7)/.0014,2.)); diffuseColor.rgb*=1.-.2*hem; diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,gl_FrontFacing?smoothstep(.9715,.9725,q.y):0.); diffuseColor.rgb*=1.-.3*exp(-pow((q.y-.972)/.0014,2.)); float tr=smoothstep(.7115,.7125,q.y)*smoothstep(.7215,.7205,q.y); diffuseColor.rgb=mix(diffuseColor.rgb,uTrim,gl_FrontFacing?tr*.92:0.);
 if(q.z<0.) diffuseColor.rgb=mix(diffuseColor.rgb,uInk,logo(vec2(.118,.775),.04)); diffuseColor.rgb*=(gl_FrontFacing?1.:.72)*(.94+.1*n3(q*700.)); gR=.8;`,
  briefs: `if(vR.y>.86) discard; gB=0.; fab(.012,.4,.6); diffuseColor.rgb*=.85+.2*gA; gR=.7;`,
  hat: `gB=0.; fab(uWeave,.95,.9); diffuseColor.rgb*=.72+.36*gA; gR=.92; diffuseColor.rgb*=.95+.08*n3(vR*300.); if(vR.z<-.06) diffuseColor.rgb=mix(diffuseColor.rgb,uInk,logo(vec2(0.,uHat),uHatS)*step(.0,uHat));`,
  hair: `float tl=texture2D(map,vMapUv).r/.42; vec3 q=vR-vec3(0.,0.,uHatS); float an=atan(q.x,q.z)+.22*n3(vR*22.), fall=vR.y*7.; // strands run out from the crown
 vec2 sc=vec2(cos(an),sin(an)); float s1=n3(vec3(sc*62.,fall)), s2=n3(vec3(sc*150.,fall*1.7+4.)), s3=n3(vec3(sc*330.,fall*2.3+9.)), far3=1.-smoothstep(1.2,3.5,length(vViewPosition)); float s=uHat>.5?n3(vR*260.)*.5+n3(vR*120.)*.5:s1*.4+s2*.35+mix(.5,s3,far3*(1.-smoothstep(.3,1.,fwidth(an)*330.)))*.25;
 diffuseColor.rgb=uCol*mix(1.,tl,.6)*(.42+1.15*s); diffuseColor.a*=.72+.56*s; gR=.56+.26*(1.-s); gB=(s1*.0011+tl*.0003)*nearK*(1.-smoothstep(.25,.8,fwidth(an)*90.));`,
  strand: `float id9=floor(vU.x), a9=fract(vU.x), v9=vU.y, s1=n3(vec3(vU.x*7.,v9*1.1,id9)), s2=n3(vec3(vU.x*19.,v9*1.7,id9+5.)), far3=smoothstep(2.,6.,length(vViewPosition)), t9=fract(id9*.618);
 float edge9=pow(abs(a9*2.-1.),3.); diffuseColor.a=mix(smoothstep(.12,.34,s1*.6+s2*.4-.62*v9*v9-.30*edge9+.10),step(edge9*.5+v9*v9*v9,.8),far3*.8); float s=s1*.5+s2*.5; diffuseColor.rgb=uCol*(.55+1.05*s)*(.8+.4*t9)*(.75+.45*v9); gR=.44+.2*(1.-s); gB=0.; gA=1.;`,
  shoe: `vec4 t=texture2D(map,vMapUv); bool sock=vMapUv.x>.76&&vMapUv.y<.155; vec3 up=mix(vec3(.82),uCol,t.g); float gr=n3(vR*70.)*.6+n3(vR*260.)*.4; if(sock) up=vec3(.86,.86,.85); diffuseColor.rgb=mix(up,uTrim,t.b)*pow(t.r/.56,1.4); float di=uDirtK*(smoothstep(.055,.0,vR.y+.02-gr*.05)*.95+smoothstep(.17,.05,vR.y)*smoothstep(.45,.75,gr)*.5); diffuseColor.rgb=mix(diffuseColor.rgb,uDirt*(.7+.5*gr),clamp(di,0.,1.)); gR=sock?.95:mix(mix(.5,.72,t.g),.95,di); gB=t.r*.0009*nearK; if(vR.y>.0) fab(sock?.011:.0125,(sock?.7:.6*t.g)*(1.-.6*di),.7); diffuseColor.rgb*=.85+.2*gA;`,
}
let sockY
const CUFF = '.60' // how far down the upper arm the sleeve ends
const hidden = () => { if (sockY === undefined) { const g = people.geo.shoes0; g.computeBoundingBox(); sockY = g.boundingBox.max.y - .025 } return `#define SOCK ${sockY.toFixed(4)}\n#define NECKY ${J.neck.y.toFixed(4)}\n#define ARM0 vec3(${J.sh.toArray().map(v => v.toFixed(4))})\n#define ARMD vec3(${J.el.clone().sub(J.sh).divideScalar(J.el.distanceToSquared(J.sh)).toArray().map(v => v.toFixed(4))})\n#define CUFF ${CUFF}\n#define NECKZ ${(J.neck.z + .006).toFixed(4)}\n` }
// Against the sun the down on skin and the fuzz on cotton catch fire: a thin line along the outline, brighter than anything beside it.
const RIM = (tint, k) => `{ float nv9 = saturate( dot( geometryNormal, geometryViewDir ) ), back9 = saturate( .5 - .5 * dot( geometryViewDir, directLight.direction ) ), w9 = fwidth( nv9 ); back9 *= back9; reflectedLight.directSpecular += directLight.color * ${tint} * ${k} * smoothstep( .46 + w9, .10, nv9 ) * smoothstep( -.12, .22, dot( geometryNormal, directLight.direction ) ) * back9 * back9 * ( 1. - .5 * smoothstep( .2, .8, w9 ) ); }
	vec3 specularBRDF`
// Light goes into skin and comes back out a little further along, red the furthest, so shadows on it never end hard or grey.
const CLOTHLIT = skim(THREE.ShaderChunk.lights_physical_pars_fragment, '.55', 'mix( material.diffuseColor, vec3( 1. ), .25 )')
  .replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * .16 * saturate( - dot( geometryNormal, directLight.direction ) ) * material.diffuseColor; reflectedLight.directDiffuse += irradiance * diffuseBRDF') // thin cloth lets some of the sun through, coloured by its dye
  .replace('vec3 specularBRDF', RIM('mix( material.diffuseColor, vec3( 1., .92, .78 ), .45 )', '.85'))
const SKINLIT = skim(THREE.ShaderChunk.lights_physical_pars_fragment, '.45', 'mix( material.diffuseColor, vec3( 1. ), .3 )').replace('vec3 irradiance = dotNL * directLight.color;', 'float rawNL = dot( geometryNormal, directLight.direction ); vec3 irradiance = dotNL * directLight.color, softNL = clamp( ( vec3( rawNL ) + vec3( .2, .07, .03 ) ) / vec3( 1.2, 1.07, 1.03 ), 0., 1. );')
  .replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += softNL * softNL * ( 1. + .25 * ( 1. - softNL ) ) * directLight.color * diffuseBRDF').replace('vec3 specularBRDF', RIM('vec3( 1., .52, .27 )', '1.1'))
// Fuzz, down and loose hair break up the mirror that smooth things turn into when the sun grazes them from behind.
const broken = (chunk, k) => { const a = 'reflectedLight.directSpecular += irradiance * specularBRDF'; if (!chunk.includes(a)) console.warn('light patch missed'); return chunk.replace(a, `${a} * ( 1. - ${k} * saturate( dot( - geometryViewDir, directLight.direction ) * 1.3 ) )`) }
const HAIRLIT = CLOTHLIT.replace('edge * edge * .55', 'edge * edge * .12').replace('vec3( 1., .92, .78 ), .45 ) * .85', 'vec3( 1., .8, .6 ), .1 ) * .3')
if (!SKINLIT.includes('softNL * softNL')) console.warn('skin light patch missed')
SURF.face = 'diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(uFace,vF.xy).rgb,vF.z);' + SURF.skin
// How much of the sky the player's own arms, trunk, head and legs hide from each point, worked out for the pose of the moment.
const NOCAP = Array.from({ length: 20 }, () => new THREE.Vector4(0, -99, 0, .001)), CAPS = 10, NOUP = new THREE.Vector2(), NEAR = `uniform vec2 uUp; uniform vec4 uCap[${CAPS * 2}]; varying vec3 vW9;
float shade9(vec3 n){ float o=1.; for(int i=0;i<${CAPS};i++){ vec4 a=uCap[i*2]; vec3 b=uCap[i*2+1].xyz-a.xyz, p=vW9-a.xyz; vec3 d=b*clamp(dot(p,b)/max(dot(b,b),1e-5),0.,1.)-p; float l=length(d)+1e-4, c=dot(n,d)/l, s=min(a.w/l,1.); o*=1.-.85*s*s*smoothstep(-.15,1.,c); } return o; }
`
function detail(m, kind, extra = {}, hers = false) {
  const u = { uFab: surf({ skin: 'skin_n', face: 'skin_n', shorts: 'weave_n', skirt: 'weave_n', hat: 'terry_n', shoe: 'knit_n' }[kind] || 'knit_n'), uWeave: { value: .026 }, uMark: { value: markTex() }, uTrim: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uCol: { value: new THREE.Color() }, uHat: { value: -1 }, uHatS: { value: .04 }, uDirt: { value: new THREE.Color('#a5502c') }, uDirtK: { value: 0 }, uSuit: { value: new THREE.Vector3(-1, 0, 0) }, uCap: { value: NOCAP }, uUp: { value: NOUP }, ...(kind === 'skin' || kind === 'face' ? { uLimbN: surf('limb_n'), uLimbC: surf('limb_c') } : {}), ...extra }
  m.near = u.uCap; m.up = u.uUp; m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); if (extra.uNet) carried(sh, {}, kind); else if (extra.uRing) flowing(sh, hers && kind === 'shirt' ? 'tank' : kind, extra)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sky; varying float vSky; varying vec3 vR,vN0,vW9; varying vec2 vU;').replace('#include <project_vertex>', '#include <project_vertex>\nvW9=(modelMatrix*vec4(transformed,1.)).xyz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position; vN0=normal; vU=uv; vSky=sky;')
    if (hers && (kind === 'skin' || kind === 'briefs')) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + behind(kind === 'skin' ? '.05*smoothstep(.68,.74,position.y)*smoothstep(1.0,.96,position.y)*step(abs(position.x),.24)' : '.045'))
    if (kind === 'face') sh.vertexShader = sh.vertexShader.replace('varying vec2 vU;', 'varying vec2 vU; attribute vec3 fuv; varying vec3 vF;').replace('vU=uv;', 'vU=uv; vF=fuv;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n#define DRAWN(x) x\n#define DRAWK ${extra.uNet ? '.5' : '1.'}\n#define BODYSUN ${kind === 'skin' || kind === 'face' ? '.84' : '.9'}\n#define BODYSKY .6 // a body in the sun has a bright side and a dark side\n${hidden()}#define HERS ${+hers}\n${kind === 'face' ? 'varying vec3 vF; uniform sampler2D uFace;' : ''}varying vec3 vR,vN0; varying vec2 vU; float gB=0.,gR=.6,gW=1.; uniform sampler2D uMark; uniform vec3 uTrim,uInk,uCol,uSuit; uniform float uHat,uHatS,uDirtK,uWeave; uniform vec3 uDirt;\n${NEAR}#define LIMBK ${hers ? '.3' : '.42'}
${N3} ${kind === 'skin' || kind === 'face' ? HAIRLINE : ''} ${FABRIC} ${kind === 'skin' || kind === 'face' ? LIMB() : ''} ${kind === 'shirt' || kind === 'shorts' || kind === 'skirt' ? FOLDS : ''} ${LOGO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat nearK=1.-smoothstep(1.8,6.,length(vViewPosition)); {${SURF[kind]}}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=gR; ${['skin', 'face', 'hair', 'strand'].includes(kind) ? '' : '{ float l9=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)); diffuseColor.rgb*=1.-.24*smoothstep(.25,.95,l9); } // even white cotton sends back little more than half the light: that is what leaves room for its folds in full sun'}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec2 dh=vec2(dFdx(gB)+dot(dFdx(vR),gN),dFdy(gB)+dot(dFdy(vR),gN)); vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2); vec3 nb=abs(dt)*normal-gr; float nl=dot(nb,nb); if(nl>1e-30&&nl<1e30) normal=nb*inversesqrt(nl); }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
 { float lum9=dot(gl_FragColor.rgb,vec3(1.)); if(!(lum9<18.)) gl_FragColor.rgb=diffuseColor.rgb*.6; } // one impossible pixel would bloom into a flash`)
      .replace('#include <lights_physical_pars_fragment>', () => kind === 'skin' || kind === 'face' ? broken(SKINLIT, '.6') : kind === 'strand' || kind === 'hair' ? broken(HAIRLIT, '.94') : broken(CLOTHLIT, '.85'))
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${kind === 'skin' || kind === 'face' ? 'material.clearcoat*=gW;' : ''}`)
      .replace('#include <aomap_fragment>', `{ vec3 n9=inverseTransformDirection(normal,viewMatrix); float near9=shade9(n9), sky9=${kind === 'skin' && !hers ? 'mix(vSky,1.,.85*smoothstep(.3,.5,dot(vec3(abs(vR.x),vR.yz)-ARM0,ARMD))*step(.2,abs(vR.x))*step(.9,vR.y))' : 'vSky'}; float o=gA*mix(1.,sky9,.95)*near9, c=mix(1.,sky9*sky9,.6)*mix(1.,gA,.5)*mix(1.,near9,.3); vec3 al=diffuseColor.rgb, m=max(vec3(o),((o*(2.0404*al-.3324)-(4.7951*al-.6417))*o+(2.7552*al+.6903))*o); reflectedLight.indirectDiffuse*=m; reflectedLight.indirectSpecular*=o*o; reflectedLight.directDiffuse*=c*BODYSUN; reflectedLight.directSpecular*=o;
#ifdef USE_CLEARCOAT
 clearcoatSpecularIndirect*=o*o*o; clearcoatSpecularDirect*=o;
#endif
 ${kind === 'skin' || kind === 'face' ? 'reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,dot(reflectedLight.indirectDiffuse,vec3(.2126,.7152,.0722))*vec3(1.38,.93,.68),.3)*1.12; ' : ''}reflectedLight.indirectDiffuse*=BODYSKY;
#if NUM_DIR_LIGHTS > 0
 { float kd=dot(normal,directionalLights[0].direction); reflectedLight.indirectDiffuse*=mix(.66,1.26,clamp(kd*.6+.42,0.,1.)); }
#endif
 } // folds, armpits and hems keep light out, tinted by the cloth itself`)
  }
  m.customProgramCacheKey = () => 'p27-' + kind + !!extra.uRing + !!extra.uNet + hers
  return m
}
const C = c => new THREE.Color(c), val = v => ({ value: v })
const lumOf = c => c.r * .21 + c.g * .72 + c.b * .07
const against = c => C(lumOf(C(c)) > .32 ? '#17202b' : '#f5f5f1') // a colour that reads on this cloth
const cloth = (c, k, o, w) => detail(new THREE.MeshPhysicalMaterial({ color: c, roughness: .9, diffuseRoughness: 1, side: THREE.DoubleSide, sheen: .22, sheenRoughness: .6, sheenColor: C(c).lerp(C('#fff'), .3) }), k, o, w)

// Limb frame: y along the bone, x along the hinge.
const mB = new THREE.Matrix4(), tX = V(), tZ = V()
const frame = (dir, pole, q) => { tX.crossVectors(dir, pole).normalize(); tZ.crossVectors(tX, dir); return q.setFromRotationMatrix(mB.makeBasis(tX, dir, tZ)) }
const LEG_POLE = V(0, 0, -1)
const elbowPole = (() => { const d = V().subVectors(J.wr, J.sh).normalize(), e = V().subVectors(J.el, J.sh); return e.addScaledVector(d, -e.dot(d)).normalize() })()
const RESTQ = {}
for (const [b, a, c, p] of [['ua', 'sh', 'el', elbowPole], ['fa', 'el', 'wr', elbowPole], ['th', 'hip', 'kn', LEG_POLE], ['sh', 'kn', 'an', LEG_POLE]])
  for (const s of ['R', 'L']) { const m = s === 'L' ? mir : v => v; RESTQ[b + s] = frame(m(J[c]).clone().sub(m(J[a])).normalize(), m(p), new THREE.Quaternion()).invert() }
// Hand frame: y along the grip, z back toward the wrist, origin in the middle of the fist.
const HAND = {}
for (const s of ['R', 'L']) {
  const m = s === 'L' ? mir : v => v, g = k => m(V(...RIG.grip[k])), y = g('k').normalize(), back = g('fwd').negate(), q = frame(y, back, new THREE.Quaternion()), c = g('c').addScaledVector(g('palm'), .004) // the handle rests on the palm, not in it
  HAND[s] = { q, c, wrist: m(J.wr).clone().sub(c).applyQuaternion(q.clone().invert()), inv: new THREE.Matrix4().compose(c, q, V(1, 1, 1)).invert(), iq: q.clone().invert(), axis: m(J.wr).clone().sub(m(J.el)).normalize() }
}
// Fingers: three joints each, bent in the hand's own frame. Angles in degrees: root, middle, tip, fan (thumb: root, across the palm, middle, tip).
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'], FJ = {}
for (const s of ['R', 'L']) {
  const m = s === 'L' ? mir : v => v, { q, c, iq } = HAND[s], at = v => m(V(...v)).sub(c).applyQuaternion(iq), dir = v => m(V(...v)).applyQuaternion(iq), turn = v => dir(v).multiplyScalar(s === 'L' ? -1 : 1), F = RIG.hand // turning axes flip in a mirror
  HAND[s].palm = dir(F.palm).normalize()
  FJ[s] = FINGERS.map(f => { const j = F.fingers[f].map(at); return { f, bones: [1, 2, 3].map(i => f + i + s), at: [j[0], j[1].clone().sub(j[0]), j[2].clone().sub(j[1])], ax: turn(f === 'thumb' ? F.ta : F.ax), ax2: turn(f === 'thumb' ? F.tf : F.palm) } })
  for (const k of FJ[s]) k.half = k.bones.map(n => n.slice(0, -1) + 'h' + s), k.inv = k.bones.map((_, i) => new THREE.Matrix4().compose(m(V(...F.fingers[k.f][i])), q, V(1, 1, 1)).invert())
}
export const HANDS = {
  grip: [[-25, 61, 12, 60], [37, 30, 52, -2], [51, 39, 55, 14], [51, 26, 50, 14], [50, 46, 42, 3]], // every joint lies on the handle, the thumb round the front of it beside the first finger
  loose: [[-20, 50, 11, 48], [30, 26, 42, -3], [42, 34, 45, 10], [43, 23, 41, 11], [42, 38, 35, 5]],
  relax: [[8, 10, 12, 16], [15, 24, 12, -2], [23, 30, 16, 0], [29, 33, 18, 1], [32, 32, 18, 3]],
  open: [[-4, -4, 6, 8], [4, 12, 6, -7], [7, 15, 8, -1], [10, 18, 9, 4], [11, 20, 10, 10]],
  ball: [[12, 24, 20, 20], [26, 36, 22, -9], [30, 38, 22, -2], [34, 40, 24, 4], [38, 42, 24, 9]],
  release: [[-8, -8, 2, 4], [-4, 6, 3, -9], [-3, 7, 4, -2], [-2, 8, 4, 5], [0, 10, 5, 12]],
  fist: [[-52, 60, 55, 70], [66, 84, 25, 8, -8], [78, 84, 20, 20, 8], [86, 84, 20, 20, 28], [78, 84, 20, 20, 40]], // the last number rolls a finger about its own length, so ring and little finger fold in beside the others; the thumb crosses in front
  shake: [[10, -6, 18, 22], [22, 26, 14, -5], [26, 30, 16, -1], [30, 34, 18, 3], [34, 36, 18, 6]],
  flat: [[4, 2, 6, 6], [5, 8, 4, 0], [6, 8, 4, 0], [7, 9, 5, 0], [8, 10, 5, 1]],
}
const REST = { pelvis: J.pelvis, spine: J.spine, chest: J.chest, uaR: J.sh, faR: J.el, uaL: mir(J.sh), faL: mir(J.el), thR: J.hip, shR: J.kn, thL: mir(J.hip), shL: mir(J.kn), head: J.neck, footR: J.an, footL: mir(J.an), twR: J.el, twL: mir(J.el), handR: HAND.R.c, handL: HAND.L.c }
const o3 = { sh: V().subVectors(J.sh, J.chest), nk: V().subVectors(J.neck, J.chest), hip: V().subVectors(J.hip, J.pelvis) }
/** Which of the five heads suits a look when none was picked. */
export const personOf = l => (l.person >= 5 && !people.women ? 3 : l.person) ?? (lumOf(C(l.skin)) < .13 ? 1 : l.hair === 'long' || l.hair === 'ponytail' || l.hair === 'bob' ? 3 : 0)

export const DEFAULT_LOOK = { name: 'You', title: 'Mr', skin: '#c68c66', hair: 'short', hairColor: '#1d1410', top: 'band', topColor: '#ffffff', shirt: '#f4f4f1', shorts: '#1c2430', shoes: '#ffffff', racquet: '#c8102e', frame: 'apex', lefty: false, build: 1, face: null, person: null, eyes: 'brown' }

const MI = new THREE.Matrix4(), MB = new THREE.Matrix4(), ARMV = V().subVectors(J.el, J.sh), armOf = (x, y, z) => ((abs(x) - J.sh.x) * ARMV.x + (y - J.sh.y) * ARMV.y + (z - J.sh.z) * ARMV.z) / ARMV.lengthSq()
/** Turns direction `a` toward `b` by the share k, along the arc between them. */
export const arc = (a, b, k) => { const n = V().copy(b).normalize(), x = V().crossVectors(a, n), l = x.length(); return l < 1e-6 ? a : a.applyAxisAngle(x.divideScalar(l), Math.atan2(l, a.dot(n)) * k).normalize() }
/** How far an elbow has strayed in across the body, away from its own side. It only follows a hand that crosses over, and never points ahead of both the shoulder and the hand. */
const tucked = (e, m, hand, sh) => max(0, min(.2, m * hand.x) - m * e.x) + max(0, min(sh.z, hand.z) - .02 - e.z) * ss(.25, .05, e.y)
export class Human {
  constructor(look = {}, alive = false) {
    if (alive) this.cloth = new Cloth()
    this.group = new THREE.Group()
    this.root = new THREE.Group(); this.group.add(this.root)
    this.bones = BONES.map(n => { const b = new THREE.Bone(); b.name = n; if (REST[n]) { b.position.copy(REST[n]); this.root.add(b) } return b })
    this.bone = Object.fromEntries(BONES.map((n, i) => [n, this.bones[i]]))
    const inv = {}; for (const s of ['R', 'L']) for (const k of FJ[s]) k.bones.forEach((n, i) => { const b = this.bone[n]; b.position.copy(k.at[i]); (i ? this.bone[k.bones[i - 1]] : this.bone['hand' + s]).add(b); inv[n] = inv[k.half[i]] = k.inv[i]; const h = this.bone[k.half[i]]; if (h) { h.position.copy(b.position); b.parent.add(h) } })
    this.skel = new THREE.Skeleton(this.bones, BONES.map(n => inv[n] ? inv[n].clone() : n === 'handR' ? HAND.R.inv : n === 'handL' ? HAND.L.inv : new THREE.Matrix4().makeTranslation(-REST[n].x, -REST[n].y, -REST[n].z)))
    for (const n of ['head', 'handR', 'handL', 'footR', 'footL']) this[n] = this.bone[n]
    this.racquet = makeRacquet(); this.root.add(this.racquet)
    this.P = { R: V(), L: V() }; this.ankle = people.ankle
    this.setLook({ ...DEFAULT_LOOK, ...look })
    this.reset()
  }
  reset() {
    this.pose = {
      hipY: .9, hipX: 0, hipZ: 0, yaw: 0, pitch: .16, roll: 0, look: V(0, 1.2, -10),
      handR: V(.12, 1.06, -.42), handL: V(-.05, 1.12, -.5), rac: V(-.35, .8, -.4).normalize(), face: V(.6, .2, -.7).normalize(),
      footR: V(.26, 0, .02), footL: V(-.26, 0, -.04), elbowR: null, elbowL: null, kneeR: null, kneeL: null, toeR: 0, toeL: 0, lead: 0,
    }
  }
  setLook(l) {
    this.look = l
    for (const m of this.meshes || []) { m.removeFromParent(); m.material.dispose() }
    this.meshes = []
    this.woman = personOf(l) >= 5 && !!people.women; const b = this.size = l.build * (this.woman ? .955 : 1) // on average a woman on tour is some 9 cm shorter
    if (people.ready) this.dress(l)
    this.racquet.userData.paint(l.racquet, l.frame); this.racquet.scale.setScalar(1 / b) // the racquet is the same for everyone
    this.root.scale.set((l.lefty ? -1 : 1) * b, b, b)
  }
  dress(l) {
    this.ankle = people.ankle
    const add = (g, mat, part = 1, parent) => {
      if (!g.attributes.sky) g.setAttribute('sky', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1))
      const m = parent ? new THREE.Mesh(g, mat) : new THREE.SkinnedMesh(g, mat)
      if (this.cloth && g === people.geo.shirtF) { const d = m.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = sh => flowing(sh, 'tank', this.cloth.u); d.customProgramCacheKey = () => 'flow-tank' }
      if (mat?.net) { const d = m.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = sh => carried(sh, mat.net, mat.kind); d.customProgramCacheKey = () => 'net' + mat.kind }
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.part = part; (parent || this.root).add(m); if (!parent) m.bind(this.skel, new THREE.Matrix4()); this.meshes.push(m); return m
    }
    const n = +personOf(l), W = this.woman, G = people.geo, T = people.tex, skinT = T['skin' + n], hc = l.hair === 'none' ? C('#2a1c14') : C(l.hairColor), nk = J.neck.clone().negate(), tone = C(l.skin)
    for (const k of ['r', 'g', 'b']) tone[k] = clamp(tone[k] / skinT.userData.mean[k], .25, 2.2)
    const skin = (kind = 'skin', more) => detail(new THREE.MeshPhysicalMaterial({ map: skinT, color: tone, roughness: .55, specularIntensity: .85, clearcoat: .5, clearcoatRoughness: .34, sheen: .08, sheenRoughness: .5, sheenColor: C('#ff8a60') }), kind, { ...more, ...(l.suit ? { uSuit: val(C(l.suit)), uInk: val(C(l.shirt)) } : {}), uCol: val(hc), uHat: val(l.hair !== 'none' ? people.eyeAt(n).y : -1), uHatS: val(fit(n).z) }, W)
    const trim = C(l.trim || (lumOf(C(l.shirt)) > .55 ? l.shorts : l.topColor)); if (abs(lumOf(trim) - lumOf(C(l.shirt))) < .08) trim.copy(against(l.shirt))
    const st = lumOf(C(l.shorts)) > .5 ? against(l.shorts) : C(l.shirt); if (abs(lumOf(st) - lumOf(C(l.shorts))) < .08) st.copy(against(l.shorts))
    add(W ? G.bodyF : G.body, skin()); this.headMesh = l.face?.mesh ? add(smiling(faceHead(n, l.face)), skin('face', { uFace: val(l.face.mesh.material.map) })) : add(smiling(G['head' + n]), skin()); this.lashes = null
    const wear = (g, kind, c, o, part) => { // clothes on somebody who moves are real cloth
      if (!this.cloth || kind === 'tank') return add(g, cloth(c, kind === 'tank' ? 'shirt' : kind, { ...o, ...this.cloth?.u }, W), part)
      const w = g.userData.net ??= weave(g, kind, G[W ? 'bodyF' : 'body'].attributes.position.array, armOf, { shirt: G.shorts, skirt: G.briefs }[kind]), q = new Garment(w), mat = cloth(c, kind, { ...o, ...q.u }, W); mat.net = q.u; mat.kind = kind; this.worn.push(q); return add(g.userData.tied ??= tied(g, w), mat, part)
    }
    for (const q of this.worn || []) q.tex.dispose(); this.worn = []
    wear(W ? G.shirtF : G.shirt, W ? 'tank' : 'shirt', l.shirt, { uTrim: val(trim), uInk: val(against(l.shirt)) }, 0)
    if (W) { wear(G.skirt, 'skirt', l.shorts, { uTrim: val(st), uInk: val(against(l.shorts)) }, 2); add(G.briefs, cloth(C(l.shorts).multiplyScalar(.55), 'briefs', {}, true), 7) } else wear(G.shorts, 'shorts', l.shorts, { uTrim: val(st), uInk: val(against(l.shorts)) }, 2)
    add(G.shoes0, detail(new THREE.MeshPhysicalMaterial({ map: T.shoe, roughness: .6 }), 'shoe', { uDirt: val(C(l.dirt || '#a5502c')), uDirtK: val(l.dirtK || 0), uCol: val(C(l.shoes)), uTrim: val(C(l.shoeMark || (lumOf(C(l.shirt)) > .55 ? l.racquet : l.shirt))) }), 6)
    if (!l.face?.mesh) {
      add(G['eyes' + n], new THREE.MeshPhysicalMaterial({ map: T['eye_' + (l.eyes || 'brown')], roughness: .12, clearcoat: 1, clearcoatRoughness: .03, alphaTest: .6 }), 4).castShadow = false
      const card = (k, c) => { const m = add(G[k + n], new THREE.MeshStandardMaterial({ map: T[k], color: c, transparent: true, depthWrite: false, roughness: .7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }), 3); m.castShadow = false; m.renderOrder = 1 }
      card('brow', hc.clone().multiplyScalar(1.6)); following(G['lash' + n], G['head' + n]); card('lash', C('#fff')); this.lashes = this.meshes[this.meshes.length - 1]
    }
    const hat = l.top && l.top !== 'none'
    if (this.cloth && grows(l.hair)) {
      const m = add(strands(this.headMesh.geometry, l.hair, n, l.top || 'none'), detail(new THREE.MeshPhysicalMaterial({ alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .5, anisotropy: .75, anisotropyRotation: Math.PI / 2, specularIntensity: .7, specularColor: hc.clone().lerp(C('#fff'), .3) }), 'strand', { uCol: val(hc) }), 3)
    }
    if (l.hair !== 'none' && !(this.cloth && grows(l.hair) && !ties(l.hair))) { const m = add(hairGeo(l.hair === 'short' && (l.top === 'cap' || l.top === 'panama') ? 'crop' : l.hair, n, l.top || 'none'), null, 3), k = l.hair === 'short' && (l.top === 'cap' || l.top === 'panama') ? 'crop' : l.hair; m.material = detail(new THREE.MeshPhysicalMaterial({ map: T['hair_' + k], alphaTest: .38, side: THREE.DoubleSide, roughness: .6, sheen: .25, sheenRoughness: .35, sheenColor: hc.clone().lerp(C('#fff'), .3) }), 'hair', { uCol: val(hc), uHat: val(k === 'curly' ? 1 : 0), uHatS: val(fit(n).z), ...(this.cloth && ['long', 'ponytail', 'bob', 'braid'].includes(k) ? { ...this.cloth.u, uHairY: val(k === 'bob' ? 1.7 : 1.62) } : {}) }); if (this.cloth && ties(k)) { const g = strands(this.headMesh.geometry, k, n, l.top || 'none'), o = m.geometry; m.geometry = g.userData.bare ??= (() => { const c = new THREE.BufferGeometry(); for (const a in o.attributes) c.setAttribute(a, o.attributes[a]); c.setIndex(g.userData.tail); return c })() } }
    if (hat) { const f = fit(n), c = cloth(l.topColor, 'hat', { uInk: val(against(l.topColor)), uHat: val(l.top === 'panama' ? -1 : f.y + (l.top === 'cap' ? 1.818 : 1.777)), uHatS: val(l.top === 'cap' ? .042 : .03), ...(l.top === 'band' ? {} : { uFab: surf('weave_n'), uWeave: val(.02) }) }); add(placedHat(l.top, n), c, 5, this.head).position.copy(nk) }
    this.meshes.filter(m => m.material.up).forEach(m => m.material.up.value = this.up ??= new THREE.Vector2()); this.meshes.filter(m => m.material.near).forEach(m => m.material.near.value = this.caps ??= Array.from({ length: CAPS * 2 }, () => new THREE.Vector4(0, -99, 0, .001))); if (this.caps) this.headMesh.onBeforeRender = () => this.shades()
    if (l.cuff !== false) add(bandGeo(W ? G.bodyF : G.body), cloth(l.topColor, 'hat'), 5, this.bone.twR)
  }
  /** 0: calm, 1: a broad smile. */
  smile(k) { for (const m of [this.headMesh, this.lashes]) if (m?.morphTargetInfluences) m.morphTargetInfluences[0] = k }
  /** Where the limbs are now, for the soft shade they lay on each other. */
  shades() {
    const b = this.bone, at = (i, o, r) => { const e = o.matrixWorld.elements; this.caps[i].set(e[12], e[13], e[14], r) }
    ;[['pelvis', 'chest', .115], ['head', 'head', .085], ['uaR', 'faR', .046], ['faR', 'handR', .036], ['uaL', 'faL', .046], ['faL', 'handL', .036], ['thR', 'shR', .072], ['thL', 'shL', .072], ['shR', 'footR', .048], ['shL', 'footL', .048]].forEach(([p, q, r], i) => { at(i * 2, b[p] || this.head, r); at(i * 2 + 1, b[q] || this.head, r) })
    this.caps[2].y += .1; this.caps[3].y += .14
  }
  /** A direction at right angles to `d`, pointing at `want`. It turns smoothly from one frame to the next and never flips, even when `want` lines up with `d`. */
  steer(key, d, want, rate) {
    const n = V().copy(want).addScaledVector(d, -want.dot(d)), sure = min(1, n.length() / (want.length() || 1) * 2.2), M = this.mem ??= {}, o = M[key]
    if (n.lengthSq() < 1e-6) n.set(0, -1, .01).addScaledVector(d, d.y); n.normalize()
    if (!o || this.dt === undefined) return (M[key] ??= V()).copy(n)
    const c = V().copy(o).addScaledVector(d, -o.dot(d)); if (c.lengthSq() < 1e-4) c.copy(n); c.normalize()
    const side = V().crossVectors(d, c), a = Math.atan2(n.dot(side), n.dot(c)), top = this.dt * (rate < 15 ? 15 : 26), q = o.turn ??= { x: 0, v: 0 }; q.x = 0; spring(q, a * sure, rate * 1.9, this.dt); const s = clamp(q.x, -top, top); q.v = clamp(q.v, -26, 26) // picks up speed and gives it back, like anything with weight
    return o.copy(c.multiplyScalar(Math.cos(s)).addScaledVector(side, sin(s)))
  }
  /** Bends the fingers toward a hand shape. The little finger leads and the first finger follows, as in a real hand. */
  fingers(s, shape, rate = 13) {
    const M = (this.mem ??= {})['f' + s] ??= FINGERS.map(() => [0, 0, 0, 0, 0].map(() => ({ x: null, v: 0 }))), dt = this.dt, T = HANDS[shape] || HANDS.relax, r = Math.PI / 180, qa = new THREE.Quaternion(), life = dt ? this.life = (this.life || 0) + dt * .5 : 0
    FJ[s].forEach((k, i) => {
      const a = M[i].map((o, j) => { const to = (T[i][j] || 0) + (j < 4 && (shape === 'relax' || shape === 'open') ? sin(life * (1.1 + i * .13) + i * .7 + j * .5) * 1.6 : 0); if (dt && o.x !== null) return spring(o, to, rate * (.82 + i * .09), dt); o.v = 0; return o.x = to }), b = k.bones.map(n => this.bone[n])
      if (i) { b[0].quaternion.setFromAxisAngle(k.ax2, a[3] * r).multiply(qa.setFromAxisAngle(k.long ??= k.at[1].clone().normalize(), a[4] * r * (s === 'L' ? -1 : 1))).multiply(qa.setFromAxisAngle(k.ax, a[0] * r)); b[1].quaternion.setFromAxisAngle(k.ax, a[1] * r); b[2].quaternion.setFromAxisAngle(k.ax, a[2] * r) }
      else { b[0].quaternion.setFromAxisAngle(k.ax2, a[1] * r).multiply(qa.setFromAxisAngle(k.ax, a[0] * r)); b[1].quaternion.setFromAxisAngle(k.ax, a[2] * r); b[2].quaternion.setFromAxisAngle(k.ax, a[3] * r) }
      k.half.forEach((n, j) => this.bone[n]?.quaternion.identity().slerp(b[j].quaternion, .5))
    })
  }
  /** Keeps a wrist inside what a wrist can do: `axis` runs across the knuckles, `fa` along the forearm. */
  wristed(s, axis, fa, free) {
    const a = Math.asin(clamp(axis.dot(fa), -1, 1)), t = clamp(a, -.16, .16) * free + (a - clamp(a, -.5, .5)) * (1 - free) // a handle can also lie slantwise across the palm
    return this.steer('ax' + s, fa, axis, 22).clone().multiplyScalar(Math.cos(t)).addScaledVector(fa, sin(t)).normalize()
  }
  /** Where a ball sits in the free hand, in the root's space. */
  palmSpot(out = V()) { const h = this.bone.handL; return out.copy(HAND.L.palm).multiplyScalar(.012).add(V(0, .004, -.012)).applyQuaternion(h.quaternion).add(h.position) }
  /** Keeps an arm outside the chest: how far to swing the elbow round, and how far to hold the hand off, so that neither passes through the body. */
  around(s, sh, wr, pole, m, ch, qc, free, yaw) {
    const M = this.mem, o = M['round' + s] ??= { a: { x: 0, v: 0 }, b: { x: 0, v: 0 } }, iq = qc.clone().invert(), A = V().copy(sh).sub(ch).applyQuaternion(iq), B = V().copy(wr).sub(ch).applyQuaternion(iq)
    const pv = (pole ? pole.sub(V().addVectors(sh, wr).multiplyScalar(.5)) : V(m * (.55 - .2 * free), -.75, .45 + .3 * free).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -yaw * .85))).applyQuaternion(iq)
    const d = V().subVectors(B, A), len = clamp(d.length(), .06, L.ua + L.fa - .01); d.normalize(); const x = (L.ua * L.ua - L.fa * L.fa + len * len) / (2 * len), h = Math.sqrt(max(0, L.ua * L.ua - x * x)), n = pv.addScaledVector(d, -pv.dot(d)); if (n.lengthSq() < 1e-6) return [o.a.x, o.b.x]; n.normalize()
    const e = V(), q = V(), end = V().copy(A).addScaledVector(d, len), sunk = a => { // how deep the arm lies in a chest-shaped oval, in metres
      e.copy(n).applyAxisAngle(d, a).multiplyScalar(h).addScaledVector(d, x).add(A); let w = 0
      for (let i = 0; i < 10; i++) { i < 4 ? q.copy(A).lerp(e, .46 + .18 * i) : q.copy(e).lerp(end, (i - 3) / 6.2); const k = ss(-.46, -.34, q.y) * ss(.19, .11, q.y), r = Math.hypot(q.x / .185, q.z / (q.z < 0 ? .175 : .14)); if (r < 1) w = max(w, (1 - r) * .14 * k) } return w }
    let cost = Infinity, top = 0, sum = 0, best = 0, left = 0; const L0 = []; for (let i = -10; i <= 10; i++) { const a = i * .21, w = sunk(a), c = w * 30 + tucked(e, m, B, A) * 5 + a * a * .12 + (a - o.a.x) ** 2 * .05; L0.push([a, w, c]); if (c < cost) { cost = c; top = a } } for (const [a, w, c] of L0) { const k = Math.exp((cost - c) / .006) * ss(.75, .3, abs(a - top)); sum += k; best += a * k; left += w * k } best /= sum; left /= sum // between the tried angles, not from one to the next
    if (!this.dt) { o.a.x = best; o.b.x = left; return [best, left] }
    return [spring(o.a, best, 30, this.dt), spring(o.b, left * 1.15, 30, this.dt)]
  }
  /** The chest is solid: an elbow on its way from behind the body to the front slides round the outside, never through. Turns `p` until the arm is clear. */
  outside(key, p, from, d, x, h, len) {
    const T = this.trunk, o = this.mem[key], A = V().copy(from).sub(T.at).applyQuaternion(T.iq), D = V().copy(d).applyQuaternion(T.iq), N = V().copy(p).applyQuaternion(T.iq), e = V(), q = V(), end = V().copy(A).addScaledVector(D, len)
    const deep = g => { e.copy(N).applyAxisAngle(D, g).multiplyScalar(h).addScaledVector(D, x).add(A); let w = 0; for (let i = 0; i < 9; i++) { i < 4 ? q.copy(A).lerp(e, .46 + .18 * i) : q.copy(e).lerp(end, (i - 3) / 6); const k = ss(-.46, -.34, q.y) * ss(.2, .1, q.y), r = Math.hypot(q.x / .185, q.z / (q.z < 0 ? .175 : .14)); if (r < 1) w = max(w, (1 - r) * .14 * k) } return w }
    const w0 = deep(0), ok = .012, ease = 1 - Math.exp(-(this.dt || 1) * 28), slide = v => { o.sp = (o.sp || 0) + (v - (o.sp || 0)) * ease; p.applyAxisAngle(d, o.sp * this.dt) } // picks up speed and lets it go again
    if (w0 <= ok) { if (o.push && (o.free = (o.free || 0) + 1) > 12) o.push = 0; if (this.dt && abs(o.sp || 0) > .05) slide(0); return } o.free = 0
    const way = s => { let g = 0, best = [9, w0]; for (let i = 1; i < 26; i++) { const w = deep(s * i * .12); if (w <= ok) { let a = g, b = i * .12; for (let j = 0; j < 6; j++) { const c = (a + b) / 2; deep(s * c) <= ok ? b = c : a = c } return [b, 0] } g = i * .12; if (w < best[1] - .004) best = [g, w] } return best }
    const u = way(1), v = way(-1), high = g => { deep(g / 2); const y = e.y; deep(g); return max(0, max(y, e.y) - A.y + .04) }, m = key[2] === 'R' ? 1 : -1, cost = (c, s) => c[0] > 8 ? 99 : c[0] + c[1] * 60 + 14 * high(s * c[0]) + 14 * tucked(e, m, end, A) - (o.push === s ? .8 : 0), s = cost(u, 1) < cost(v, -1) ? 1 : -1 /* rather down by the ribs than up like a wing */, g = (s > 0 ? u : v)[0]; if (g > 8) return
    o.push = s; if (o.turn && o.turn.v * s < 0) o.turn.v *= .5; this.dt ? slide(s * min(g / this.dt, 24)) : p.applyAxisAngle(d, s * g)
  }
  limb(a, b, from, to, l1, l2, pole, out) {
    const d = V().subVectors(to, from), L0 = l1 + l2 - .002, raw = d.length(), so = a[0] === 'u' ? .03 - .025 * (this.pose.hang?.w || 0) : .05, len = max(.06, raw > L0 - so ? L0 - so * Math.exp(-(raw - L0 + so) / so) : raw); d.normalize() // joints ease into full stretch instead of snapping straight
    const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(max(0, l1 * l1 - x * x))
    const p = this.steer(a, d, pole, a[0] === 'u' ? 13 : 22); if (a[0] === 'u' && this.trunk) this.outside(a, p, from, d, x, h, len)
    const mid = V().copy(from).addScaledVector(d, x).addScaledVector(p, h), end = V().copy(from).addScaledVector(d, len)
    const A = this.bone[a], B = this.bone[b]
    A.position.copy(from); frame(V().subVectors(mid, from).normalize(), p, A.quaternion).multiply(RESTQ[a])
    B.position.copy(mid); frame(V().subVectors(end, mid).normalize(), p, B.quaternion).multiply(RESTQ[b])
    out.copy(end); return mid
  }
  apply() {
    const p = this.pose, Q = (y, x, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-x, -y, -z, 'YXZ'))
    // A trunk is one solid piece: it folds at the hips, and the back between them and the shoulders gives only a little.
    const py = p.yaw - within(p.yaw - (p.pelvisYaw ?? p.yaw * .5), .72), lean = p.pitch + p.lead, pit = within(lean, lean > 0 ? .74 : .34), rol = within(p.roll + (p.side || 0), .46), arch = within(pit * .3, .15), tip = within(rol * .5, .17)
    const nod = (this.mem ??= {}).neck ??= new Neck(), give = nod.chest(this.dt, p.glance)
    const f = p.flex, u = f ? { yaw: f.yaw * .7, pitch: f.pitch * .5, roll: f.roll * .5 } : { yaw: 0, pitch: 0, roll: 0 } // the spine bending under the weight of the chest
    u.yaw += give.y.x; u.pitch += give.p.x; u.roll += give.r.x // turning to look, the back above the hips gives a little
    const qp = Q(py, pit - arch, rol - tip), qs = Q((py + p.yaw) / 2 + u.yaw * .5, pit - arch * .5 + u.pitch * .5, rol - tip * .5 + u.roll * .5), qc = Q(p.yaw + u.yaw, pit + u.pitch, rol + u.roll)
    const at = (o, q, v) => V().copy(v).applyQuaternion(q).add(o)
    const pel = V(p.hipX, p.hipY + .03, p.hipZ), sp = at(pel, qp, V(0, .07, 0)), ch = at(sp, qs, V(0, .23, 0)), nk = at(ch, qc, o3.nk)
    const b = this.bone
    b.pelvis.position.copy(pel); b.pelvis.quaternion.copy(qp); b.spine.position.copy(sp); b.spine.quaternion.copy(qs); b.chest.position.copy(ch); b.chest.quaternion.copy(qc)
    // head looks at the ball, within what a neck can do
    // The eyes hold the head level and steady while the body moves under it.
    const l = V().copy(p.look).sub(nk).normalize(), H = (this.mem ??= {}).hd ??= { y: null, x: null, far: 0 }, TAU = Math.PI * 2
    let rel = Math.atan2(l.x, -l.z) - p.yaw; rel -= Math.round((rel - H.far) / TAU) * TAU; if (abs(rel) > 4) rel -= Math.sign(rel) * TAU; H.far = rel // something passing behind never flips the head from one shoulder to the other
    const ey = Math.asin(clamp(l.y, -1, 1)), F = nod.look(this.dt, p.yaw + u.yaw, rel - u.yaw, ey < 0 ? -.4 * Math.tanh(-ey / .5) : ey, rol, pit, p.glance)
    // two joints: the neck leans and turns on the chest, and the skull turns on the neck
    const up = V().subVectors(J.skull, J.neck).multiplyScalar(.75); this.head.quaternion.copy(Q(F.head.yaw, -F.head.pitch, F.head.roll))
    this.head.position.copy(nk).add(V().copy(up).applyQuaternion(Q(F.neck.yaw, -F.neck.pitch, F.neck.roll))).sub(up.applyQuaternion(this.head.quaternion))
    // near impact the strings are drawn onto the ball
    const pull = grip => {
      const to = V().subVectors(p.ballAt, grip), d = to.length() || 1; to.divideScalar(d)
      arc(p.rac, to, (p.aimed ?? p.magnet) * ss(1.5, .8, d)); grip.addScaledVector(to, .24 * Math.tanh((d - .46 / this.size) * p.magnet / .24)) // reach for it, but never beyond an arm
      if (p.hitDir) { p.face.lerp(p.hitDir, p.magnet); if (abs(p.face.dot(p.rac)) > .97) p.face.x += .3 }
    }
    const tk = p.track
    const rq = this.racquet
    this.trunk = { at: V().copy(ch), iq: qc.clone().invert() }
    const arm = (s, grip, axis, hand, pole, tk, free) => {
      const m = s === 'R' ? 1 : -1
      const gr = tk && this.mem?.['wr' + s] ? V().copy(grip).lerp(this.mem['wr' + s], tk.w) : grip // the shoulder goes with the hand you see, not the one in the book
      const hg = p.hang, hw = (hg?.w || 0) * (hg?.[s] ?? 1), y1 = hw > .001 ? gr.y + (ch.y + o3.sh.y + hg['ua' + s].y * L.ua + hg['fa' + s].y * (L.fa + .085) - gr.y) * hw : gr.y, lift = ss(1.7, 2.15, y1) * .06 // a raised arm takes its shoulder with it
      const sh = at(ch, qc, V(o3.sh.x * m * (this.woman ? .885 : .925), o3.sh.y + lift, o3.sh.z))
      { const d = V().subVectors(gr, sh).normalize(); if (hw > .001) d.lerp(V().copy(hg['ua' + s]).multiplyScalar(L.ua).addScaledVector(hg['fa' + s], L.fa).normalize(), hw).normalize(); d.applyQuaternion(qc.clone().invert()); const low = ss(.05, -.7, d.y); sh.add(V(-m * .044 * low, -.05 * low, 0).applyQuaternion(qc)); const over = ss(.05, .75, -m * d.x) * ss(.35, -.35, d.z); sh.add(V(-m * .015, .01, -.055).multiplyScalar(over).applyQuaternion(qc)) } // shoulders settle in when the arm hangs, and the shoulder blade slides forward when it reaches across
      if (tk && tk.w > .001) { // follow the camera: rebuild the arm from its measured directions
        const el = V().copy(sh).addScaledVector(tk['ua' + s], L.ua), g = V().copy(el).addScaledVector(tk['fa' + s], L.fa + .085)
        grip.lerp(g, tk.w); pole = pole ? V().copy(pole).lerp(el, tk.w) : el
        if (s === 'R' && p.magnet > 0) pull(grip)
      } else if (s === 'R' && p.magnet > 0) pull(grip)
      // arms that simply hang are swung from the shoulder: the elbow and the hand go where the bones take them
      if (hw > .001) { const el = V().copy(sh).addScaledVector(hg['ua' + s], L.ua); grip.lerp(V().copy(el).addScaledVector(hg['fa' + s], L.fa + .085), hw); pole = pole ? V().copy(pole).lerp(el, hw) : el }
      const toSh = V().subVectors(pole ? V().copy(pole) : V().copy(sh).add(V(m * .12, -.25, .1).applyQuaternion(Q(p.yaw * .85, 0, 0))), grip)
      { const d = V().subVectors(grip, sh), l = d.length(), r = s === 'R' ? .2 * (1 - (p.magnet || 0)) : .2 + .05 * (free || 0), k = r * Math.exp(-((l / .23) ** 2)), n = min(1, l / .26); if (k > .001) grip.addScaledVector(d.multiplyScalar(n / (l || 1)).add(V(m * .55, -.25, -.8).applyQuaternion(qc).multiplyScalar(1 - n * n)).normalize(), k) } // an elbow only bends so far: a hand on its way past the shoulder goes round in front of it, never through
      if (free > 0) { const iq = qc.clone().invert(), g = V().copy(grip).sub(ch).applyQuaternion(iq), d = V().subVectors(grip, sh), l = d.length(), k = free * ss(.16, .32, m * g.x) * ss(-.3, -.1, g.z) * ss(.08, -.08, g.y) * (1 - hw), want = .56; if (k > 0 && l < want) grip.addScaledVector(d.multiplyScalar(1 / (l || 1)).addScaledVector(V(m, 0, 0).applyQuaternion(qc), .35).normalize(), (want - l) * k) } // out at the side the arm opens, or its elbow has nowhere to go but the ribs
      if (pole && free > 0) pole = V().copy(pole).addScaledVector(V(m * .45, -.6, .65).applyQuaternion(Q(p.yaw * .85, 0, 0)), .16 * free) // an almost straight arm says little about its elbow: down and back it is, then
      const M = this.mem, was = this.dt && M['el' + s]
      const [turnBy, back] = this.around(s, sh, V().copy(HAND[s].wrist).applyQuaternion(hand.quaternion).add(grip), pole ? V().copy(pole) : null, m, ch, qc, free || 0, p.yaw); { const k = s === 'R' ? 1 : ss(.1, .9, free || 0); if (k > 0) grip.addScaledVector(V(0, 0, -1).applyQuaternion(qc), back * k) }
      for (let i = was ? 2 : 0; i < 3; i++) { // the hand follows the line of the forearm, the forearm ends at the hand
      const el = M['el' + s], w0 = M['wr' + s], fa = el ? V().subVectors(w0, el).normalize() : V().copy(toSh).normalize().negate(), k = this.wristed(s, axis, fa, free || 0)
      frame(k, this.steer('h' + s, k, el ? V().subVectors(el, w0) : toSh, 20), hand.quaternion); hand.position.copy(grip)
      const wr = V().copy(HAND[s].wrist)
      wr.applyQuaternion(hand.quaternion).add(grip)
      const pv = pole ? V().copy(pole).sub(V().addVectors(sh, wr).multiplyScalar(.5)) : V(m * (.55 - .2 * (free || 0)), -.75, .45 + .3 * (free || 0)).applyQuaternion(Q(p.yaw * .85, 0, 0)) // elbows turn with the shoulders
      if (turnBy) pv.applyAxisAngle(V().subVectors(wr, sh).normalize(), turnBy)
      const end = V()
      ;(M['el' + s] ??= V()).copy(this.limb('ua' + s, 'fa' + s, sh, wr, L.ua, L.fa, pv, end)); (M['wr' + s] ??= V()).copy(end)
      if (this.up) this.up[s === 'R' ? 'x' : 'y'] = ss(.1, .6, V().subVectors(M['el' + s], sh).normalize().applyQuaternion(qc.clone().invert()).y) // how high this arm is held
      hand.position.add(end.sub(wr)) // keep the hand on the arm when the target is out of reach
      }
      // skin along the forearm turns with the hand, most of it near the wrist
      const D = this.bone['fa' + s], tw = this.bone['tw' + s], q = D.quaternion.clone().invert().multiply(hand.quaternion).multiply(HAND[s].iq), ax = HAND[s].axis; let c = q.x * ax.x + q.y * ax.y + q.z * ax.z, w = q.w; if (w < 0) { c = -c; w = -w }
      const ang = clamp(2 * Math.atan2(c, w), -2.2, 2.2) * .62; tw.position.copy(D.position); tw.quaternion.copy(D.quaternion).multiply(q.setFromAxisAngle(ax, ang))
      if (s === 'R') rq.position.copy(hand.position)
      this.P[s].copy(hand.position)
      if (s === 'R') frame(p.rac, this.steer('rq', p.rac, p.face, 16 + 40 * (p.magnet || 0)), rq.quaternion)
    }
    arm('R', p.handR, p.rac, this.handR, p.elbowR, tk)
    if (p.twirl) rq.rotateY(p.twirl) // turned over in loose fingers
    const on = p.leftW ?? (p.leftOn ? 1 : 0), la = V().copy(p.leftAxis || V(-.25, .75, -.55).normalize()) // the free hand eases on to the handle and off it again
    if (on > .001) { la.lerp(p.rac, on).normalize(); p.handL.lerp(V().copy(rq.position).addScaledVector(p.rac, p.leftOn || .13), on) }
    arm('L', p.handL, la, this.handL, p.elbowL, tk && on < .99 ? { ...tk, w: tk.w * (1 - on) } : null, 1 - on)
    if (p.other) { rq.position.copy(this.handL.position); frame(la, this.steer('rq', la, p.face, 16), rq.quaternion) } // carried in the other hand
    this.fingers('R', p.shapeR || p.other && 'relax' || (this.racquet.visible ? p.twirl ? 'loose' : 'grip' : 'relax')); this.fingers('L', on > .72 || p.other ? 'grip' : on > .08 && !p.shapeL ? 'open' : p.shapeL || 'relax') // the free hand opens on its way to the handle, then closes
    for (const [s, m] of [['R', 1], ['L', -1]]) {
      const f = p['foot' + s], toe = p['toe' + s], hip = at(pel, qp, V(o3.hip.x * m, o3.hip.y - .02, o3.hip.z))
      const fy = p['fy' + s] ?? (p.pelvisYaw ?? p.yaw * .5) * .5 + m * .2, [fw, up] = roll(toe), an = V(f.x + sin(fy) * fw, f.y + people.ankle + up, f.z + .02 - Math.cos(fy) * fw), end = V()
      const ky = (p.pelvisYaw ?? p.yaw * .5) * .3 + fy * .7, kp = p['knee' + s] ? V().copy(p['knee' + s]).sub(hip) : V(m * .06 + sin(ky), 0, -Math.cos(ky)) // a knee bends over the toes
      this.limb('th' + s, 'sh' + s, hip, an, L.th, L.sh, kp, end)
      const ft = s === 'R' ? this.footR : this.footL
      ft.position.copy(end); ft.quaternion.copy(Q(fy, -toe, 0))
    }
  }
  /** Lets the clothes and hair catch up with the body. */
  billow(dt) {
    if (!this.cloth) return; this.root.updateWorldMatrix(true, true); const inv = {}
    this.cloth.step(dt, b => V(0, b === 'pelvis' ? -.06 : -.2, 0).applyMatrix4(this.bone[b].matrixWorld), (b, v) => v.applyMatrix3(inv[b] ??= new THREE.Matrix3().setFromMatrix4(this.bone[b].matrixWorld).invert()))
    if (this.worn?.length) { // the bones as twelve numbers each, seen from the body's own space
      const M = this.boneNums ??= new Float32Array(this.bones.length * 12), I = MI.copy(this.root.matrixWorld).invert(); this.bones.forEach((b, i) => { const e = MB.multiplyMatrices(I, b.matrixWorld).multiply(this.skel.boneInverses[i]).elements, k = i * 12; M[k] = e[0]; M[k + 1] = e[1]; M[k + 2] = e[2]; M[k + 3] = e[4]; M[k + 4] = e[5]; M[k + 5] = e[6]; M[k + 6] = e[8]; M[k + 7] = e[9]; M[k + 8] = e[10]; M[k + 9] = e[12]; M[k + 10] = e[13]; M[k + 11] = e[14] })
      const at = (b, o) => { const e = this.bone[b].matrixWorld.elements; o.push(e[12], e[13], e[14]); return o }, legs = ['R', 'L'].map(s => [...at('sh' + s, at('th' + s, [])), .092])
      for (const q of this.worn) q.step(dt, M, this.root.matrixWorld, I, q.net.kind === 'shorts' ? null : legs, this.fine === false ? 3 : 5)
    }
    if (this.look.hair === 'long' || this.look.hair === 'bob' || this.look.hair === 'braid') { const b = this.bone, rel = b.chest.quaternion.clone().invert().multiply(b.head.quaternion), tip = V(0, -.36, .1).applyQuaternion(rel); this.cloth.u.uTail.value.z += clamp(.115 - tip.z, 0, .3) * 1.3 } // hair slides down the back instead of through it when the chin comes up
  }
  sweetSpot(out) { this.root.updateWorldMatrix(true, true); return this.racquet.localToWorld(out.set(0, .46, 0)) }
}
