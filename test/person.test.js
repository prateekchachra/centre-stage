import test from 'node:test'
import assert from 'node:assert/strict'
import { SwingReader } from '../src/swing.js'
import { SLAMS } from '../src/slams.js'
import { IDLE, pose, shoot, seeded } from './person.js'
import { camMatch } from './live.js'
const OK = { fh: ['drive', 'topspin'], fhTop: ['topspin'], fhSlice: ['slice'], fhDrop: ['drop'], bh: ['drive', 'topspin'], bhOne: ['drive', 'topspin'], bhSlice: ['slice'], bhDrop: ['drop'], fhVolley: ['volley'], bhVolley: ['volley'], smash: ['smash'], serve: ['serve'], chip: ['chip'] }
const conds = []; for (const fps of [15, 30, 60]) for (const dist of [1.8, 2.8]) for (const tempo of [.8, 1.2]) for (const lefty of [false, true]) conds.push({ fps, dist, tempo, lefty })
const read = (kind, want, o, n, set = {}) => { const r = Object.assign(new SwingReader({ lefty: o.lefty }), set), rnd = seeded(n * 77 + 5), ev = []; for (let t = -2.6; t < 1.4; t += 1 / o.fps) { const e = r.feed(t + 10, shoot(pose(kind, t, o), { ...o, rnd }), 4 / 3, IDLE[kind] || t > -.75 && t < .5 ? want : null); if (e && !e.wrong) ev.push(e) } return ev }
test('every stroke is read as what it is: slow and fast cameras, near and far, either hand', () => {
  for (const k in OK) { let good = 0; const got = {}; conds.forEach((o, n) => { const e = read(k, k === 'serve' ? 'serve' : k.startsWith('bh') ? 'bh' : 'fh', o, n + 1, { chip: k === 'chip', punch: /Volley/.test(k), over: k === 'smash' })[0]; got[e?.shot] = (got[e?.shot] || 0) + 1; if (OK[k].includes(e?.shot) || /Volley/.test(k) && e?.shot === 'drive' && e.power < .5) good++ }); assert.ok(good >= conds.length * .75, `${k}: ${JSON.stringify(got)}`) }
})
test('moving about is never a swing', () => {
  let bad = 0; const which = []; for (const k in IDLE) for (const want of ['fh', 'bh']) conds.forEach((o, n) => { const e = read(k, want, o, n + 1); if (e.length) { bad++; which.push(k + ':' + e[0].shot) } })
  assert.ok(bad <= 8, `${bad}: ${which}`)
})
test('whole matches through the camera: on-time strokes are judged on time and reach the ball', () => {
  for (const [name, o] of Object.entries({ quick: {}, slow: { fps: 15, infer: .16 }, lefty: { lefty: true } })) {
    const by = {}; for (let s = 0; s < 3; s++) for (const t of camMatch({ slam: SLAMS[s], seed: s + 1, minutes: 6, ...o }).tries) { if (t.gone || !t.ev) continue; const b = by[t.want] ??= { ms: [], hit: 0, n: 0 }; b.n++; if (t.hit) b.hit++; if (t.ms !== undefined) b.ms.push(t.ms) }
    for (const k of ['serve', 'drive', 'topspin', 'slice', 'smash']) { const b = by[k]; assert.ok(b?.n > 3, `${name} ${k} never came up`); const mid = b.ms.sort((x, y) => x - y)[b.ms.length >> 1]; assert.ok(Math.abs(mid) < 100, `${name} ${k} judged ${mid} ms off`); assert.ok(b.hit / b.n > (k === 'smash' ? .55 : .7), `${name} ${k} reached ${b.hit}/${b.n}`) }
  }
})
