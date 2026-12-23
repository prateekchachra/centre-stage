import test from 'node:test'
import assert from 'node:assert/strict'
import { margin } from '../src/game.js'
import { SLAMS } from '../src/slams.js'
import { play } from './harness.js'
const s = SLAMS.find(s => s.id === 'ao')
for (const lv of ['easy', 'normal', 'hard']) test(`${s.name}, ${lv}: a match finishes with real rallies`, () => {
  const r = play(s, lv, .1), avg = r.rallies.reduce((a, b) => a + b, 0) / r.rallies.length
  console.log(s.id, lv, r.score.games.join('-'), 'pts', r.rallies.length, 'avg rally', avg.toFixed(1), 'max', Math.max(...r.rallies), 'faults', r.faults + '/' + r.serves, 'challenges', r.challenges, 'min', r.min.toFixed(1))
  assert.notEqual(r.done, null); assert.ok(avg > 2)
})

test('line margins: touching the line is in', () => {
  assert.ok(margin(4.12, 5, 1).m > 0); assert.ok(margin(4.16, 5, 1).m < 0); assert.equal(margin(1, 11.9, 1).line, 'baseline')
  assert.ok(margin(-2, 5, 1, 1).m < 0); assert.ok(margin(2, 6.6, 1, 1).m < 0)
})
test('umpire names the winner of a game and the match', () => {
  const r = play(SLAMS[0], 'easy', .1)
  assert.ok(r.lines.some(l => /^Game, (Sam|Nadal)/.test(l)), r.lines.join('|')); assert.ok(r.lines.some(l => /Game, set and match/.test(l)))
})
