import test from 'node:test'
import assert from 'node:assert/strict'
import { Mover } from '../src/gait.js'
const dt = 1 / 60, body = () => Object.assign(new Mover(), { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7.5 })
const ride = (go, sec) => { const m = body(); go(m); let top = 0, push = 0, jerk = 0, a0 = [0, 0]; for (let i = 0; i < sec / dt; i++) { const v = [m.vx, m.vz]; go.each?.(m, i * dt); m.travel(dt); const a = [(m.vx - v[0]) / dt, (m.vz - v[1]) / dt]; top = Math.max(top, Math.hypot(m.vx, m.vz)); push = Math.max(push, Math.hypot(...a)); jerk = Math.max(jerk, Math.hypot(a[0] - a0[0], a[1] - a0[1])); a0 = a } return { top, push, jerk, left: Math.hypot(m.tx - m.x, m.tz - m.z) } }
test('getting back to the middle is unhurried and smooth', () => { for (const d of [1, 2.5, 4]) { const r = ride(m => m.go(d, 0), 3.2); assert.ok(r.top < 3.4, `${d} m at ${r.top}`); assert.ok(r.push < 6.5 && r.jerk < 1.6, `${r.push} ${r.jerk}`); assert.ok(r.left < .12, `still ${r.left} to go`) } })
test('following you between points is a walk, even when you dart about', () => { const go = m => m.drift(1.7, 0); go.each = (m, t) => m.drift(t % 1.4 > .7 ? 1.7 : -1.7, 0); const r = ride(go, 6); assert.ok(r.top < 1.7, `${r.top}`); assert.ok(r.push < 5.5, `${r.push}`) })
test('with time to spare the player does not rush at the ball, and still gets there', () => { for (const [d, by] of [[1, 1.2], [2.5, 1.2], [4, 1.2]]) { const r = ride(m => m.go(d, 0, by), by); assert.ok(r.top < d / by * 1.7 + .5, `${r.top}`); assert.ok(r.left < .1, `${r.left}`) } })
