import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Cloth, wind } from '../src/cloth.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), still = { x: 0, z: 0 }
const run = (sec, pos, w = still, c = new Cloth()) => { const log = []; for (let i = 0; i < sec * 60; i++) { c.step(1 / 60, () => pos(i / 60).clone(), (b, v) => v, w); log.push({ s: c.r[0].sw.clone(), x: [...c.r[0].x], q: [...c.r[1].x] }) } return log }
test('cloth hangs still on a still player with no wind', () => { const l = run(4, () => V(0, 1, 0)).at(-1); assert.ok(l.s.length() < .002); assert.ok(Math.max(...l.x.map(Math.abs)) < .003) })
test('wind lifts the side it blows toward and presses the other to the body', () => { const l = run(4, () => V(0, 1, 0), { x: 5, z: 0 }).at(-1); assert.ok(l.x[0] > .004, 'lee ' + l.x[0]); assert.ok(l.x[6] <= .003 && l.x[6] >= -.0061, 'windward ' + l.x[6]); assert.ok(l.s.x > .01) })
test('running trails the cloth behind and stopping swings it forward, then it settles', () => {
  const l = run(5, t => V(Math.min(t, 1.5) * 6, 1, 0)); assert.ok(l[80].s.x < -.012, 'trail ' + l[80].s.x); const after = Math.max(...l.slice(90, 125).map(q => q.s.x)); assert.ok(after > .01, 'swing ' + after); assert.ok(l.at(-1).s.length() < .003)
  let j = 0; for (let i = 100; i < l.length; i++) j = Math.max(j, l[i].s.distanceTo(l[i - 1].s)); assert.ok(j < .012, 'smooth ' + j)
})
test('cloth never leaves its limits, even through a violent stop', () => { for (const f of run(4, t => V(3 * Math.sin(t * 9), 1 + .3 * Math.abs(Math.sin(t * 5)), 2 * Math.cos(t * 7)), { x: 9, z: -7 })) for (const x of [...f.x, ...f.q]) assert.ok(Number.isFinite(x) && x >= -.0061 && x <= .0751) })
test('gusts come and go', () => { const g = []; for (let t = 0; t < 60; t += .1) g.push(Math.hypot(wind.step(t).x, wind.z)); assert.ok(Math.min(...g) < .4 && Math.max(...g) > 1.6) })
