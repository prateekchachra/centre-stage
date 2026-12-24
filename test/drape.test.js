import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { weave, Garment } from '../src/drape.js'
import { RIG } from '../src/rig.js'

const V = a => new THREE.Vector3(...a), sh = V(RIG.sh), A = V(RIG.el).sub(sh)
const armOf = (x, y, z) => ((Math.abs(x) - sh.x) * A.x + (y - sh.y) * A.y + (z - sh.z) * A.z) / A.lengthSq()
function garments(file, list) {
  const b = gunzipSync(readFileSync(new URL(`../public/people/${file}.dat`, import.meta.url))), n = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + n)), o = 4 + n
  const arr = (T, [s, c]) => new T(b.buffer.slice(b.byteOffset + o + s, b.byteOffset + o + s + c * T.BYTES_PER_ELEMENT))
  const pos = m => Float32Array.from(arr(Uint16Array, m.pos), (v, i) => m.lo[i % 3] + v / 65535 * m.span[i % 3])
  return Object.entries(list).map(([k, kind]) => {
    const m = H.meshes[k], g = new THREE.BufferGeometry(), set = (name, a, s, z) => g.setAttribute(name, new THREE.BufferAttribute(a, s, z))
    set('position', pos(m), 3); set('normal', arr(Int16Array, m.nor), 3, true); set('uv', arr(Float32Array, m.uv), 2); set('skinIndex', arr(Uint8Array, m.ji), 4); set('skinWeight', arr(Uint8Array, m.jw), 4, true)
    g.setIndex(new THREE.BufferAttribute(arr(Uint16Array, m.idx), 1))
    return { kind, bones: H.bones.length, net: weave(g, kind, pos(H.meshes.body), armOf) }
  })
}
const I = new THREE.Matrix4()
/** Every bone moved by the same turn (about y) and shift: a body that runs and turns as one. */
const body = (n, a = 0, x = 0, y = 0, z = 0) => { const B = new Float32Array(n * 12), m = new THREE.Matrix4().makeRotationY(a).setPosition(x, y, z).elements; for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) B[i * 12 + c * 3 + r] = m[c * 4 + r]; return B }
const off = G => { let far = 0; for (let i = 0; i < G.x.length; i += 3) { const d = Math.hypot(G.x[i] - G.s[i], G.x[i + 1] - G.s[i + 1], G.x[i + 2] - G.s[i + 2]); if (!(d <= far)) far = d } return far }
const stretch = (G, net) => { let s = 0; net.Le.forEach((l, j) => { const a = net.E[j * 2] * 3, c = net.E[j * 2 + 1] * 3, q = Math.hypot(G.x[a] - G.x[c], G.x[a + 1] - G.x[c + 1], G.x[a + 2] - G.x[c + 2]) / l; if (!(q <= s)) s = q }); return s }

for (const { kind, bones, net } of [...garments('people', { shirt: 'shirt', shorts: 'shorts' }), ...garments('women', { shorts: 'skirt' })]) for (const sub of [5, 3]) {
  test(`${kind} hangs still on a still body (${sub} small steps a frame)`, () => {
    const G = new Garment(net), B = body(bones); for (let i = 0; i < 180; i++) G.step(1 / 60, B, I, I, 0, sub)
    let worst = 0; for (let f = 0; f < 30; f++) { const a = G.x.slice(); G.step(1 / 60, B, I, I, 0, sub); for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(G.x[i] - a[i])) }
    assert.ok(worst < 5e-4, `moves ${(worst * 1000).toFixed(2)} mm a frame while standing still`); assert.ok(stretch(G, net) < 1.35, `stretch ${stretch(G, net)}`)
  })
  test(`${kind} trails a running, turning, jumping body and stays on it (${sub})`, () => {
    const G = new Garment(net); G.step(1 / 60, body(bones), I, I, 0, sub); let moved = 0; const rest = off(G)
    for (let f = 0; f < 240; f++) { const t = f / 60; G.step(1 / 60, body(bones, Math.sin(t * 5) * .9, Math.sin(t * 3) * 1.6, Math.max(0, Math.sin(t * 6)) * .5, -t * 1.5), I, I, 0, sub); const d = off(G); assert.ok(d < .2, `cloth ${d} m off the body at frame ${f}`); moved = Math.max(moved, Math.abs(d - rest)) }
    assert.ok(moved > .003, 'cloth never moved')
  })
  test(`${kind} survives a cut to the other end of the court (${sub})`, () => { const G = new Garment(net); G.step(1 / 60, body(bones), I, I, 0, sub); G.step(1 / 60, body(bones, Math.PI, 3, 0, -24), I, I, 0, sub); const d = off(G); assert.ok(d < .2, `${d}`) })
}
