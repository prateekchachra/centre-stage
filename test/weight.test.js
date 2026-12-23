import test from 'node:test'
import assert from 'node:assert/strict'
import { Weight } from '../src/weight.js'
import { Mover } from '../src/gait.js'
const run = (sec, f, w = new Weight(), dt = 1 / 60) => { const log = []; for (let i = 0; i < sec / dt; i++) { const o = w.step(dt, { vx: 0, vz: 0, face: 0, yaw: 0, ...f(i * dt, w) }); log.push({ ...o, R: [...o.R], L: [...o.L] }) } return log }
const flat = o => [o.pitch, o.roll, o.twist, o.lean, o.tilt, o.dip, ...o.R, ...o.L]
test('a still body stays still', () => { for (const o of run(3, () => ({}))) for (const v of flat(o)) assert.equal(Math.abs(v), 0) })
test('stopping from a run rocks past upright once, then settles', () => {
  const m = Object.assign(new Mover(), { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7 }); m.go(4, 0, .9)
  const l = run(4, () => { m.travel(1 / 60); return { vx: m.vx, vz: m.vz } }), t = l.map(o => o.tilt + o.roll)
  assert.ok(Math.max(...t) > .03 && Math.min(...t) < -.03, 'leans both ways'); assert.ok(flat(l.at(-1)).every(v => Math.abs(v) < .003), 'settles')
})
test('landing gives in the knees, never lifts the body off its feet', () => { const w = new Weight(); w.land(1); const d = run(1.5, () => ({}), w).map(o => o.dip); assert.ok(Math.min(...d) < -.012 && Math.min(...d) > -.06, 'give ' + Math.min(...d)); assert.ok(Math.max(...d) <= .006); assert.ok(Math.abs(d.at(-1)) < .001) })
test('it stays within what a body can do, and joins up smoothly, at any frame rate', () => {
  for (const hz of [24, 60, 120]) { let p = null; for (const o of run(4, (t, w) => { if (t % .3 < 1 / hz) w.land(1.4, 1); if (t % .7 < 1 / hz) w.hit(1, 1); return { vx: 6 * Math.sin(t * 5), vz: 5 * Math.cos(t * 4), face: t, yaw: 1.4 * Math.sin(t * 9) } }, new Weight(), 1 / hz)) { for (const v of flat(o)) assert.ok(Number.isFinite(v) && Math.abs(v) < .42); if (p && hz === 60) flat(o).forEach((v, i) => assert.ok(Math.abs(v - p[i]) < .05, 'jump')); p = flat(o) } }
})
