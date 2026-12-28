import test from 'node:test'
import assert from 'node:assert/strict'
import { Practice } from '../src/practice.js'
import { SwingReader } from '../src/swing.js'
import { predict, speedOf } from '../src/physics.js'
import { SLAMS } from '../src/slams.js'
import { actor, oneShot, play } from './harness.js'
const no = () => {}
/** Volleys and smashes from the feeder, swung at when the ball that is drawn arrives. */
export function net({ slam = SLAMS[1], drill = 'volley', camera = true, lag = .1, m = 1, balls = 20, shot, power = .35, late = 0, pace = 1, level = 'easy' }) {
  const sound = new Proxy({}, { get: (_, k) => k === 'point' ? () => .5 : no }), ends = [], ms = [], shots = [], air = []
  const hooks = new Proxy({}, { get: (_, k) => k === 'drill' ? e => { if (e.kind === 'end') ends.push(e.why); if (e.kind === 'swing') ms.push(e.ms) } : k === 'speed' ? (w, v, s, k) => { if (w === 0) { shots.push(k); air.push(g.bounced) } } : no })
  const g = new Practice({ slam, me: Object.assign(actor(1), { m }), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level, mode: 'short', sound, hooks, camera, drill, pace, learn: false }); g.lag = lag
  let due = null, hit = null
  for (let i = 0; i < 60 * 60 * 6 && ends.length < balls; i++) {
    g.bounced = g.bounces; g.A.forEach(a => a.update(1 / 60)); g.update(1 / 60); if (g.bounces < g.bounced) g.bounced = g.bounces
    const p = g.target; if (g.phase === 'rally' && g.last === 1) { if (drill === 'smash') g.under(); if (p && hit !== g.hitT && g.t >= p.t - (camera ? g.early : 0) - .06 + late) { hit = g.hitT; due = { t: g.t + (camera ? lag : 0), type: p.side } } }
    if (due && g.t >= due.t) { g.swing({ type: due.type, shot: shot || (drill === 'smash' ? 'smash' : 'volley'), power, prep: 1, hands: .1, aim: camera ? 0 : null }); due = null }
  }
  return { ends, ms, shots, air, rate: ends.filter(e => e === 'in').length / ends.length }
}
test('volleys are taken before the bounce, on every court, with either hand, by camera and by mouse', () => {
  for (const slam of SLAMS) for (const m of [1, -1]) for (const pace of [0, 2, 4]) for (const camera of [true, false]) { const r = net({ slam, m, pace, camera, balls: 10 }), at = `${slam.id} ${m} ${pace} ${camera}`; assert.ok(r.rate >= .7, `${at}: ${r.ends}`); assert.ok(r.shots.filter(s => s === 'volley').length >= 7, `${at}: ${r.shots}`); assert.ok(r.ms.every(v => Math.abs(v) <= 60), `${at}: ${r.ms}`) }
})
test('a big swing at a volley costs you, a punch does not', () => { const a = net({ balls: 60, late: -.15, level: 'normal', pace: 3 }), b = net({ balls: 60, late: -.15, power: .95, shot: 'drive', level: 'normal', pace: 3 }); assert.ok(a.rate > b.rate + .15, `${a.rate} ${b.rate}`) })
test('lobs can be smashed, on every court', () => { for (const slam of SLAMS) for (const m of [1, -1]) for (const camera of [true, false]) { const r = net({ slam, m, camera, drill: 'smash', power: .7, balls: 12 }), at = `${slam.id} ${m} ${camera}`; assert.ok(r.rate >= .7, `${at}: ${r.ends}`); assert.ok(r.shots.filter(s => s === 'smash').length >= 9, `${at}: ${r.shots}`); assert.ok(r.ms.every(v => Math.abs(v) <= 70), `${at}: ${r.ms}`) } })
test('a lob from the baseline goes over a player at the net and lands in', () => {
  let ok = 0, n = 0; for (const s of SLAMS) for (let i = 0; i < 25; i++) { const o = oneShot(s, { shot: 'lob', power: .35, z: 12.6 }), P = predict(o.ball, s.surf), at = P.find(p => p.z < -3.5), b = P.find(p => p.n === 1); n++; if (at.y > 3 && b.z < -8 && b.z > -11.95) ok++ } assert.ok(ok / n > .9, `${ok} of ${n}`)
})
// the punch, as a camera sees it: mostly straight at the lens
const feed = (path, punch, want) => { const r = new SwingReader(), ev = [], a = 4 / 3, k = .2 / .38; r.punch = punch; path.forEach(([x, y, z], i) => { const lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 1 })), put = (j, X, Y, Z = 0) => { lm[j] = { x: .5 - X * k / a, y: .4 - Y * k, z: -Z * k / a, visibility: 1 } }; put(12, .19, 0); put(11, -.19, 0); put(0, 0, .22); put(14, .3, -.25); put(13, -.3, -.25); put(16, x, y, z); put(15, -.2, -.4); const e = r.feed(i / 30, lm, a, want); if (e) ev.push(e) }); return ev }
const line = (a, b, n) => Array.from({ length: n }, (_, i) => a.map((v, c) => v + (b[c] - v) * (i + 1) / n)), hold = (p, n) => Array.from({ length: n }, () => p)
test('a short punch at the camera is a volley, only when there is one to play; a soft carve is a drop volley', () => {
  for (const [w, s] of [['fh', 1], ['bh', -1]]) {
    const a = [.42 * s, .1, .1], b = [.34 * s, .06, .45]; assert.deepEqual(feed([...hold(a, 8), ...line(a, b, 6), ...hold(b, 6)], true, w).map(e => e.shot + e.type), ['volley' + w]); assert.equal(feed([...hold(a, 8), ...line(a, b, 6), ...hold(b, 6)], false, w).filter(e => e.shot === 'volley').length, 0)
    assert.equal(feed([...hold(b, 8), ...line(b, a, 6), ...hold(a, 8)], true, w).length, 0, 'drawing back is not a punch'); const c = [.3 * s, -.1, .32]; assert.deepEqual(feed([...hold(a, 8), ...line(a, c, 9), ...hold(c, 6)], true, w).map(e => e.shot), ['drop'])
  }
  let n = 7; const rnd = () => ((n = n * 16807 % 2147483647) / 2147483647 - .5) * .05; assert.equal(feed(Array.from({ length: 200 }, () => [.4 + rnd() / 2, .1 + rnd() / 2, .15 + rnd()]), true, 'fh').length, 0, 'a still hand on a shaky camera')
})
// A person seen by a real lens, 2.2 m away. closer: metres walked in. lean: how far the shoulders tip forward. low: a crouch. turn: radians.
const seen = ({ closer = 0, lean = 0, low = 0, turn = 0 }) => {
  const lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 1 })), at = (i, x, y, fwd) => { const d = 2.2 - closer - fwd; lm[i] = { x: .5 - x / d * .75, y: .5 - (y - 1.1) / d, z: 0, visibility: 1 } }
  const tip = Math.asin(Math.min(1, lean / .5)), top = 1 - low + .5 * Math.cos(tip), c = Math.cos(turn), n = Math.sin(turn)
  at(12, .19 * c, top, lean + .19 * n); at(11, -.19 * c, top, lean - .19 * n); at(24, .13 * c, 1 - low, .13 * n); at(23, -.13 * c, 1 - low, -.13 * n); at(0, 0, top + .2, lean); at(16, .2, 1, .1); at(15, -.2, 1, .1); return lm
}
const walk = to => { const r = new SwingReader(); let most = -9, least = 9; for (let i = 0; i < 150; i++) { const k = Math.min(1, Math.max(0, (i - 60) / 15)); r.feed(i / 30, seen(Object.fromEntries(Object.entries(to).map(([a, v]) => [a, v * k]))), 4 / 3, null); most = Math.max(most, r.live.step); least = Math.min(least, r.live.step) } return { most, least, end: r.live.step } }
test('walking closer to the camera takes you in; leaning in, crouching or turning never does', () => {
  assert.ok(walk({ closer: .45 }).end > .14, 'a good step in: ' + walk({ closer: .45 }).end); assert.ok(walk({ closer: .7 }).end > .25)
  for (const lean of [.15, .25, .35, .45]) { const w = walk({ lean }); assert.ok(w.most < .06, `leaning ${lean}: ${w.most}`); assert.ok(w.least > -.06, `leaning is not retreating either: ${w.least}`) }
  assert.ok(walk({ low: .25 }).most < .06); assert.ok(walk({ turn: 1.2 }).most < .06); assert.ok(walk({ lean: .3, low: .2, turn: .6 }).most < .06); assert.ok(walk({ closer: -.5 }).end < -.1, 'a step back')
})
test('whole matches still finish, with net play in them', () => { for (const level of ['easy', 'hard']) { const r = play(SLAMS[2], level, .3); assert.ok(r.done !== null) } })
test('nobody goes to the net on their own: only a real step in, held for a moment, takes you there', () => {
  const at = (step, sec) => { const g = new Practice({ slam: SLAMS[1], me: actor(1), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: 'easy', mode: 'short', sound: new Proxy({}, { get: () => no }), hooks: new Proxy({}, { get: () => no }), camera: true, drill: 'volley', pace: 0, learn: false }); for (let t = 0; t < sec; t += 1 / 60) { g.step = step; g.walkIn(1 / 60) } g.ball.x = 0; g.ball.y = 1; g.ball.z = 7.5; g.ball.vx = 0; g.ball.vy = 3; g.ball.vz = -18; g.struck(0, false, .5); return g.up[0] }
  assert.equal(at(0, 2), false, 'a ball met inside the court'); assert.equal(at(.3, .2), false, 'a wobble'); assert.equal(at(.12, 3), false, 'a small shift'); assert.equal(at(.25, 1), true, 'walked in')
})
