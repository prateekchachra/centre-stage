// Loads the Blender-built people (public/people): one athlete, five heads, hair, kit and shoes; and, when asked for, the women: heads 5 to 8 with their own body and kit.
import * as THREE from 'three'
import { BONES, RIG } from './rig.js'
import { bytes, picture } from './fetch.js'
export const people = { ready: false, geo: {}, tex: {}, ankle: .083, eyeAt: i => people.eyes[i], eyes: [] }
const DIR = 'people/'
let job
/** `worn`: hair needed for the first picture; the other styles follow once the game is up. */
export const loadPeople = (progress = () => {}, worn) => job ??= (async () => {
  const names = ['skin0', 'skin1', 'skin2', 'skin3', 'skin4', 'hair_short', 'hair_crop', 'hair_curly', 'hair_long', 'hair_ponytail', 'hair_bob', 'brow', 'lash', 'eye_brown', 'eye_blue', 'eye_green', 'shoe']
  const later = worn ? names.filter(n => n.startsWith('hair_') && !worn.includes(n)) : [], now = names.filter(n => !later.includes(n))
  let done = 0, big = 0; const say = () => progress(.25 * done / now.length + .75 * big)
  for (const n of later) { const t = people.tex[n] = new THREE.Texture(); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8 }
  const tex = now.map(n => texture(n).then(() => { done++; say() }))
  unpack(await data('people.dat', p => { big = p; say() })); await Promise.all(tex); people.ready = true
  for (const n of later) picture(DIR + n + '.webp').then(img => { people.tex[n].image = img; people.tex[n].needsUpdate = true }, () => {})
})()
let hers
/** The women, fetched the first time they are wanted. */
export const loadWomen = () => hers ??= Promise.all([data('women.dat'), loadPeople(), ...['skin6', 'skin7', 'skin8', 'hair_braid'].map(texture)]).then(([buf]) => { people.tex.skin5 = people.tex.skin3; unpack(buf, true); people.women = true }).catch(e => { hers = null; throw e })
function plain(n) {
  const t = new THREE.DataTexture(new Uint8Array(n.startsWith('skin') ? [196, 150, 122, 255] : [128, 128, 128, /^(brow|lash|hair)/.test(n) ? 0 : 255]), 1, 1); t.needsUpdate = true
  if (n.startsWith('skin')) { t.colorSpace = THREE.SRGBColorSpace; t.userData.mean = new THREE.Color().setRGB(196 / 255, 150 / 255, 122 / 255, THREE.SRGBColorSpace) }
  return t
}
async function texture(n) {
  {
    let img; try { img = await picture(DIR + n + '.webp') } catch { return void (people.tex[n] = plain(n)) } // a missing picture must not keep anybody off the court
    const t = new THREE.Texture(img); t.colorSpace = /^(skin|eye|brow|lash)/.test(n) ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true
    if (n.startsWith('skin')) { // average tone, so any chosen skin colour can be reached by a tint
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data, m = new THREE.Color(0, 0, 0), q = new THREE.Color(); let k = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] > 30) { m.add(q.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace)); k++ }
      t.userData.mean = m.multiplyScalar(1 / k)
    }
    people.tex[n] = t
  }
}
async function data(file, progress) {
  let buf; try { buf = await bytes(DIR + file, { progress }) } catch (e) { throw Object.assign(new Error('The players could not be downloaded.'), { net: true, cause: e }) }
  const h = new Uint8Array(buf, 0, 2)
  if (h[0] === 31 && h[1] === 139) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return buf
}
/** Cuts the sleeves to length: a clean edge across the arm. */
const CUFF = .6
function hemmed(g) {
  const P = g.attributes.position, sh = RIG.sh, d = RIG.el.map((v, a) => v - sh[a]), L2 = d.reduce((s, v) => s + v * v, 0), out = i => { const x = P.getX(i); return Math.abs(x) > .245 && P.getY(i) > 1.05 ? ((Math.abs(x) - sh[0]) * d[0] + (P.getY(i) - sh[1]) * d[1] + (P.getZ(i) - sh[2]) * d[2]) / L2 - CUFF : -1 }, o = Array.from({ length: P.count }, (_, i) => out(i)), ix = g.index.array, keep = []
  for (let t = 0; t < ix.length; t += 3) if (o[ix[t]] <= 0 || o[ix[t + 1]] <= 0 || o[ix[t + 2]] <= 0) keep.push(ix[t], ix[t + 1], ix[t + 2])
  for (const i of new Set(keep)) if (o[i] > 0) P.setXYZ(i, P.getX(i) - Math.sign(P.getX(i)) * d[0] * o[i], P.getY(i) - d[1] * o[i], P.getZ(i) - d[2] * o[i])
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(keep), 1))
}
/** A sports top is pulled taut over the chest, and the skirt's waistband moves with the top that is tucked into it. */
function fitted(top, skirt) {
  const P = top.attributes.position, N = top.attributes.normal, n = P.count, nb = Array.from({ length: n }, () => new Set()), ix = top.index.array, p = P.array, w = new Float32Array(n), S = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
  for (let t = 0; t < ix.length; t += 3) for (let k = 0; k < 3; k++) { nb[ix[t + k]].add(ix[t + (k + 1) % 3]); nb[ix[t + (k + 1) % 3]].add(ix[t + k]) }
  for (let i = 0; i < n; i++) w[i] = S(1.04, 1.14, p[i * 3 + 1]) * S(1.38, 1.31, p[i * 3 + 1]) * S(.02, -.03, p[i * 3 + 2]) * (top.attributes.uv.getX(i) > .5 ? 0 : 1)
  for (let r = 0; r < 260; r++) { const q = p.slice(); for (let i = 0; i < n; i++) if (w[i] > 0) { const d = [0, 0, 0]; for (const j of nb[i]) for (let a = 0; a < 3; a++) d[a] += q[j * 3 + a] / nb[i].size; for (let a = 0; a < 3; a++) d[a] -= q[i * 3 + a]; const out = d[0] * N.getX(i) + d[1] * N.getY(i) + d[2] * N.getZ(i), k = w[i] * (out > 0 ? .9 : 0); for (let a = 0; a < 3; a++) p[i * 3 + a] += d[a] * k } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', P); G.setIndex(top.index); G.computeVertexNormals(); const M = G.attributes.normal; let c = M.array.slice(); for (let r = 0; r < 4; r++) { const q = c.slice(); for (let i = 0; i < n; i++) if (w[i] > 0) for (let a = 0; a < 3; a++) { let s = q[i * 3 + a]; for (const j of nb[i]) s += q[j * 3 + a]; c[i * 3 + a] = s / (nb[i].size + 1) } }
  const F = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = [0, 1, 2].map(a => N.getComponent(i, a) * (1 - w[i]) + c[i * 3 + a] * w[i]), l = Math.hypot(...v) || 1; F.set(v.map(x => x / l), i * 3) } top.setAttribute('normal', new THREE.BufferAttribute(F, 3))
  const Q = skirt.attributes.position, J = skirt.attributes.skinIndex, W = skirt.attributes.skinWeight, TJ = top.attributes.skinIndex, TW = top.attributes.skinWeight, ji = new Uint8Array(Q.count * 4), jw = new Float32Array(Q.count * 4)
  for (let i = 0; i < Q.count; i++) {
    const y = Q.getY(i), k = S(.86, .95, y), m = new Map(); for (let q = 0; q < 4; q++) m.set(J.getComponent(i, q), (m.get(J.getComponent(i, q)) || 0) + W.getComponent(i, q) * (1 - k))
    if (k > 0) { let b = 0, bd = 9; for (let j = 0; j < n; j++) { const d = (p[j * 3] - Q.getX(i)) ** 2 + (p[j * 3 + 1] - y) ** 2 + (p[j * 3 + 2] - Q.getZ(i)) ** 2; if (d < bd) { bd = d; b = j } } for (let q = 0; q < 4; q++) m.set(TJ.getComponent(b, q), (m.get(TJ.getComponent(b, q)) || 0) + TW.getComponent(b, q) * k) }
    const L = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((a, e) => a + e[1], 0); L.forEach(([j, v], q) => { ji[i * 4 + q] = j; jw[i * 4 + q] = v / s })
  }
  skirt.setAttribute('skinIndex', new THREE.BufferAttribute(ji, 4)); skirt.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4))
}
/** Collars and hems run in even curves: each turned edge is ironed along its own length. */
function trimmed(g) {
  const p = g.attributes.position.array, U = g.attributes.uv, n = U.count, ix = g.index.array, nb = Array.from({ length: n }, () => new Set()), k = i => Math.round(U.getX(i)), rim = new Uint8Array(n)
  for (let t = 0; t < ix.length; t += 3) for (let q = 0; q < 3; q++) { const a = ix[t + q], b = ix[t + (q + 1) % 3]; if (k(a) !== k(b)) rim[k(a) ? b : a] = 1; if (k(a) === k(b)) { nb[a].add(b); nb[b].add(a) } }
  const mine = i => k(i) ? 1 : rim[i] ? 2 : 0; for (let r = 0; r < 24; r++) { const f = r % 2 ? -.53 : .5, s = p.slice(); for (let i = 0; i < n; i++) { const m = mine(i); if (!m) continue; let c = 0, v = [0, 0, 0]; for (const j of nb[i]) if (mine(j) === m) { c++; for (let a = 0; a < 3; a++) v[a] += s[j * 3 + a] } if (c > 1) for (let a = 0; a < 3; a++) p[i * 3 + a] += (v[a] / c - s[i * 3 + a]) * f } }
}
/** An athlete's arms: fuller from the shoulder down, fullest at the biceps and just below the elbow, and back to their own size at the wrist, where the hand and its band begin. */
function strong(g, k) {
  const p = g.attributes.position.array, { sh, el, wr } = RIG, S = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, on = (q, a, b) => { const d = b.map((v, i) => v - a[i]), t = d.reduce((s, v, i) => s + v * (q[i] - a[i]), 0) / d.reduce((s, v) => s + v * v, 0), c = Math.min(1, Math.max(0, t)); return { t, c: a.map((v, i) => v + d[i] * c) } }
  for (let i = 0; i < p.length; i += 3) {
    const m = Math.sign(p[i]) || 1, q = [p[i] * m, p[i + 1], p[i + 2]]; if (q[0] < .23 || q[1] < 1.05) continue
    const u = on(q, sh, el), f = on(q, el, wr), dist = c => Math.hypot(...c.map((v, j) => q[j] - v)), up = dist(u.c) <= dist(f.c), c = up ? u.c : f.c, a = up ? .75 * S(.1, .6, u.t) + .25 * S(.35, .6, u.t) * S(.95, .65, u.t) : f.t > 1 ? 0 : (.75 + .25 * S(0, .2, f.t) * S(.55, .25, f.t)) * S(1, .55, f.t)
    for (let j = 0; j < 3; j++) p[i + j] += (q[j] - c[j]) * k * a * (j ? 1 : m)
  }
}
const HERS = { body: 'bodyF', shirt: 'shirtF', shorts: 'skirt', briefs: 'briefs' }
function unpack(buf, women) {
  const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n
  for (const [key, m] of Object.entries(H.meshes)) {
    const name = women ? HERS[key] || key.replace(/\d$/, d => +d + 5) : key
    const g = new THREE.BufferGeometry(), q = new Uint16Array(buf, o + m.pos[0], m.pos[1]), p = new Float32Array(q.length)
    for (let i = 0; i < q.length; i++) p[i] = m.lo[i % 3] + q[i] / 65535 * m.span[i % 3]
    const ix = new Uint16Array(buf, o + m.idx[0], m.idx[1])
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int16Array(buf, o + m.nor[0], m.nor[1]), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, o + m.uv[0], m.uv[1]), 2))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, o + m.ji[0], m.ji[1]), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, o + m.jw[0], m.jw[1]), 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1))
    g.setAttribute('sky', m.ao ? new THREE.BufferAttribute(new Uint8Array(buf, o + m.ao[0], m.ao[1]), 1, true) : new THREE.BufferAttribute(new Float32Array(m.n).fill(1), 1))
    if (name === 'shoes0') { // the shoe turns with the foot, the sock with the shin
      const I = g.attributes.skinIndex, W = g.attributes.skinWeight, side = s => [BONES.indexOf('foot' + s), BONES.indexOf('sh' + s)], R = side('R'), L = side('L'), ji = new Uint8Array(I.count * 4), jw = new Float32Array(I.count * 4)
      for (let i = 0; i < I.count; i++) { const [f, s] = p[i * 3] > 0 ? R : L; let k = Math.min(1, Math.max(0, (p[i * 3 + 1] - m.lo[1] - .095) / .07)); k = k * k * (3 - 2 * k); ji.set([f, s, 0, 0], i * 4); jw.set([1 - k, k, 0, 0], i * 4) }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(jw, 4))
    }
    if (name === 'body' || name === 'shirt') strong(g, .2); if (name === 'bodyF') strong(g, .08) // the sleeve grows with the arm inside it, or the skin comes through
    if (name === 'shirt' || name === 'shirtF' || name === 'shorts') trimmed(g)
    if (name === 'shirt') hemmed(g); if (name === 'shorts') { const N = g.attributes.normal; for (let i = 0; i < m.n; i++) { let k = Math.min(1, Math.max(0, (p[i * 3 + 1] - .85) / .05)); k = k * k * (3 - 2 * k) * .013; for (let a = 0; a < 3; a++) p[i * 3 + a] -= k * N.getComponent(i, a) } } // the waistband sits under the shirt
    people.geo[name] = g
  }
  for (let i = women ? 5 : 0; i < (women ? 9 : 5); i++) { const b = people.geo['eyes' + i]; b.computeBoundingBox(); people.eyes[i] = b.boundingBox.getCenter(new THREE.Vector3()).setZ(b.boundingBox.min.z) }
  if (women) { fitted(people.geo.shirtF, people.geo.skirt); return } const s = people.geo.shoes0; s.computeBoundingBox(); people.ankle = .0754 - s.boundingBox.min.y
}
