import test from 'node:test'
import assert from 'node:assert/strict'
import { solve, step, makeBall, predict, speedOf, COURT } from '../src/physics.js'
import { Score, announce } from '../src/score.js'
import { SwingReader } from '../src/swing.js'
const hard = { e: .75, mu: .6 }, grass = { e: .68, mu: .42 }, clay = { e: .82, mu: .78 }
const land = b0 => { const b = { ...b0 }; for (let i = 0; i < 2000; i++) if (step(b, 1 / 240, hard)) return b }

test('drives, serves, slices and lobs land where they are aimed', () => {
  for (const [f, t, v, w, o] of [
    [{ x: 2, y: 1, z: 12 }, { x: -3, z: -10 }, 34, 250], [{ x: -3, y: .7, z: 12.5 }, { x: 3.5, z: -9 }, 40, 300],
    [{ x: .8, y: 2.7, z: 11.8 }, { x: -2, z: -5.8 }, 50, 120], [{ x: -.8, y: 2.7, z: -11.8 }, { x: 2, z: 5.8 }, 52, 120],
    [{ x: 1, y: 1, z: -12 }, { x: 0, z: 9 }, 26, -150], [{ x: 0, y: 1, z: 12 }, { x: 0, z: -10 }, 22, 60, { lob: true }]]) {
    const b = solve(f, t, v, w, o), l = land(b)
    assert.ok(Math.hypot(l.x - t.x, l.z - t.z) < .5, JSON.stringify({ f, t, got: [l.x, l.z] }))
    assert.ok(b.clear > .1)
  }
})
test('clay sits up and slows the ball more than grass', () => {
  const b = solve({ x: 0, y: 1, z: 12 }, { x: 0, z: -9 }, 36, 200)
  const apex = s => Math.max(...predict(b, s).filter(p => p.n === 1).map(p => p.y))
  const after = s => { const c = { ...b }; while (!step(c, 1 / 240, s)); return Math.abs(c.vz) }
  assert.ok(apex(clay) > apex(hard) && apex(hard) > apex(grass))
  assert.ok(after(clay) < after(grass))
})
test('topspin dips shorter than flat', () => {
  const mk = w => ({ ...makeBall(), z: 12, vz: -34, vy: 3, wx: w })
  assert.ok(land(mk(-300)).z > land(mk(0)).z)
})
test('deuce, advantage and game', () => {
  const s = new Score()
  for (const w of [0, 0, 0, 1, 1, 1]) s.point(w)
  assert.equal(announce(s, {}, 1, ['You', 'Opp'], 'en'), 'Deuce')
  s.point(1); assert.equal(s.label(1), 'AD'); s.point(0); assert.equal(s.label(0), '40')
  s.point(0); assert.ok(s.point(0).game); assert.deepEqual(s.games, [1, 0]); assert.equal(s.server, 1)
})
test('tiebreak serve order is 1-2-2 and a set can reach it', () => {
  const s = new Score({ mode: 'tiebreak' }), o = []
  for (let i = 0; i < 8; i++) { o.push(s.server); s.point(i % 2) }
  assert.deepEqual(o, [0, 1, 1, 0, 0, 1, 1, 0])
  const f = new Score({ mode: 'short' })
  const game = w => { for (let i = 0; i < 4; i++) f.point(w) }
  game(0); game(1); game(0); game(1); game(0); assert.equal(f.winner, null); game(1); assert.ok(f.tb)
  for (let i = 0; i < 6; i++) f.point(1)
  assert.ok(f.matchPoint(1)); assert.ok(!f.matchPoint(0)); assert.equal(f.winner, null)
  assert.ok(f.point(1).match); assert.equal(f.winner, 1)
})
// Synthetic player, 30fps: hand given in metres from mid-shoulder, user's right positive.
const run = (r, path, want, off = -.4, air = null) => {
  const ev = []
  path.forEach(([x, y], i) => {
    const lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 1 })), a = 4 / 3, k = .2 / .38
    const up = air?.[i] || 0, put = (i, X, Y) => { lm[i] = { x: .5 - X * k / a, y: .4 - (Y + up) * k, visibility: 1 } }
    put(12, .19, 0); put(11, -.19, 0); put(0, 0, .22); put(14, .3, -.25); put(13, -.3, -.25)
    put(r.lefty ? 15 : 16, x, y); put(r.lefty ? 16 : 15, r.lefty ? .2 : -.2, off)
    if (air) { put(27, -.12, -1.35); put(28, .12, -1.35); (r.log ??= []).push(null) }
    const e = r.feed(i / 30, lm, a, want); if (r.log) r.log[i] = r.live; if (e && !e.wrong) ev.push({ i, ...e })
  })
  return ev
}
const line = (a, b, n) => Array.from({ length: n }, (_, i) => a.map((v, k) => v + (b[k] - v) * (i + 1) / n))
test('a forehand fires once and its take-back does not', () => {
  const path = [...line([.1, -.3], [.1, -.3], 8), ...line([.1, -.3], [.7, -.1], 6), ...line([.7, -.1], [-.4, .1], 6), ...line([-.4, .1], [-.4, .1], 8)]
  const ev = run(new SwingReader(), path, 'fh')
  assert.equal(ev.length, 1); assert.ok(ev[0].i >= 14 && ev[0].i <= 18)
  const lefty = run(new SwingReader({ lefty: true }), path.map(([x, y]) => [-x, y]), 'fh')
  assert.equal(lefty.length, 1)
})
test('standing still never swings, and a harder swing reads as more power', () => {
  const still = Array.from({ length: 90 }, (_, i) => [.1 + Math.sin(i) * .006, -.3 + Math.cos(i * 1.7) * .006])
  assert.equal(run(new SwingReader(), still, 'fh').length, 0)
  const sw = n => run(new SwingReader(), [...line([.6, -.2], [.6, -.2], 6), ...line([.6, -.2], [-.5, 0], n)], 'fh')[0].power
  assert.ok(sw(5) > sw(11))
})
test('serve: the off arm tosses, and only an overhead swing counts', () => {
  const r = new SwingReader(), t = new SwingReader()
  run(r, line([.1, .5], [.1, .5], 6), 'serve'); assert.ok(!r.live.raised, 'racquet arm alone is not a toss')
  const over = [...line([.2, .5], [.2, .5], 6), ...line([.2, .5], [0, -.4], 6)]
  assert.equal(run(t, over, 'serve').length, 1)
  assert.equal(run(new SwingReader(), [...line([.6, -.2], [.6, -.2], 6), ...line([.6, -.2], [-.5, -.2], 6)], 'serve').length, 0)
  const o = new SwingReader(); run(o, line([.1, -.3], [.1, -.3], 6), 'serve', .45); assert.ok(o.live.raised)
})

