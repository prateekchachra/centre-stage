import test from 'node:test'
import assert from 'node:assert/strict'
import { Gait, Mover } from '../src/gait.js'
const dt = 1 / 60
test('a swing met on the run never leaves the body behind or ahead of its own feet', () => {
  for (const dist of [.4, 1.5, 3, 4.5]) for (const at of [.5, .8, 1]) {
    const m = Object.assign(new Mover(), { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7.5 }), g = new Gait(); g.place(0, 0); m.go(0, -dist, 1.05); let plan = null, worst = 0, both = 0
    for (let i = 0; i < 130; i++) { const t = i * dt; if (!plan && t >= at) plan = Math.hypot(m.vx, m.vz) > 1.8 ? { t: 0 } : { t: 0, R: [[-.6, -.3, .3, m.z - .1, 1.2]], L: [[-.4, -.14, -.2, m.z - .4, .8]] }; if (plan) plan.t = t - at - .06; if (Math.abs(t - 1.1) < dt / 2) m.go(m.x, m.z + m.vz * .16)
      const left = m.travel(dt); g.step(dt, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, left, plan: plan && plan.t < 1.05 ? plan : null }); worst = Math.max(worst, Math.hypot((g.f.R.x + g.f.L.x) / 2 - m.x, (g.f.R.z + g.f.L.z) / 2 - m.z)); if (g.f.R.sw && g.f.L.sw && plan && Math.abs(plan.t) < .45 && Math.hypot(m.vx, m.vz) < 2) both++ }
    assert.ok(worst < .62, `${dist} m, swing at ${at}: feet ${worst.toFixed(2)} m from under the body`); assert.ok(both < 8, `${both} frames off the ground`)
  }
})
const body = () => Object.assign(new Mover(), { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7.5 })
/** Set off one way, turn after `turn` frames: how far the middle of the feet ever gets from the body. */
const swerve = (first, then, turn, n, count) => { const m = body(), g = new Gait(); g.place(0, 0); first(m); let worst = 0; for (let i = 0; i < n; i++) { if (i === turn) then(m); const left = m.travel(dt); g.step(dt, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, left }); if (count(Math.hypot(m.vx, m.vz))) worst = Math.max(worst, Math.hypot((g.f.R.x + g.f.L.x) / 2 - m.x, (g.f.R.z + g.f.L.z) / 2 - m.z)) } return worst }
test('side steps that turn into a sprint keep both feet under the body', () => {
  for (let k = 0; k < 24; k++) { const w = swerve(m => m.go(k % 2 ? 1.5 : -1.5, 0, 1), m => m.go(m.x + (k % 3 - 1) * 2, -6.5, 1), 10 + k * 2, 120, v => v > 3); assert.ok(w < .43, `turning after ${10 + k * 2} frames: ${w.toFixed(2)} m`) }
})
test('changing sides opens with the foot on that side, never a lean', () => {
  for (let k = 0; k < 24; k++) { const d = k % 2 ? 1 : -1, w = swerve(m => m.go(d * 2, 0, 1.2), m => m.go(m.x - d * 2.5, 0, 1.5), 8 + k * 2, 150, v => v < 3); assert.ok(w < .45, `turning after ${8 + k * 2} frames: ${w.toFixed(2)} m`) }
})
