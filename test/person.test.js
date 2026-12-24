import test from 'node:test'
import assert from 'node:assert/strict'
import { SwingReader } from '../src/swing.js'
import { step } from '../src/physics.js'
import { SLAMS } from '../src/slams.js'
import { IDLE, pose, shoot, seeded } from './person.js'
import { camMatch } from './live.js'
const OK = { fhFlat: ['drive'], bhFlat: ['drive'], fhHeavy: ['heavy', 'topspin'], bhHeavy: ['heavy', 'topspin'], fh: ['drive', 'topspin'], fhTop: ['topspin', 'heavy'], fhSlice: ['slice'], fhDrop: ['drop'], bh: ['drive', 'topspin'], bhOne: ['drive', 'topspin'], bhSlice: ['slice'], bhDrop: ['drop'], fhVolley: ['volley'], bhVolley: ['volley'], smash: ['smash'], serve: ['serve'], chip: ['chip'] }
const conds = []; for (const fps of [15, 30, 60]) for (const dist of [1.8, 2.8]) for (const tempo of [.8, 1.2]) for (const lefty of [false, true]) conds.push({ fps, dist, tempo, lefty })
const read = (kind, want, o, n, set = {}) => { const r = Object.assign(new SwingReader({ lefty: o.lefty }), set), rnd = seeded(n * 77 + 5), ev = []; for (let t = -2.6; t < 1.4; t += 1 / o.fps) { const e = r.feed(t + 10, shoot(pose(kind, t, o), { ...o, rnd }), 4 / 3, IDLE[kind] || t > -.75 && t < .5 ? want : null); if (e && !e.wrong) ev.push(e) } return ev }
test('every stroke is read as what it is: slow and fast cameras, near and far, either hand', () => {
  for (const k in OK) { let good = 0; const got = {}; conds.forEach((o, n) => { const e = read(k, k === 'serve' ? 'serve' : k.startsWith('bh') ? 'bh' : 'fh', o, n + 1, { chip: k === 'chip', punch: /Volley/.test(k), over: k === 'smash', loft: !/Heavy/.test(k) })[0]; got[e?.shot] = (got[e?.shot] || 0) + 1; if (OK[k].includes(e?.shot) || /Volley/.test(k) && e?.shot === 'drive' && e.power < .5) good++ }); assert.ok(good >= conds.length * .75, `${k}: ${JSON.stringify(got)}`) }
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
test('how steeply you brush up the ball is how much spin it gets', () => {
  const spin = k => conds.map((o, n) => read(k, k.slice(0, 2), o, n + 1)[0]?.spin ?? 0).sort((a, b) => a - b)[conds.length >> 1]
  for (const s of ['fh', 'bh']) { const flat = spin(s + 'Flat'), plain = spin(s), top = spin(s + 'Heavy'); assert.ok(flat < .05 && plain > flat && plain < .45 && top > .75, `${s}: ${[flat, plain, top].map(v => v.toFixed(2))}`) }
})
test('through the camera, a steep brush flies higher over the net and kicks higher than a flat ball', () => {
  const by = {}; for (let s = 0; s < 3; s++) { let was = null; camMatch({ slam: SLAMS[s], seed: s + 9, minutes: 5, mix: ['flat', 'heavy'], each: (g, now) => {
    if (now?.want in { flat: 1, heavy: 1 } && g.last === 0 && g.hitT !== was && g.t - g.hitT > .17 && g.ball.z > 0) { was = g.hitT; if (g.aimed.margin === null) return; const b = { ...g.ball }, o = by[now.want] ??= { net: [], up: [], kmh: [], shots: {} }; o.shots[g.shot] = (o.shots[g.shot] || 0) + 1; o.kmh.push(g.lastKmh); let n = 0, y = 0; for (let i = 0; i < 500 && n < 2; i++) { const z = b.z; if (step(b, 1 / 240, g.surf)) n++; if (z > 0 && b.z <= 0) o.net.push(b.y); if (n === 1) y = Math.max(y, b.y) } o.up.push(y) } } }) }
  const mid = a => a.sort((x, y) => x - y)[a.length >> 1], f = by.flat, h = by.heavy, said = JSON.stringify({ flat: [mid(f.net), mid(f.up), mid(f.kmh), f.shots], heavy: [mid(h.net), mid(h.up), mid(h.kmh), h.shots] }); if (process.env.SAY) console.log(said)
  assert.ok(mid(h.net) > mid(f.net) + .8 && mid(h.up) > mid(f.up) + .3 && mid(f.kmh) > mid(h.kmh), said)
})
