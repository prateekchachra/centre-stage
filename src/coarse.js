// A player on the far side of the net is a finger high on the screen. For them the same body is drawn with a tenth of the triangles: neighbouring points are drawn as one, and whatever has shrunk to nothing is left out.
import * as THREE from 'three'
const made = new WeakMap()
/** The same points, fewer triangles. cell: how far apart points may be and still count as one, in metres. */
export function coarse(g, cell = .022) {
  if (made.has(g)) return made.get(g)
  const P = g.attributes.position, I = g.index, n = I ? I.count : P.count; if (n < 9000 || g.isInstancedBufferGeometry || g.groups.length > 1) { made.set(g, g); return g }
  const first = new Map(), to = new Uint32Array(P.count); for (let i = 0; i < P.count; i++) { const k = Math.floor(P.getX(i) / cell) * 73856093 ^ Math.floor(P.getY(i) / cell) * 19349663 ^ Math.floor(P.getZ(i) / cell) * 83492791, f = first.get(k); if (f === undefined) { first.set(k, i); to[i] = i } else to[i] = f }
  const out = [], seen = new Set(); for (let t = 0; t < n; t += 3) { const [a, b, c] = [0, 1, 2].map(j => to[I ? I.getX(t + j) : t + j]); if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); out.push(a, b, c) }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.morphAttributes = g.morphAttributes; o.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1)); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox
  g.addEventListener('dispose', () => o.dispose()); made.set(g, o); return o
}
const full = new WeakMap()
/** Draw this body coarsely, or as it really is. */
export function distant(human, on) { for (const m of human.meshes) { if (on) { if (!full.has(m)) full.set(m, m.geometry); m.geometry = coarse(full.get(m)) } else if (full.has(m)) { m.geometry = full.get(m); full.delete(m) } } }
