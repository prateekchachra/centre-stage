import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import { pieces, PHRASES } from '../src/umpire.js'
const have = JSON.parse(readFileSync('public/sound/ump/index.json'))['en-m'], src = readFileSync('src/audio.js', 'utf8')
test('every score has its real call, and no other line is cut into one', () => {
  for (const t of PHRASES.en.filter(t => /love|fifteen|thirty|forty/i.test(t))) assert.equal(pieces(t, have)?.length, 1, t)
  for (const k in have) for (let n = 1; n <= have[k]; n++) assert.ok(existsSync(`public/sound/ump/en-m/${k}${n > 1 ? '~' + n : ''}.mp3`), k)
  for (const t of ['Nadal leads, 3 games to 2', 'Fault. Second service.']) assert.equal(pieces(t, have), null, t)
  assert.deepEqual(pieces('Game, Nadal', have), ['game']); assert.deepEqual(pieces('Deuce', have), ['deuce']); assert.deepEqual(pieces('Advantage, Nadal', have), ['advantage'])
})
test('every sound the game loads is there', () => { for (const [, a, b, n] of src.match(/FILES = \{(.*?)\}/)[1].matchAll(/(?:'([^']+)'|(\w+)): (\d+)/g)) for (let i = 0; i < (+n || 1); i++) { const f = `public/sound/${a || b}${+n ? i : ''}.mp3`; assert.ok(existsSync(f), f) } })
test('a missed first serve is the line judge\'s call, then the second serve, with or without friends', async () => {
  const { camMatch } = await import('./live.js'); const { SLAMS } = await import('../src/slams.js'); let n = 0, second = 0
  for (let seed = 4; seed < 16 && !(n && second); seed++) camMatch({ slam: SLAMS[2], seed, minutes: 4, each: g => { if (!g.heard) { g.heard = 1; const s = g.sound; g.sound = new Proxy(s, { get: (o, k) => k === 'shout' ? (p, w) => { assert.ok(p >= -1 && p <= 1); if (w === 'fault') n++; return true } : o[k] }) } if (g.second) second++ } })
  assert.ok(n > 0 && second > 0, `${n} faults, ${second}`); assert.match(readFileSync('src/duel.js', 'utf8'), /shout\(num\(/)
})
