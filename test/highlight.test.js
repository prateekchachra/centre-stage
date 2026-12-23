import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Recorder, Highlight } from '../src/highlight.js'
const actor = () => { const root = new THREE.Group(), group = new THREE.Group(), b = new THREE.Bone(), racquet = new THREE.Group(); group.add(root); root.add(b, racquet); return { group, x: 0, z: 0, gait: { f: { R: { x: 0, y: 0, z: 0 }, L: { x: 0, y: 0, z: 0 } } }, h: { root, racquet }, b } }
const film = secs => { const A = [actor(), actor()], r = new Recorder(A); for (let i = 0; i <= secs * 60; i++) { const t = i / 60; A[0].x = A[0].group.position.x = t; A[0].z = 12; A[0].b.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * .3); r.take(t, { x: t, y: Math.abs(Math.cos((t - 2) * Math.PI / 1.6)) + .03, z: 12 - (t - 2) * 25 }) } return [A, r] }
test('a recording gives back the pose of any moment', () => {
  const [A, r] = film(4), b = r.show(2.508); assert.ok(Math.abs(A[0].group.position.x - 2.508) < 1e-3); assert.ok(Math.abs(b[0] - 2.508) < 1e-6)
  assert.ok(Math.abs(2 * Math.acos(A[0].b.quaternion.w) - 2.508 * .3) < 1e-3)
})
test('it keeps only the last few seconds', () => { const [, r] = film(20); assert.ok(r.size <= 520); assert.ok(r.at(0).t > 10 && r.at(r.size - 1).t > 19.9); for (let k = 1; k < r.size; k++) assert.ok(r.at(k).t > r.at(k - 1).t) })
test('a replay strikes once, cuts once, ends, and leaves the match as it was', () => {
  const [A, r] = film(4); let hit = 0, cut = 0; const h = new Highlight(r, { hit: 2, hooks: { strike: () => hit++, cut: () => cut++ } }), P = new THREE.Vector3(), L = new THREE.Vector3(); let n = 0
  while (!h.done && n++ < 1200) { h.step(1 / 60); h.camera(P, L); assert.ok([...P.toArray(), ...L.toArray()].every(Number.isFinite)); assert.ok(P.y > .3) }
  assert.equal(hit, 1); assert.equal(cut, 1); assert.ok(n > 150 && n < 540, `${n / 60} s`); assert.ok(Math.abs(A[0].x - 4) < 1e-6)
})
test('skipping also leaves the match as it was', () => { const [A, r] = film(4), h = new Highlight(r, { hit: 2 }); h.step(.1); h.stop(); assert.ok(h.done); assert.ok(Math.abs(A[0].x - 4) < 1e-6) })
