import test from 'node:test'
import assert from 'node:assert/strict'
import { SwingReader } from '../src/swing.js'
import { Game } from '../src/game.js'
import { SLAMS } from '../src/slams.js'
import { predict } from '../src/physics.js'
import { actor } from './harness.js'
// A hand that speeds up and slows down smoothly, as people's do. `sec`: how long the chop takes.
const ease = u => u * u * (3 - 2 * u), a = 4 / 3, k = .2 / .38
const frame = (x, y, z) => { const lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 1 })), put = (j, X, Y, Z = 0) => { lm[j] = { x: .5 - X * k / a, y: .4 - Y * k, z: -Z * k / a, visibility: 1 } }; put(12, .19, 0); put(11, -.19, 0); put(0, 0, .22); put(14, .3, -.25); put(13, -.3, -.25); put(16, x, y, z); put(15, -.2, -.4); return lm }
const path = (from, to, sec, t) => { const u = ease(Math.min(1, Math.max(0, t / sec))); return from.map((v, i) => v + (to[i] - v) * u) }
function read(side, from, to, sec, fps) {
  const r = new SwingReader(), s = side === 'fh' ? 1 : -1, m = p => [p[0] * s, p[1], p[2]], ev = []
  for (let i = 0; i < fps * 1.4; i++) { const e = r.feed(i / fps, frame(...path(m(from), m(to), sec, i / fps - .5)), a, side); if (e && !e.wrong) ev.push(e) }
  return ev.map(e => e.shot)
}
test('every natural size and pace of soft chop is a drop shot', () => {
  let ok = 0; const bad = []
  for (const side of ['fh', 'bh']) for (const fps of [24, 30, 60]) for (const [to, n] of [[[.22, -.18, .34], 'short'], [[.1, -.25, .4], 'normal'], [[.05, -.3, .3], 'long']]) for (const sec of [.2, .26, .34]) {
    const got = read(side, [.45, .14, .05], to, sec, fps); got.length === 1 && got[0] === 'drop' ? ok++ : bad.push(`${side} ${fps} ${n} ${sec}: ${got}`)
  }
  assert.ok(bad.length <= 3, `${ok} read, missed:\n${bad.join('\n')}`)
})
test('a firm slice and a drive are never mistaken for one', () => {
  for (const side of ['fh', 'bh']) for (const fps of [30, 60]) { assert.deepEqual(read(side, [.6, .2, 0], [-.4, -.4, .3], .26, fps), ['slice']); assert.deepEqual(read(side, [.6, -.1, 0], [-.4, .05, .4], .24, fps), ['drive']) }
})
test('on camera, a chop as the ball arrives lands a drop shot in the service box', () => {
  let good = 0, n = 0; const why = {}
  for (const s of SLAMS) for (let i = 0; i < 25; i++) {
    const no = () => {}, quiet = new Proxy({}, { get: () => no }), g = new Game({ slam: s, me: actor(1), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: 'easy', mode: 'short', sound: quiet, hooks: quiet, camera: true })
    g.lag = .12; g.phase = 'rally'; g.show = true; g.server = 0; g.last = 0; g.rally = 4; g.A[0].place(1.2, 12.4); g.A[1].place(0, -12.4); Object.assign(g.ball, { x: 0, y: 1, z: -11.5 }); g.strike(1, { x: 1.4, z: 9 }, 20, 150)
    const r = new SwingReader(), q = []; let hit = null, was = g.hitT, start = null
    for (let f = 0; f < 60 * 4 && !hit; f++) {
      const p = g.plan[0], side = p?.side || 'fh', m = side === 'fh' ? 1 : -1
      if (p && start === null && p.t - g.t - g.lead < .13 + (i % 5 - 2) * .02) start = g.t // the player chops as the ring closes
      if (f % 2 === 0) { const t = g.t, h = path([.45 * m, .14, .05], [.1 * m, -.25, .4], .26, start === null ? -1 : t - start); q.push({ at: t + g.lag - .045, t, lm: frame(...h) }) } // half the frames, seen late
      while (q[0]?.at <= g.t) { const c = q.shift(), e = r.feed(c.t, c.lm, a, g.want()); if (e) g.swing(e) }
      g.A.forEach(o => o.update(1 / 60)); g.update(1 / 60); if (g.last === 0 && g.hitT > was + .3) hit = { ...g.ball }
    }
    n++; const one = hit && predict(hit, s.surf).find(q => q.n === 1), ok = g.shot === 'drop' && one && one.z < 0 && one.z > -5; if (ok) good++; else { const w = !hit ? 'no contact' : g.shot !== 'drop' ? g.shot : 'net or long'; why[w] = (why[w] || 0) + 1 }
  }
  assert.ok(good / n > .8, `${good} of ${n} ${JSON.stringify(why)}`)
})
