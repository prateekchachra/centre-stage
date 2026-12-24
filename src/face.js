// A smile, taken from MakeHuman's own expression shapes and laid on whichever head is worn.
import * as THREE from 'three'
import { SMILE, UV, METRE } from './smile.js'
const N = 512, near = new Map(); for (let i = 0; i < SMILE.length; i += 5) { const k = Math.floor(SMILE[i] / UV * N) * 1000 + Math.floor(SMILE[i + 1] / UV * N); near.has(k) ? near.get(k).push(i) : near.set(k, [i]) }
/** Where a point of the skin picture goes, in metres; nothing if it stays. */
export function pulled(u, v) {
  const a = Math.floor(u * N), b = Math.floor(v * N); let best = null, d = 1.5e-7
  for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const o of near.get(i * 1000 + j) || []) { const q = (SMILE[o] / UV - u) ** 2 + (SMILE[o + 1] / UV - v) ** 2; if (q < d) { d = q; best = o } }
  return best === null ? null : [SMILE[best + 2] / METRE, SMILE[best + 3] / METRE, SMILE[best + 4] / METRE]
}
/** Gives a head its smile as a shape the graphics card can blend in. */
export function smiling(g, flip = pickFlip(g)) {
  if (g.morphAttributes.position) return g
  const P = g.attributes.position, U = g.attributes.uv, n = P.count, D = new Float32Array(n * 3), seen = new Map(), key = i => `${P.getX(i).toFixed(5)},${P.getY(i).toFixed(5)},${P.getZ(i).toFixed(5)}`
  let hits = 0; for (let i = 0; i < n; i++) { const d = pulled(U.getX(i), flip ? 1 - U.getY(i) : U.getY(i)); if (d) { D.set(d, i * 3); hits++ } }
  // the bend of the skin changes with it
  const bend = off => { const acc = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = (o, i) => o.set(P.getX(i) + off * D[i * 3], P.getY(i) + off * D[i * 3 + 1], P.getZ(i) + off * D[i * 3 + 2]), ix = g.index; for (let t = 0; t < ix.count; t += 3) { const q = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)]; at(a, q[0]); at(b, q[1]).sub(a); at(c, q[2]).sub(a); b.cross(c); for (const i of q) { const k = seen.get(i) ?? seen.set(i, key(i)).get(i); (acc.get(k) || acc.set(k, new THREE.Vector3()).get(k)).add(b) } } acc.forEach(v => v.normalize()); return acc }
  const A = bend(0), B = bend(1), M = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = seen.get(i); if (k) M.set([B.get(k).x - A.get(k).x, B.get(k).y - A.get(k).y, B.get(k).z - A.get(k).z], i * 3) }
  g.morphAttributes.position = [new THREE.BufferAttribute(D, 3)]; g.morphAttributes.normal = [new THREE.BufferAttribute(M, 3)]; g.morphTargetsRelative = true; g.userData.smile = hits; return g
}
// whether this file counts the picture from the top or from the bottom
function pickFlip(g) { const U = g.attributes.uv; let a = 0, b = 0; for (let i = 0; i < U.count; i += 3) { if (pulled(U.getX(i), U.getY(i))) a++; if (pulled(U.getX(i), 1 - U.getY(i))) b++ } return b > a }
/** Lashes and the like go wherever the nearest skin goes. */
export function following(g, head) {
  if (g.morphAttributes.position) return g
  const P = g.attributes.position, H = head.attributes.position, S = head.morphAttributes.position[0].array, D = new Float32Array(P.count * 3), use = []; for (let i = 0; i < H.count; i++) if (S[i * 3] || S[i * 3 + 1] || S[i * 3 + 2]) use.push(i)
  for (let i = 0; i < P.count; i++) { let w = 0; const o = [0, 0, 0]; for (const j of use) { const q = 1 / (((P.getX(i) - H.getX(j)) ** 2 + (P.getY(i) - H.getY(j)) ** 2 + (P.getZ(i) - H.getZ(j)) ** 2) ** 1.5 + 1e-9); if (q > 1e5) { w += q; for (let k = 0; k < 3; k++) o[k] += q * S[j * 3 + k] } } if (w) D.set(o.map(v => v / w), i * 3) }
  g.morphAttributes.position = [new THREE.BufferAttribute(D, 3)]; g.morphTargetsRelative = true; return g
}
