import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'
import { SLAMS } from '../src/slams.js'
import { actor } from './harness.js'
const start = first => {
  const no = () => {}, q = [], sound = new Proxy({}, { get: (_, k) => k === 'say' ? (t, l, f) => { if (f) q.push(f) } : no }), hooks = new Proxy({}, { get: () => no })
  const skips = [0, 0], A = [actor(1), actor(-1)]; A.forEach((a, i) => a.skip = () => skips[i]++)
  const g = new Game({ slam: SLAMS[1], me: A[0], opp: A[1], names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: 'easy', mode: 'short', sound, hooks, camera: true, first })
  g.toss = () => {} // hold the moment before the serve for as long as needed
  let n = 3; const step = side => { if (side !== undefined) g.side = side + ((n = n * 16807 % 2147483647) / 2147483647 - .5) * .02; for (const f of q.splice(0)) f(); g.A.forEach(a => a.update(1 / 60)); g.update(1 / 60) }
  for (let i = 0; i < 60 * 14; i++) step(0); return { g, step, skips }
}
test('waiting for a serve, the player goes where you go, smoothly, and comes back', () => {
  const { g, step } = start(1), a = g.A[0]; assert.equal(g.phase, 'await'); const x0 = g.spots[0].x
  let side = 0, was = a.vx, top = 0, late = null
  for (let i = 0; i < 120; i++) { side = Math.min(.5, i / 60); step(side); top = Math.max(top, Math.abs(a.vx - was) * 60); was = a.vx; if (late === null && a.x - x0 > .45) late = i / 60 }
  assert.ok(a.x - x0 > .7 && a.x - x0 < 1.1, 'followed ' + (a.x - x0).toFixed(2)); assert.ok(late < .65, 'started late: ' + late); assert.ok(top < 14, 'jerky: ' + top.toFixed(1))
  for (let i = 0; i < 150; i++) step(-.4); assert.ok(a.x - x0 < -.5, 'and to the other side'); assert.ok(Math.abs(a.z - g.spots[0].z) < .1)
})
test('nobody stands still: with no movement from you, both sway from side to side with small hops', () => {
  const { g, step, skips } = start(1), xs = []; for (let i = 0; i < 600; i++) { step(0); xs.push(g.A[0].x) }
  const w = Math.max(...xs) - Math.min(...xs); assert.ok(w > .2 && w < .5, 'moved ' + w.toFixed(2)); assert.ok(skips[0] >= 6)
  const s = start(0); for (let i = 0; i < 600; i++) s.step(0); assert.ok(s.skips[1] >= 6, 'the other player too'); assert.equal(s.skips[0], 0, 'not while bouncing the ball to serve')
})
test('serving, you can move along the line but never across the centre mark', () => {
  for (const to of [-2, 2]) { const { g, step } = start(0), sg = Math.sign(g.spots[0].x); assert.equal(g.phase, 'await'); for (let i = 0; i < 200; i++) step(to); assert.ok(g.A[0].x * sg > .1 && g.A[0].x * sg < 3.9, String(g.A[0].x)) }
})
