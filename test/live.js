// Whole matches played through the camera path: a simulated person watches the screen, moves, and is read by the real swing reader.
import { Game } from '../src/game.js'
import { SwingReader } from '../src/swing.js'
import { actor } from './harness.js'
import { pose, shoot, seeded } from './person.js'
const CAN = { flat: ['fhFlat', 'bhFlat'], heavy: ['fhHeavy', 'bhHeavy'], drive: ['fh', 'bh'], topspin: ['fhTop', 'bhOne'], slice: ['fhSlice', 'bhSlice'], drop: ['fhDrop', 'bhDrop'], lob: ['fhLob', 'bh'] }
export function camMatch({ slam, level = 'easy', fps = 30, infer = .075, off = .04, bias = 0, big = 1, tempo = 1, dist = 2.3, lefty = false, minutes = 12, seed = 1, each, ways = false, mix = ['drive', 'drive', 'topspin', 'slice'] }) {
  const no = () => {}, q = [], rnd = seeded(seed * 7919 + 3), norm = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73, tries = [], calls = {}; let done = null, now = null
  const sound = new Proxy({}, { get: (_, k) => k === 'say' ? (t, l, f) => { if (f) q.push(f) } : k === 'point' ? () => .5 : no })
  const hooks = new Proxy({}, { get: (_, k) => k === 'done' ? w => { done = w } : k === 'timed' ? ms => { if (now) now.ms = ms } : k === 'call' ? t => { calls[t] = (calls[t] || 0) + 1; if (now && /Too|Mist|That was/.test(t)) now.call = t } : no })
  const me = Object.assign(actor(1), { m: lefty ? -1 : 1, hitServe() {} }), g = new Game({ slam, me, opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level, mode: 'short', sound, hooks, camera: true })
  const r = new SwingReader({ lefty }); g.lag = infer + .045; const pics = []; let next = 0, act = null, key = null, i = 0, raisedAt = 0, hitWas = 0
  const finish = () => { if (now) { tries.push(now); now = null } }
  for (; i < 60 * 60 * minutes && done === null; i++) {
    const w = g.hitT; for (const f of q.splice(0)) f(); const t = g.t
    // the person: decides on what is on the screen
    if (g.phase === 'await' && g.server === 0) { if (!act || act.kind !== 'serve') { finish(); act = { kind: 'serve', p: -1.7, rate: 1, way: ways ? Math.floor(rnd() * 3) - 1 : 0 }; now = { want: 'serve', ev: null, way: act.way * me.m } } }
    else if (g.phase === 'toss' && g.server === 0 && act?.kind === 'serve' && !act.set) { act.set = true; act.end = t + g.tossAt - g.tossT + norm() * off + bias; act.rate = -act.p / Math.max(.2, act.end - t) }
    else if (g.phase === 'rally' && g.last === 1 && g.plan[0]) { const k = g.hitT
      if (k !== key && t - g.hitT > .2) { key = k; finish(); const p = g.plan[0], side = p.side, h = g.high, sm = h && h.t < p.t && rnd() < .8, shot = sm ? 'smash' : p.volley ? 'volley' : g.returning && !g.second ? 'chip' : mix[Math.floor(rnd() * mix.length)]
        const kind = sm ? 'smash' : p.volley ? side + 'Volley' : shot === 'chip' && side === 'fh' ? 'chip' : shot === 'chip' ? 'bhVolley' : CAN[shot][side === 'fh' ? 0 : 1]; act = { kind, err: norm() * off + bias, sm, way: ways ? Math.floor(rnd() * 3) - 1 : 0 }; now = { want: shot, side, way: act.way * me.m, ev: null, from: g.oppShot, bounce: h?.n, z: g.A[0].z, hy: h?.y } } }
    if (act && act.kind !== 'serve') { const tg = act.sm ? g.high || g.plan[0] : g.plan[0]; if (tg && g.last === 1 && !(act.p > -.12)) act.at = tg.t - g.lead - act.err; act.p = act.at === undefined ? -9 : (t - act.at) }
    else if (act) act.p += act.rate / 60
    if (act && act.p > 1) { act = null; }
    if (t >= next) { next = Math.max(next + 1 / fps, t); const p = act && act.p > -2 ? pose(act.kind, act.p, { tempo: act.kind === 'serve' ? 1 : tempo, big, way: act.way }) : pose('still', 0); pics.push({ at: t + infer + .045, t, lm: shoot(p, { dist, rnd, lefty }) }) }
    while (pics[0]?.at <= t) { const c = pics.shift(), e = r.feed(c.t, c.lm, 4 / 3, g.want()); const l = r.live
      if (e) { if (now && !now.ev) now.ev = e; else if (now) now.more = (now.more || 0) + 1; else calls.stray = (calls.stray || 0) + 1; g.swing(e) }
      if (l) { if (l.hop) g.hop(); r.chip = g.returning && !g.second; r.punch = !!g.plan[0]?.volley; r.loft = g.atNet(1); g.step = l.step; g.lean = Math.max(-.5, Math.min(.5, l.lean)) * me.m; g.side = l.pos; r.over = g.overhead; if (l.under) g.under(); if (l.raised) g.raise(); if (g.phase === 'query') g.both() } }
    g.A.forEach(a => a.update(1 / 60)); g.update(1 / 60); each?.(g, now)
    if (now && now.want !== 'serve' && !now.hit && g.last === 1 && g.phase === 'over' && !now.ev) now.gone = true
    if (now && g.last === 0 && g.hitT !== w) { now.hit = g.shot || (now.want === 'serve' ? 'serve' : 'mishit'); now.hitN = g.n }
    if (now?.hit && now.went === undefined && g.last === 0 && (g.t - g.hitT > .17 || g.phase === 'over')) now.went = g.went
    if (now?.hit && g.phase === 'over' && g.last === 0 && !now.out) now.out = g.why || 'over'
  }
  finish(); return { tries: tries.filter(t => t.ev || t.want !== 'serve'), calls, done, score: g.score, min: i / 3600 }
}
