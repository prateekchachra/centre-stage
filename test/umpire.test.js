import test from 'node:test'
import assert from 'node:assert/strict'
import { pieces, slug, PHRASES } from '../src/umpire.js'
const have = l => Object.fromEntries([...PHRASES[l], 'Nadal', 'Player'].map(p => [slug(p), 1]))
test('umpire lines are built from recordings', () => {
  const E = have('en'), F = have('fr')
  assert.deepEqual(pieces('fifteen, forty', E), ['fifteen-forty']); assert.deepEqual(pieces('Advantage, Nadal', E), ['advantage', 'nadal']); assert.deepEqual(pieces('Game, set and match, Zed', E), ['game-set-and-match'])
  assert.deepEqual(pieces('Mr Nadal won the toss, and chose to serve. Ready? Play.', E), ['mister', 'nadal', 'won-the-toss-and-chose-to-serve', 'ready-play']); assert.deepEqual(pieces('6, 4, Nadal', E), ['6', '4', 'nadal'])
  assert.deepEqual(pieces('Égalité', F), ['egalite']); assert.deepEqual(pieces('quinze partout', F), ['quinze-partout'])
  assert.deepEqual(pieces('The ball was out, by 12 millimetres. The call stands. Mr Nadal has 2 challenges remaining.', E), ['the-ball-was-out', 'the-call-stands', 'mister', 'nadal', 'has-2-challenges-remaining'])
  assert.deepEqual(pieces('La balle était bonne, de 7 millimètres. Correction. Nadal a encore 1 contestation.', F), ['la-balle-etait-bonne', 'correction', 'nadal', 'a-encore-1-contestation'])
})
test('without recordings the computer voice is used', () => assert.equal(pieces('Deuce', {}), null))
