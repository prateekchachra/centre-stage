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
