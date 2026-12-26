import test from 'node:test'
import assert from 'node:assert/strict'
import { Room, body } from '../src/room.js'
import { SLAMS } from '../src/slams.js'
import { actor } from './harness.js'
/** Two people on one screen, both games on the same two bodies. */
export function room({ slam = SLAMS[0], kind = 'match', skill = .42, mode = 'tiebreak', minutes = 25, camera = false, levels = ['normal', 'normal'], first }) {
  const q = [], no = () => {}, log = [], done = [null, null], said = [], apart = []; let T = 0
  const sound = new Proxy({}, { get: (_, k) => k === 'say' ? (t, l, f) => { said.push(t); if (f) q.push({ at: T + .4 + Math.random() * .8, f }) } : k === 'point' ? () => .5 : no })
  const hooks = [0, 1].map(i => new Proxy({}, { get: (_, k) => k === 'done' ? w => { done[i] = w } : no })), me = actor(1), opp = actor(-1)
  const r = new Room({ kind, slam, me, opp, names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], levels, mode, sound, hooks, camera, first })
  r.g.forEach((g, i) => { const aw = g.award.bind(g); g.award = (w, why) => { log.push({ i, n: g.n, w: i ? 1 - w : w, why }); return aw(w, why) } })
  const S = r.g.map(() => ({ at: -1, e: 0 }))
  for (let f = 0; f < 3600 * minutes && !(done[0] !== null && done[1] !== null); f++) {
    T += 1 / 60; for (const c of q.filter(c => c.at <= T)) { q.splice(q.indexOf(c), 1); c.f() }
    me.update(1 / 60); opp.update(1 / 60); r.update(1 / 60)
    const [a, b] = r.g; if (a.phase === 'rally' && b.phase === 'rally' && a.rally === b.rally) apart.push(Math.hypot(a.ball.x + b.ball.x, a.ball.y - b.ball.y, a.ball.z + b.ball.z))
    r.g.forEach((g, i) => {
      const s = S[i]; if (g.phase === 'await') g.raise(); const want = g.want(); if (g.hitT !== s.at && want !== 'serve') { s.at = g.hitT; s.e = (Math.random() + Math.random() - 1) * skill }
      if (want === 'serve' ? g.tossT > g.tossAt - .02 : want && g.plan[0].t - g.t < .06 + s.e) { g.aim = Math.random() * 1.4 - .7; g.swing({ type: want, power: .3 + Math.random() * .4, shot: ['drive', 'topspin', 'slice'][Math.random() * 3 | 0] }) }
    })
    assert.ok(me.z > -.5 && opp.z < .5, 'each stays at their own end')
  }
  return { r, log, done, said, apart, min: T / 60 }
}
test('two people on one screen play whole matches, and both halves agree on every point', () => {
  for (const slam of SLAMS) for (const first of [0, 1]) {
    const r = room({ slam, first }), at = `${slam.id} ${first}`; assert.ok(r.done[0] !== null && r.done[1] !== null, `${at} finished: ${r.r.g.map(g => g.phase + ' ' + g.n + ' ' + g.score.pts)}`); assert.equal(r.done[0], 1 - r.done[1], at)
    const by = [0, 1].map(i => r.log.filter(e => e.i === i).map(e => `${e.n}:${e.w}:${e.why}`)); assert.deepEqual(by[0], by[1], at); assert.ok(by[0].length >= 7); assert.deepEqual(r.r.g[0].score.games, [...r.r.g[1].score.games].reverse())
    assert.ok(r.apart.every(d => d < 1.6), `one ball: ${Math.max(...r.apart)}`); assert.ok(new Set(r.log.map(e => e.w)).size === 2, 'both win points')
  }
})
test('the umpire speaks once for both', () => { const r = room({ minutes: 3 }); for (let i = 1; i < r.said.length; i++) if (/^\d|love|fifteen/i.test(r.said[i])) assert.ok(r.said[i] !== r.said[i - 1] || !/all|won/.test(r.said[i]), r.said[i]); assert.equal(r.said.filter(t => /welcome/i.test(t)).length, 1) })
test('practice for two on one screen', () => { const r = room({ kind: 'rally', minutes: 3, skill: .36 }), [a, b] = r.r.g; assert.ok(a.n > 4); assert.equal(a.count.best, b.count.best); assert.ok(a.count.best >= 3) })
test('a body seen from the other end, and one that may only be watched', () => {
  const a = actor(-1); a.place(2, -12); const own = body(a, true, true), seen = body(a, false, false); assert.equal(own.x, -2); assert.equal(own.z, 12); assert.equal(own.s, 1); own.go(1, 11); assert.equal(a.tx, -1); assert.equal(a.tz, -11); seen.go(5, 5); seen.mood = 3; assert.equal(a.tx, -1); assert.equal(a.mood, 0); own.mood = .5; assert.equal(seen.mood, .5)
})
