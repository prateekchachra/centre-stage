import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { choose, thrown, Habits, LONG } from '../src/habits.js'
test('every pick has a length, the ball is only asked for by the server, and small points stay quiet', () => {
  let r = 5; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647; const seen = new Set()
  for (let i = 0; i < 600; i++) { const server = i % 2, size = (i % 11) / 10, c = choose(size, server, i % 3 ? 0 : 1, rnd); for (const k of [...c.now, ...c.then]) if (k) { assert.ok(LONG[k] > 0, k); seen.add(k) } assert.notEqual(c.then[1 - server], 'ball'); if (size <= .45) assert.deepEqual(c.now, [null, null]) }
  assert.deepEqual([...seen].sort(), Object.keys(LONG).sort())
})
test('a throw starts in one hand, stays above the ground and ends in the other', () => {
  const a = { x: 7, y: 1.4, z: 17 }, b = { x: 1, y: 1.2, z: 12 }
  for (const low of [true, false]) { assert.ok(thrown(a, b, .9, 0, low).distanceTo(a) < 1e-9); assert.ok(thrown(a, b, .9, 1, low).distanceTo(b) < 1e-9); let least = 9; for (let u = 0; u <= 1; u += .01) least = Math.min(least, thrown(a, b, .9, u, low).y); assert.ok(least > .03) }
})
test('habits stop the moment play starts, and leave nothing behind', () => {
  const mk = () => ({ s: 1, x: 0, z: 12, tw: 0, gait: { walk: 1 }, h: { pose: {}, root: new THREE.Object3D(), palmSpot: () => new THREE.Vector3(-.2, 1.2, -.4) } }), A = [mk(), mk()].map(a => { a.h.root.position.set(0, 0, 12); a.h.root.updateMatrixWorld(true); return a }), ball = new THREE.Object3D(), h = new Habits(A, () => ball)
  const kid = { at: new THREE.Vector3(7, 0, 17), stand(k) { this.k = k }, hand: () => new THREE.Vector3(6.8, 1.4, 16.6) }
  h.start(0, 'ball'); let caught = false; h.on.catch = () => { caught = true }; for (let i = 0; i < 120; i++) h.update(1 / 60, true, [kid]); assert.ok(ball.visible && caught); h.start(1, 'twirl'); h.update(1 / 60, true, [kid])
  h.update(1 / 60, false, [kid]); assert.deepEqual(h.act, [null, null]); assert.equal(ball.visible, false); assert.equal(A[0].gaze, null); assert.equal(kid.k, 0)
})
