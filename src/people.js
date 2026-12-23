// Loads the Blender-built people (public/people): one athlete, five heads, hair, kit and shoes; and, when asked for, the women: heads 5 to 8 with their own body and kit.
import * as THREE from 'three'
import { BONES } from './rig.js'
export const people = { ready: false, geo: {}, tex: {}, ankle: .083, eyeAt: i => people.eyes[i], eyes: [] }
const DIR = 'people/'
let job
export const loadPeople = (progress = () => {}) => job ??= (async () => {
  const names = ['skin0', 'skin1', 'skin2', 'skin3', 'skin4', 'hair_short', 'hair_crop', 'hair_curly', 'hair_long', 'hair_ponytail', 'hair_bob', 'brow', 'lash', 'eye_brown', 'eye_blue', 'eye_green', 'shoe']
  let done = 0; const tick = () => progress(++done / (names.length + 1))
  const tex = names.map(n => texture(n).then(tick))
  unpack(await data('people.dat')); tick(); await Promise.all(tex); people.ready = true
})()
let hers
/** The women, fetched the first time they are wanted. */
export const loadWomen = () => hers ??= Promise.all([data('women.dat'), loadPeople(), ...['skin6', 'skin7', 'skin8', 'hair_braid'].map(texture)]).then(([buf]) => { people.tex.skin5 = people.tex.skin3; unpack(buf, true); people.women = true }).catch(e => { hers = null; throw e })
async function texture(n) {
  {
    const img = new Image(); img.src = DIR + n + '.webp'; await img.decode()
    const t = new THREE.Texture(img); t.colorSpace = /^(skin|eye|brow|lash)/.test(n) ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true
    if (n.startsWith('skin')) { // average tone, so any chosen skin colour can be reached by a tint
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data, m = new THREE.Color(0, 0, 0), q = new THREE.Color(); let k = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] > 30) { m.add(q.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace)); k++ }
      t.userData.mean = m.multiplyScalar(1 / k)
    }
    people.tex[n] = t
  }
}
async function data(file) {
  const r = await fetch(DIR + file); if (!r.ok) throw new Error('The players could not be loaded.')
  let buf = await r.arrayBuffer(); const h = new Uint8Array(buf, 0, 2)
  if (h[0] === 31 && h[1] === 139) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return buf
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
    people.geo[name] = g
  }
  for (let i = women ? 5 : 0; i < (women ? 9 : 5); i++) { const b = people.geo['eyes' + i]; b.computeBoundingBox(); people.eyes[i] = b.boundingBox.getCenter(new THREE.Vector3()).setZ(b.boundingBox.min.z) }
  if (women) return; const s = people.geo.shoes0; s.computeBoundingBox(); people.ankle = .0754 - s.boundingBox.min.y
}
