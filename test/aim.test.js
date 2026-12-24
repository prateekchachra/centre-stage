import test from 'node:test'
import assert from 'node:assert/strict'
import { SwingReader } from '../src/swing.js'
import { solveDrop, predict, netHeight, speedOf } from '../src/physics.js'
import { oneShot } from './harness.js'
import { SLAMS } from '../src/slams.js'
import { camMatch } from './live.js'
// A player in front of a 30 fps camera. The hand follows a curve through [x, y, z]: z is metres in front of the chest.
const run = (path, want, lefty = false, noise = 0, fps = 30) => {
  const r = new SwingReader({ lefty }), ev = [], a = 4 / 3, k = .2 / .38; let n = 7; const rnd = () => ((n = n * 16807 % 2147483647) / 2147483647 - .5) * 2 * noise
  path.forEach(([x, y, z], i) => {
    const f = lefty ? -1 : 1, lm = Array.from({ length: 33 }, () => ({ x: .5, y: .5, z: 0, visibility: 1 })), put = (j, X, Y, Z = 0) => { lm[j] = { x: .5 - X * k / a, y: .4 - Y * k, z: -Z * k / a, visibility: 1 } }
    put(12, .19, 0); put(11, -.19, 0); put(0, 0, .22); put(14, .3, -.25); put(13, -.3, -.25)
    put(lefty ? 15 : 16, x * f + rnd(), y + rnd(), z + rnd() * 2); put(lefty ? 16 : 15, -.2 * f, -.4)
    const e = r.feed(i / fps, lm, a, want); if (e && !e.wrong) ev.push(e)
  })
  return ev
}
const curve = (pts, n) => Array.from({ length: n }, (_, i) => { const t = (i + 1) / n * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(t)), f = t - j; return pts[j].map((v, c) => v + (pts[j + 1][c] - v) * f) })
const hold = (p, n) => Array.from({ length: n }, () => p)
// take-back, contact zone, where the arm is longest, then the wrap round the body that every stroke has
const FH = { line: [.42, .05, .58], mid: [.14, .05, .55], cross: [-.12, .05, .45] }, BH = { line: [-.2, .05, .58], mid: [.04, .05, .55], cross: [.32, .05, .45] }
const stroke = (side, way, n = 7) => { const s = side === 'fh' ? 1 : -1, back = [.62 * s * (s < 0 ? .7 : 1), -.1, -.1], end = (side === 'fh' ? FH : BH)[way]; return [...hold(back, 8), ...curve([back, [(back[0] + end[0]) / 2 + .08 * s, -.1, end[2] * .55], end], n), ...curve([end, [-.35 * s, .2, .2]], 5), ...hold([-.35 * s, .2, .2], 6)] }
const way = a => a > .4 ? 'cross' : a < -.4 ? 'line' : 'mid'
test('the ball follows the swing: down the line, middle, cross court', () => {
  for (const side of ['fh', 'bh']) for (const lefty of [false, true]) for (const w of ['line', 'mid', 'cross']) for (const n of [5, 7, 9]) {
    const ev = run(stroke(side, w, n), side, lefty); assert.equal(ev.length, 1, `${side} ${w} ${n}: one swing`); assert.equal(way(ev[0].aim), w, `${side} ${w} lefty ${lefty} over ${n} frames reads ${ev[0].aim?.toFixed(2)}`)
  }
})
test('a shaky camera still tells left from right', () => {
  let ok = 0, all = 0; for (const side of ['fh', 'bh']) for (const n of [5, 6, 7, 8, 9]) { const c = run(stroke(side, 'cross', n), side, false, .02)[0]?.aim, l = run(stroke(side, 'line', n), side, false, .02)[0]?.aim; all++; if (c > .2 && l < -.2) ok++ }
  assert.ok(ok >= all - 1, `${ok} of ${all}`)
})
test('no depth from the camera: no made-up direction', () => { const ev = run(stroke('fh', 'cross').map(([x, y]) => [x, y, 0]), 'fh'); assert.equal(ev[0].aim, null) })
test('a soft chop that stops is a drop shot, and is aimed too', () => {
  for (const [side, s] of [['fh', 1], ['bh', -1]]) for (const n of [6, 8]) { const a = [.5 * s, .12, .05], b = [.3 * s, -.14, .34], ev = run([...hold(a, 8), ...curve([a, b], n), ...hold(b, 8)], side); assert.deepEqual(ev.map(e => e.shot), ['drop'], `${side} ${n}`); assert.ok(ev[0].aim !== null) }
})
test('drop shots clear the net, die in the service box and never sit up, from anywhere on every court', () => {
  for (const s of SLAMS) for (const z of [13.5, 12.4, 10, 8, 6, 4]) for (const y of [.35, .7, 1.1]) for (const x of [-3, 0, 3]) {
    const b = solveDrop({ x: 1.5, y, z }, { x, z: -2.2 }, -300, .12, s.surf), p = predict(b, s.surf), net = p.find(q => q.z <= 0), one = p.find(q => q.n === 1), two = p.find(q => q.n > 1), at = `${s.id} z ${z} y ${y} x ${x}`
    assert.ok(net.y - netHeight(net.x) > .05, at + ' clears'); assert.ok(one.z < 0 && one.z > -3.4, `${at} lands ${one.z.toFixed(1)}`); assert.ok(two.z > (z > 13 ? -7.3 : -6.4), `${at} second bounce ${two.z.toFixed(1)}`); assert.ok(speedOf(b) < 20, at + ' soft')
  }
})
test('inside a match the ball lands on the side the swing pointed to, for both hands', () => {
  const land = (o, s = SLAMS[0]) => predict(oneShot(s, o).ball, s.surf).find(q => q.n === 1), mean = (o, n = 40) => { let a = 0; for (let i = 0; i < n; i++) a += land(o).x; return a / n }
  for (const m of [1, -1]) for (const side of ['fh', 'bh']) { const pull = (side === 'fh' ? -1 : 1) * m
    assert.ok(mean({ side, m, aim: 1 }) * pull > 2, `${side} ${m} cross`); assert.ok(mean({ side, m, aim: -1 }) * pull < -2, `${side} ${m} line`); assert.ok(Math.abs(mean({ side, m, aim: 0 })) < 1, `${side} ${m} middle`); assert.ok(Math.abs(mean({ side, m, aim: 0, power: .95 })) < 1.2, `${side} ${m} hard and straight`) }
  assert.equal(oneShot(SLAMS[0], { aim: 1, x: 2 }).line, 'cross'); assert.equal(oneShot(SLAMS[0], { aim: -1, x: 2 }).line, 'line'); assert.equal(oneShot(SLAMS[0], { aim: 0, x: 2 }).line, 'mid')
})
test('a clean drop shot in a match bounces twice before the service line', () => {
  let ok = 0, n = 0; for (const s of SLAMS) for (const aim of [-1, 0, 1]) for (let i = 0; i < 15; i++) { const o = oneShot(s, { shot: 'drop', power: .12, aim }), p = predict(o.ball, s.surf), a = p.find(q => q.n === 1), b = p.find(q => q.n > 1); n++; if (o.shot === 'drop' && a.z < 0 && b && b.z > -6.6) ok++ }
  assert.ok(ok / n > .95, `${ok} of ${n}`)
})

