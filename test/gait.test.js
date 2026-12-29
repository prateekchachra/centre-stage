import test from 'node:test'
import assert from 'node:assert/strict'
import { Gait, Mover } from '../src/gait.js'
const dt = 1 / 60
const body = () => Object.assign(new Mover(), { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7 })
function run(go, sec) {
  const m = body(), g = new Gait(), r = { slip: 0, reach: 0, peak: 0, steps: 0, air: 0, foot: 0, hipJump: 0, n: 0 }; go(m); let hip = null
  for (let i = 0; i < sec / dt; i++) {
    const was = {}; for (const n of 'RL') was[n] = { ...g.f[n] }
    const left = m.travel(dt); g.step(dt, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, left, walk: m.stroll > 0 }); r.n++
    for (const n of 'RL') { const a = was[n], b = g.f[n], d = Math.hypot(a.x - b.x, a.z - b.z); if (!a.sw && !b.sw) { r.slip = Math.max(r.slip, d); r.reach = Math.max(r.reach, Math.hypot(b.x - m.x, b.z - m.z)) } else r.foot = Math.max(r.foot, d / dt); if (a.sw && !b.sw) r.steps++ }
    if (g.f.R.sw && g.f.L.sw) r.air++; r.peak = Math.max(r.peak, Math.hypot(m.vx, m.vz)); if (hip !== null) r.hipJump = Math.max(r.hipJump, Math.abs(g.hipY - hip)); hip = g.hipY
  }
  return { ...r, left: Math.hypot(m.tx - m.x, m.tz - m.z), turn: g.turn.x, ends: [g.f.R.x - m.x, g.f.L.x - m.x] }
}
for (const [name, go, sec] of [['shuffle', m => m.go(1.6, 0, .9), 1.6], ['sprint wide', m => m.go(5, .5, 1.05), 2], ['sprint in', m => m.go(-1, -7, 1.4), 2.4], ['walk back', m => m.walk(3, 6), 8], ['recover', m => m.go(-3, 1), 2.5]]) test(`feet stay planted: ${name}`, () => {
  const r = run(go, sec); console.log(name, JSON.stringify(r, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v))
  assert.ok(r.slip < 1e-6, 'a planted shoe moved'); assert.ok(r.left < .2, 'did not arrive'); assert.ok(r.reach < .85, 'leg overstretched'); assert.ok(r.hipJump < .032, 'hips jolt'); assert.ok(Math.abs(r.turn) < .15, 'ends facing the net'); assert.ok(r.ends[0] > .05 && r.ends[1] < -.05, 'feet apart at rest')
})
test('walking pace and stride are human', () => {
  const r = run(m => m.walk(0, 6), 6); assert.ok(r.peak > 1.05 && r.peak < 2.05); assert.equal(r.air, 0); const stride = 6 / r.steps; assert.ok(stride > .5 && stride < .95, 'stride ' + stride)
})
test('the split step is low, quick and joins up without a jolt', async () => {
  const { hopLift, hopSink, LAND } = await import('../src/gait.js'), y = t => hopLift(t) - hopSink(t), d = 1e-4
  let top = 0, low = 0; for (let t = 0; t < 1; t += .002) { top = Math.max(top, hopLift(t)); low = Math.max(low, hopSink(t)) }
  assert.ok(top > .03 && top < .06, 'height ' + top); assert.ok(low > .04 && low < .08, 'give ' + low); assert.ok(hopSink(LAND + .8) < .012)
  for (const t of [.1, LAND]) assert.ok(Math.abs((y(t + d) - y(t)) / d - (y(t) - y(t - d)) / d) < .1, 'speed jumps at ' + t)
})
test('waiting feet keep stepping, one shoe always down, and never drift', () => {
  const g = new Gait(); let steps = 0, air = 0, slip = 0, far = 0
  for (let i = 0; i < 480; i++) { const p = { R: { ...g.f.R }, L: { ...g.f.L } }; g.step(dt, { x: 0, z: 0, vx: 0, vz: 0, left: 0, busy: true }); for (const n of 'RL') { const a = p[n], b = g.f[n]; if (!a.sw && b.sw) steps++; if (!a.sw && !b.sw) slip = Math.max(slip, Math.hypot(a.x - b.x, a.z - b.z)); far = Math.max(far, Math.abs(b.x)) } if (g.f.R.sw && g.f.L.sw) air++ }
  assert.ok(steps > 14 && steps < 32, 'steps ' + steps); assert.equal(air, 0); assert.ok(slip < 1e-6); assert.ok(far < .32 && g.f.R.x > .1 && g.f.L.x < -.1)
})
test('recovering sideways, the feet never meet or cross', () => {
  const m = body(), g = new Gait(); m.go(-1.6, 0); let gap = 9
  for (let i = 0; i < 110; i++) { const left = m.travel(dt); g.step(dt, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, left, back: true }); gap = Math.min(gap, g.f.R.x - g.f.L.x) }
  assert.ok(gap > .1, 'gap ' + gap)
})
test('after a slide the shoe steps on from where it stopped', () => {
  const m = body(), g = new Gait(); m.go(3, 0, .9); let jump = 0; const plan = { t: -.6, R: [[-.6, -.3, 3.9, -.1, 1.2, .05, [.7, 0]]], L: [] }
  for (let i = 0; i < 130; i++) { const p = { ...g.f.R }; if (i === 54) m.go(1, 0); plan.t += dt; const left = m.travel(dt); g.step(dt, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, left, plan: plan.t < 1.05 ? plan : null, back: m.by == null }); if (!p.sw && !g.f.R.sw) jump = Math.max(jump, Math.hypot(p.x - g.f.R.x, p.z - g.f.R.z)) }
  assert.ok(jump < .15, 'shoe jumped ' + jump)
})
