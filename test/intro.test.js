import test from 'node:test'
import assert from 'node:assert/strict'
import { actor } from './harness.js'
import { SLAMS } from '../src/slams.js'
import { Game } from '../src/game.js'
import { Practice } from '../src/practice.js'
import { Duel, Rally } from '../src/duel.js'
// The camera is read on every picture, also while the umpire is still introducing the players.
for (const Kind of [Game, Practice, Duel, Rally]) test(`${Kind.name}: the camera can be read before the first ball`, () => {
  const no = () => {}, quiet = new Proxy({}, { get: () => no })
  const g = new Kind({ slam: SLAMS[0], me: actor(1), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: 'easy', mode: 'short', sound: quiet, hooks: quiet, camera: true, first: 0, send: no })
  for (let i = 0; i < 30; i++) {
    assert.equal(g.plan[0]?.volley, undefined); void [g.returning, g.overhead, g.target, g.want(), g.view]
    g.hop(); g.under(); g.dribble(.5); g.raise(); g.both(); g.update(1 / 60)
  }
})
