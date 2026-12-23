import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { play } from './harness.js'
import { SLAMS } from '../src/slams.js'
const load = f => { const raw = gunzipSync(fs.readFileSync(new URL('../public/people/' + f, import.meta.url))), n = raw.readUInt32LE(0); return { H: JSON.parse(raw.subarray(4, 4 + n)), b: raw.subarray(4 + n) } }
const { H, b } = load('women.dat')

test('the women share the men\'s joints, so every stroke fits them', () => {
  assert.deepEqual(H.bones, load('people.dat').H.bones)
  for (const k of ['body', 'shirt', 'shorts', 'briefs']) assert.ok(H.meshes[k].n > 1000, k)
  for (let i = 0; i < 4; i++) for (const k of ['head', 'eyes', 'brow', 'lash', 'hair_ponytail', 'hair_braid', 'hair_bob', 'hair_short']) assert.ok(H.meshes[k + i], k + i)
})
test('the top has two whole straps: a neckline, two armholes and a hem', () => {
  const m = H.meshes.shirt, p = [], w = [], seen = new Map(), edge = new Map(), nb = new Map()
  for (let i = 0; i < m.n; i++) { p.push([0, 1, 2].map(d => b.readUInt16LE(m.pos[0] + i * 6 + d * 2) / 65535 * m.span[d] + m.lo[d])); const k = p[i].map(v => v.toFixed(4)).join(); if (!seen.has(k)) seen.set(k, i); w.push(seen.get(k)) }
  for (let i = 0; i < m.idx[1]; i += 3) { const t = [0, 1, 2].map(d => w[b.readUInt16LE(m.idx[0] + (i + d) * 2)]); for (let d = 0; d < 3; d++) { const k = [t[d], t[(d + 1) % 3]].sort((x, y) => x - y).join(); edge.set(k, (edge.get(k) || 0) + 1) } }
  for (const [k, c] of edge) if (c === 1) { const [x, y] = k.split(',').map(Number); nb.set(x, [...nb.get(x) || [], y]); nb.set(y, [...nb.get(y) || [], x]) }
  const left = new Set(nb.keys()); let rings = 0
  while (left.size) { const st = [left.values().next().value]; left.delete(st[0]); let n = 1; while (st.length) for (const v of nb.get(st.pop())) if (left.delete(v)) { st.push(v); n++ } if (n > 20) rings++ }
  assert.equal(rings, 4)
})
test('a shorter player still finishes a match, serving at her own height', () => {
  const g = play(SLAMS[1], 'normal', .1, 'short', .955); assert.notEqual(g.done, null); assert.ok(g.faults / g.serves < .5, `${g.faults} of ${g.serves}`)
})