test('a fast camera reads the same strokes as a slow one', () => {
  const at = (path, fps) => { const k = fps / 30, n = Math.floor((path.length - 1) * k); return Array.from({ length: n }, (_, i) => { const t = i / k, j = Math.floor(t), f = t - j; return path[j].map((v, c) => v + (path[j + 1][c] - v) * f) }) }
  for (const fps of [20, 45, 60]) for (const side of ['fh', 'bh']) {
    for (const w of ['line', 'cross']) { const ev = run(at(stroke(side, w, 8), fps), side, false, 0, fps); assert.equal(ev.length, 1, `${fps} ${side} ${w}: ${ev.length}`); assert.ok(fps < 30 ? ev[0].aim * (w === 'cross' ? 1 : -1) > .05 : way(ev[0].aim) === w, `${fps} ${side} ${w}: ${ev[0].aim}`); assert.equal(ev[0].shot === 'drop', false) }
    const s = side === 'fh' ? 1 : -1, a = [.5 * s, .12, .05], b = [.3 * s, -.14, .34], ev = run(at([...hold(a, 8), ...curve([a, b], 7), ...hold(b, 8)], fps), side, false, 0, fps); assert.deepEqual(ev.map(e => e.shot), ['drop'], `${fps} ${side} drop`)
  }
})
test('the ball is turned into its lane when the arm shows it late, and never leaves the court for it', () => {
  for (const s of SLAMS) for (const side of ['fh', 'bh']) for (const m of [1, -1]) for (const aim of [-1, 0, 1]) for (const shot of ['drive', 'slice', 'topspin', 'drop']) { let ok = 0; const want = aim * (side === 'fh' ? -1 : 1) * m || 0
    for (let i = 0; i < 10; i++) { const o = oneShot(s, { side, m, aim, shot, sure: false, power: shot === 'drop' ? .12 : .5 }), p = predict(o.ball, s.surf).find(q => q.n === 1); if (o.went === want && (want ? p.x * want > 1.2 && Math.abs(p.x) < 4.2 : Math.abs(p.x) < 1.8) && p.z < 0 && p.z > -12) ok++ }
    assert.ok(ok >= 9, `${s.id} ${side} ${m} ${shot} ${aim}: ${ok} of 10`) }
})
test('whole matches: serves and strokes go left, center or right as the arm says', () => {
  for (const lefty of [false, true]) { const by = {}
    for (let s = 0; s < 4; s++) for (const t of camMatch({ slam: SLAMS[s], seed: s + 11, minutes: 8, lefty, ways: true }).tries) { if (t.went === undefined || t.hit === 'mishit' || t.hit === 'basic') continue; const b = by[t.want === 'serve' ? 'serve' : 'strokes'] ??= { n: 0, ok: 0, opp: 0 }; b.n++; if (process.env.SHOW) (b.map ??= {})[t.way + '>' + t.went] = (b.map[t.way + '>' + t.went] || 0) + 1; if (t.went === t.way) b.ok++; else if (t.way && t.went === -t.way) b.opp++ }
    console.log(lefty ? 'left-hander' : 'right-hander', JSON.stringify(by))
    for (const k of ['serve', 'strokes']) { const b = by[k]; assert.ok(b?.n > 15, `${k}: only ${b?.n}`); assert.ok(b.ok / b.n > .7, `${k} ${b.ok} of ${b.n}`); assert.ok(b.opp / b.n < .05, `${k} opposite ${b.opp} of ${b.n}`) } }
})
