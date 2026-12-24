import test from 'node:test'
import assert from 'node:assert/strict'
import { paceOf } from '../src/game.js'
import { Gait, Mover } from '../src/gait.js'
import { SLAMS } from '../src/slams.js'
import { camMatch } from './live.js'
const swings = (tempo, off, level) => { const kmh = [], miss = { on: [0, 0], off: [0, 0] }
  for (let seed = 1; seed <= 4; seed++) { const r = camMatch({ slam: SLAMS[seed % 4], seed, level, minutes: 5, tempo, off, mix: ['drive'], each: (g, now) => { if (now?.hit === 'drive' && !now.read && g.last === 0 && g.t - g.hitT > .19) { now.read = 1; kmh.push(g.lastKmh) } } })
    for (const t of r.tries) if (t.hit && t.want === 'drive' && t.ms !== undefined) { const b = Math.abs(t.ms) < 30 ? miss.on : Math.abs(t.ms) > 60 ? miss.off : null; if (b) { b[1]++; if (/out|net/i.test(String(t.out))) b[0]++ } } }
  kmh.sort((a, b) => a - b); return { mid: kmh[kmh.length >> 1], miss } }
test('a lazy swing floats, a full one flies', () => {
  for (let p = .15; p < 1; p += .05) assert.ok(paceOf(p + .05) >= paceOf(p))
  const slow = swings(.45, .04, 'easy').mid, full = swings(1.4, .04, 'easy').mid; console.log({ slow, full }); assert.ok(slow < 85, 'slow ' + slow); assert.ok(full > 145, 'full ' + full)
})
test('a hard swing has to be on time', () => {
  const { on, off } = swings(1.4, .07, 'hard').miss, soft = swings(.7, .07, 'hard').miss; console.log({ on, off, soft })
  assert.ok(off[1] >= 5 && off[0] / off[1] > .6, 'mistimed and still in'); assert.ok(on[0] / on[1] < .15, 'on time and still missed'); assert.ok(soft.off[0] / soft.off[1] < off[0] / off[1], 'a gentle swing is safer')
})
test('stepping sideways, the near foot goes first and the legs stay under the body', () => {
  const m = Object.assign(new Mover(), { x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7 }), g = new Gait(); g.f.R.x = .2; g.f.L.x = -.2; m.go(1.6, 0); let first = null, far = 0
  for (let i = 0; i < 110; i++) { const left = m.travel(1 / 60); g.step(1 / 60, { x: m.x, z: m.z, vx: m.vx, vz: m.vz, left, back: true }); first ??= g.f.R.sw ? 'R' : g.f.L.sw ? 'L' : null; for (const n of 'RL') if (!g.f[n].sw) far = Math.max(far, Math.abs(g.f[n].x - m.x)) }
  assert.equal(first, 'R'); assert.ok(far < .72, 'reach ' + far); assert.ok(Math.abs(m.x - 1.6) < .05)
})
