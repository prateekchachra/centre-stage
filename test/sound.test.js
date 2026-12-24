import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import { pieces, PHRASES } from '../src/umpire.js'
const have = JSON.parse(readFileSync('public/sound/ump/index.json'))['en-m'], src = readFileSync('src/audio.js', 'utf8')
test('every score has its real call, and no other line is cut into one', () => {
  for (const t of PHRASES.en.filter(t => /love|fifteen|thirty|forty/i.test(t))) assert.equal(pieces(t, have)?.length, 1, t)
  for (const k in have) assert.ok(existsSync(`public/sound/ump/en-m/${k}.mp3`), k)
  for (const t of ['Game, Nadal', 'Nadal leads, 3 games to 2', 'Deuce', 'Advantage, Nadal', 'Fault. Second service.']) assert.equal(pieces(t, have), null, t)
})
test('every sound the game loads is there', () => { for (const [, a, b, n] of src.match(/FILES = \{(.*?)\}/)[1].matchAll(/(?:'([^']+)'|(\w+)): (\d+)/g)) for (let i = 0; i < (+n || 1); i++) { const f = `public/sound/${a || b}${+n ? i : ''}.mp3`; assert.ok(existsSync(f), f) } })
