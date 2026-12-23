import test from 'node:test'
import assert from 'node:assert/strict'
import { Commentary, LINES, kindOf, spoken } from '../src/commentary.js'
test('a line fits the point it follows', () => {
  assert.equal(kindOf({ why: 'ace', rally: 1 }), 'ace'); assert.equal(kindOf({ why: 'winner', shot: 'drop', rally: 4 }), 'drop'); assert.equal(kindOf({ why: 'winner', shot: 'smash', rally: 4 }), 'smash')
  assert.equal(kindOf({ why: 'out', rally: 12 }), 'rally'); assert.equal(kindOf({ why: 'overturned', rally: 3 }), null); assert.equal(kindOf({ why: 'net', rally: 2 }, () => .9), null)
})
test('no line comes back until the others have been used', () => {
  const c = new Commentary(), n = LINES.winner.length, said = Array.from({ length: n }, () => c.point({ why: 'winner', rally: 3, kmh: 80, title: 'Mr' }))
  assert.equal(new Set(said).size, n); let last = said.at(-1); for (let i = 0; i < 200; i++) { const t = c.point({ why: 'winner', rally: 3, kmh: 80, title: 'Mr' }); assert.notEqual(t, last); last = t }
})
test('a line never guesses who the player is', () => {
  assert.equal(spoken('How did he do that?', 'Ms'), 'How did she do that?'); assert.equal(spoken('How did he do that?', ''), 'How did they do that?')
  for (const t of Object.values(LINES).flat()) assert.ok(!/\b(him|his|she|her)\b/i.test(t), t); assert.ok(!Object.values(LINES).flat().some(t => /\bhe\b/i.test(t) && t !== 'How did he do that?' && !/\bhe (did|had|went)\b/.test(t)))
})
