import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'
import { SwingReader } from '../src/swing.js'
import { SLAMS } from '../src/slams.js'
import { actor } from './harness.js'
import { pose, shoot, seeded } from './person.js'
const set = (mine, theirs) => { const quiet = new Proxy({}, { get: () => () => {} }), g = new Game({ slam: SLAMS[0], me: actor(1), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: 'hard', mode: 'short', sound: quiet, hooks: quiet, camera: true }); g.A[0].place(1, mine); g.A[1].place(0, -theirs); g.phase = 'rally'; g.rally = 4; Object.assign(g.ball, { x: 1.4, y: 1, z: mine - .3, vx: 0, vy: 0, vz: 12, wx: 0, wy: 0, wz: 0 }); return g }
const mine = theirs => { const g = set(12, theirs); g.last = 1; g.pending = { ev: { type: 'fh', shot: 'lob', aim: 0, power: .35, prep: 1, hands: .1 }, e: 0, side: 'fh' }; g.playerHit(); return g.shot }
test('your lob goes up only over somebody at the net', () => { assert.equal(mine(4), 'lob'); assert.equal(mine(12.4), 'topspin') })
test('the opponent lobs only when you are at the net, however stretched they are', () => {
  const share = z => { let n = 0; const g = set(z, 12); for (let i = 0; i < 400; i++) if (g.pick(i % 2 ? .95 : .3, { x: 2, y: 1, z: -12 }).kind === 'lob') n++; return n / 400 }
  assert.equal(share(12.4), 0); assert.ok(share(4) > .15, `at the net: ${share(4)}`)
})
test('at the camera a lift is a lob when there is somebody to lob, and topspin when there is not', () => {
  const read = (kind, loft) => { const c = {}; let n = 0; for (const fps of [15, 24, 30, 60]) for (const tempo of [.75, 1, 1.25]) for (const big of [.75, 1]) for (const lefty of [false, true]) { const r = Object.assign(new SwingReader({ lefty }), { loft }), rnd = seeded(++n * 31), ev = []; for (let t = -2.6; t < 1; t += 1 / fps) { const e = r.feed(t + 10, shoot(pose(kind, t, { tempo, big }), { rnd, lefty }), 4 / 3, t > -.75 && t < .5 ? 'fh' : null); if (e && !e.wrong) ev.push(e) } c[ev[0]?.shot] = (c[ev[0]?.shot] || 0) + 1 } return c }
  const up = read('fhLob', true), flat = read('fhLob', false), drive = read('fh', true), top = read('fhTop', true)
  assert.ok(up.lob >= 36, JSON.stringify(up)); assert.ok(!flat.lob); assert.ok((drive.lob || 0) <= 3, JSON.stringify(drive)); assert.ok((top.lob || 0) <= 12, JSON.stringify(top))
})
