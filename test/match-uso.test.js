import test from 'node:test'
import assert from 'node:assert/strict'
import { margin } from '../src/game.js'
import { SLAMS } from '../src/slams.js'
import { play } from './harness.js'
const s = SLAMS.find(s => s.id === 'uso')
for (const lv of ['easy', 'normal', 'hard']) test(`${s.name}, ${lv}: a match finishes with real rallies`, () => {
  const r = play(s, lv, .1), avg = r.rallies.reduce((a, b) => a + b, 0) / r.rallies.length
  console.log(s.id, lv, r.score.games.join('-'), 'pts', r.rallies.length, 'avg rally', avg.toFixed(1), 'max', Math.max(...r.rallies), 'faults', r.faults + '/' + r.serves, 'challenges', r.challenges, 'min', r.min.toFixed(1))
  assert.notEqual(r.done, null); assert.ok(avg > 2)
})
