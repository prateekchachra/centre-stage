import test from 'node:test'
import assert from 'node:assert/strict'
import { Practice } from '../src/practice.js'
import { SLAMS } from '../src/slams.js'
import { actor } from './harness.js'
/** Someone in front of a camera: they swing when the ball they can see arrives, and the game hears of it `lag` later. */
export function train({ slam = SLAMS[1], drill = 'fh', pace = 1, lag = .09, known = true, habit = 0, jitter = 0, balls = 30, level = 'easy', learn = true, m = 1, camera = true }) {
  const no = () => {}, sound = new Proxy({}, { get: (_, k) => k === 'point' ? () => .5 : no }), ends = [], ms = []
  const hooks = new Proxy({}, { get: (_, k) => k === 'drill' ? e => { if (e.kind === 'end') ends.push(e.why); if (e.kind === 'swing') ms.push(e.ms) } : no })
  const g = new Practice({ slam, me: Object.assign(actor(1), { m }), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level, mode: 'short', sound, hooks, camera, drill, pace, learn })
  let due = null, hit = null, jump = 0, was = null; if (known) g.lag = lag
  for (let i = 0; i < 60 * 60 * 9 && ends.length < balls; i++) {
    const dt = 1 / 60; g.A.forEach(a => { a.update(dt) }); g.update(dt)
    const v = g.view, on = g.phase === 'rally' && g.last === 1; if (on && was && was.h === g.hitT) jump = Math.max(jump, Math.hypot(v.x - was.x, v.y - was.y, v.z - was.z) / dt); was = on ? { x: v.x, y: v.y, z: v.z, h: g.hitT } : null
    const p = g.plan[0]
    if (g.phase === 'await') g.raise()
    if (g.phase === 'toss' && hit !== g.tossAt + ends.length && g.tossT > g.tossAt - .01) { hit = g.tossAt + ends.length; due = { t: g.t + (camera ? lag : 0), type: 'serve' } }
    if (on && p && hit !== g.hitT && g.t >= p.t - g.early - .06 - habit) { hit = g.hitT; due = { t: g.t + (camera ? lag : 0) + (Math.random() + Math.random() - 1) * jitter, type: p.side } }
    if (due && g.t >= due.t) { g.swing({ type: due.type, shot: 'drive', power: .45, prep: 1, hands: .1, aim: camera ? 0 : null }); due = null }
  }
  return { ends, ms, g, jump, rate: ends.filter(e => e === 'in').length / ends.length }
}
test('a slow camera no longer turns a well timed swing into a miss', () => {
  for (const lag of [.06, .12, .2, .28]) { const r = train({ lag, pace: 3 }); assert.ok(r.rate > .85, `lag ${lag}: ${r.rate} ${r.ends}`); assert.ok(r.ms.every(v => Math.abs(v) <= 60), `lag ${lag}: ${r.ms}`) }
})
test('training learns a delay nobody measured, and a habit of swinging late', () => {
  for (const [lag, habit] of [[.2, 0], [.09, -.1], [.09, .12]]) { const r = train({ lag, habit, known: false, pace: 1 }), late = r.ms.slice(-12); assert.ok(late.every(v => Math.abs(v) <= 60), `${lag} ${habit}: ${r.ms}`); assert.ok(r.rate > .7, `${lag} ${habit}: ${r.rate}`) }
})
test('every feed suits its stroke, on every court, at every pace, either hand', () => {
  for (const slam of SLAMS) for (const drill of ['fh', 'bh']) for (const pace of [0, 2, 4]) for (const m of [1, -1]) {
    const r = train({ slam, drill, pace, m, balls: 8 }); assert.ok(r.rate >= .75, `${slam.id} ${drill} pace ${pace} m ${m}: ${r.ends}`)
  }
})
test('early reads early and late reads late', () => {
  const E = train({ habit: .1, learn: false, balls: 8 }), L = train({ habit: -.1, learn: false, balls: 8 })
  assert.ok(E.ms.every(v => v > 60 && v < 150), `${E.ms}`); assert.ok(L.ms.every(v => v < -60 && v > -150), `${L.ms}`)
})
test('the pace grows with you and backs off again', () => {
  const up = train({ pace: 'auto', balls: 14 }); assert.ok(up.g.gear >= 3, `gear ${up.g.gear}`)
  up.g.gear = 3; up.g.run = 0; for (let i = 0; i < 3; i++) { up.g.phase = 'rally'; up.g.last = 1; up.g.finish(1, 'winner') } assert.equal(up.g.gear, 2)
})
test('serves can be practised, mouse works too', () => {
  const s = train({ drill: 'serve', balls: 8 }); assert.equal(s.ends.length, 8); assert.ok(s.ms.every(v => Math.abs(v) <= 60), `${s.ms}`); assert.ok(s.rate > .5, `${s.ends}`)
  const m = train({ camera: false, drill: 'both', balls: 12 }); assert.ok(m.rate > .75, `${m.ends}`)
})