test('the hand path picks the shot', () => {
  const go = (to, n) => run(new SwingReader(), [...line([.6, .1], [.6, .1], 6), ...line([.6, .1], to, n), ...line(to, to, 5)], 'fh').map(e => e.shot)
  assert.deepEqual(go([-.4, -.55], 6), ['slice']); assert.deepEqual(go([-.4, .75], 6), ['topspin']); assert.deepEqual(go([-.4, .1], 6), ['drive'])
  assert.deepEqual(go([.33, -.12], 6), ['drop'])
})

test('jumps lift the player by the height jumped, small or big, and a crouch is not a jump', () => {
  const jump = h => { const r = new SwingReader(), air = Array.from({ length: 60 }, (_, i) => i >= 30 && i < 42 ? h * (1 - ((i - 35.5) / 6) ** 2) : 0); run(r, air.map(() => [.1, -.3]), null, -.4, air); return r.log }
  for (const h of [.06, .15, .35]) { const l = jump(h), top = Math.max(...l.map(s => s.air)); assert.ok(Math.abs(top - h) < .04, h + ' read as ' + top); assert.equal(l.filter(s => s.hop).length, 1); assert.equal(l.at(-1).air, 0); assert.equal(l.filter(s => s.landed).length, 1) }
  assert.equal(Math.max(...jump(0).map(s => s.air)), 0)
})
test('a smash is thrown down from above the head', () => {
  const r = new SwingReader(); r.over = true
  const ev = run(r, [...line([.2, .6], [.2, .6], 6), ...line([.2, .6], [0, -.4], 6)], null); assert.deepEqual(ev.map(e => e.shot), ['smash'])
  const low = new SwingReader(); low.over = true; assert.equal(run(low, [...line([.6, -.2], [.6, -.2], 6), ...line([.6, -.2], [-.5, -.2], 6)], null).length, 0)
})
test('pushing the free hand down bounces the ball once per push', () => {
  const r = new SwingReader(); let n = 0
  for (let k = 0; k < 3; k++) for (const off of [-.1, -.1, -.1, -.1, -.1, -.1, -.2, -.3, -.4, -.4, -.35, -.25, -.15, -.1, -.1]) { run({ lefty: false, get live() { return r.live }, feed: (_, ...a) => r.feed(r.T = (r.T || 0) + 1 / 30, ...a) }, [[.1, -.3]], null, off); if (r.live.push) n++ }
  assert.equal(n, 3)
})
test('a swing without a turn, a free hand or a take-back is an unprepared one', () => {
  const p = [...line([.12, -.1], [.12, -.1], 8), ...line([.12, -.1], [-.4, 0], 5)], q = [...line([.12, -.1], [.6, .1], 8), ...line([.6, .1], [-.4, .1], 6)]
  const a = run(new SwingReader(), p, 'fh', -.6)[0], b = run(new SwingReader(), q, 'fh', -.6)[0]
  assert.ok(a.prep < b.prep && a.prep < .34)
})
