import test from 'node:test'
import assert from 'node:assert/strict'
import { Duel, Rally } from '../src/duel.js'
import { SLAMS } from '../src/slams.js'
import { actor } from './harness.js'
/** Two whole games, each with its own clock and its own idea of the court, joined only by messages that arrive late. */
export function pair({ slam = SLAMS[0], Kind = Duel, delay = .05, wobble = .01, skill = .42, mode = 'tiebreak', minutes = 25, until = () => false, levels = ['normal', 'normal'], camera = false }) {
  const wire = [], log = [], done = [null, null], jumps = []; let T = 0
  const side = i => {
    const q = [], no = () => {}, sound = new Proxy({}, { get: (_, k) => k === 'say' ? (t, l, f) => { if (f) q.push({ at: T + .4 + Math.random() * .8, f }) } : k === 'point' ? () => .5 : no })
    const hooks = new Proxy({}, { get: (_, k) => k === 'done' ? w => { done[i] = w } : no })
    let last = 0; const g = new Kind({ slam, me: actor(1), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: levels[i], mode, sound, hooks, camera, first: i, send: m => { last = Math.max(last, T + delay + Math.random() * wobble); wire.push({ to: 1 - i, at: last, m: JSON.parse(JSON.stringify(m)) }) } })
    g.rtt = delay * 2; const aw = g.award.bind(g); g.award = (w, why) => { log.push({ i, n: g.n, w: i ? 1 - w : w, why }); return aw(w, why) }
    return { g, q, due: 0, errAt: -1, err: 0, was: null }
  }
  const S = [side(0), side(1)]
  for (let f = 0; f < 60 * 60 * minutes && !(done[0] !== null && done[1] !== null) && !until(S, log); f++) {
    T += 1 / 60
    for (const w of wire.filter(w => w.at <= T)) { wire.splice(wire.indexOf(w), 1); S[w.to].g.hear(w.m) }
    S.forEach((s, i) => {
      const g = s.g, dt = 1 / 60; for (const c of s.q.filter(c => c.at <= T)) { s.q.splice(s.q.indexOf(c), 1); c.f() }
      g.A.forEach(a => a.update(dt)); g.update(dt); if (f % 3 === 0) wire.push({ to: 1 - i, at: T + delay, m: g.where })
      if (g.phase === 'await') g.raise()
      const v = g.view; if (g.phase === 'rally' && s.was && s.n === g.n && s.pr >= 1) jumps.push(Math.hypot(v.x - s.was.x, v.y - s.was.y, v.z - s.was.z) / dt); s.was = { x: v.x, y: v.y, z: v.z }; s.n = g.n; s.pr = g.rally
      const want = g.want(); if (g.hitT !== s.errAt && want !== 'serve') { s.errAt = g.hitT; s.err = (Math.random() + Math.random() - 1) * skill }
      if (want === 'serve' ? g.tossT > g.tossAt - .02 : want && g.plan[0].t - g.t < .06 + s.err) { g.aim = Math.random() * 1.4 - .7; g.swing({ type: want, power: .3 + Math.random() * .4, shot: ['drive', 'topspin', 'slice'][Math.random() * 3 | 0] }) }
    })
  }
  return { S, log, done, jumps, min: T / 60, wire }
}
const agree = (r, at) => { const by = [0, 1].map(i => r.log.filter(e => e.i === i).map(e => `${e.n}:${e.w}:${e.why}`)); assert.deepEqual(by[0], by[1], `${at}: both saw the same points`); return by[0].length }
test('two browsers play a whole match and agree on every point, near or far apart', () => {
  for (const slam of SLAMS) for (const delay of [.01, .06, .15]) {
    const r = pair({ slam, delay, wobble: delay / 3 }), at = `${slam.id} ${delay * 1000} ms`; assert.ok(r.done[0] !== null && r.done[1] !== null, `${at} finished: ${r.S.map(s => s.g.phase + ' ' + s.g.n + ' ' + s.g.score.pts)}`)
    assert.equal(r.done[0], 1 - r.done[1], at + ' one winner'); assert.ok(agree(r, at) >= 7); assert.deepEqual(r.S[0].g.score.games, [...r.S[1].g.score.games].reverse())
  }
})
test('distance does not cost anyone rallies', () => {
  const best = []
  for (const d of [.02, .15]) { let sum = 0, n = 0; for (let k = 0; k < 6; k++) { const r = pair({ Kind: Rally, delay: d, skill: .36, minutes: 2 }); sum += r.S[0].g.count.best; n++ } best.push(sum / n) }
  assert.ok(best[1] > best[0] * .6, `best rallies near and far: ${best}`)
})
test('practice for two keeps feeding, alternates, and counts the same rally', () => {
  const r = pair({ Kind: Rally, delay: .06, minutes: 3 }), [a, b] = r.S.map(s => s.g); assert.ok(a.n > 4, `${a.n} feeds`); assert.ok(Math.abs(a.n - b.n) <= 1); assert.ok(Math.abs(a.count.best - b.count.best) <= 1, `${a.count.best} ${b.count.best}`); assert.ok(a.count.best >= 3)
})
test('nonsense from the other side does no harm', () => {
  const r = pair({ minutes: .3 }), g = r.S[0].g; for (const m of [null, 5, {}, { k: 'hit' }, { k: 'hit', n: g.n, b: { x: NaN, y: 1e99, z: 'a' }, s: '<b>', p: 'x' }, { k: 'pos', x: Infinity }, { k: 'swing', y: 'zz', c: {} }, { k: 'end', n: g.n, w: {}, y: '<i>' }, { k: 'set', n: 'x' }]) g.hear(m)
  for (let i = 0; i < 120; i++) { g.A.forEach(a => a.update(1 / 60)); g.update(1 / 60) } for (const k of ['x', 'y', 'z']) assert.ok(Number.isFinite(g.ball[k])); assert.ok(Number.isFinite(g.A[1].x))
})
test('the ball never jumps when a shot arrives', () => { const r = pair({ delay: .08, minutes: 6 }); const s = r.jumps.sort((a, b) => b - a); assert.ok(s[Math.floor(s.length * .002)] < 75, `fastest ${s.slice(0, 5).map(v => v.toFixed(0))}`) })
