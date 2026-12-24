import { Game } from '../src/game.js'
import { Mover } from '../src/gait.js'
globalThis.window = {}
// A stand-in body and silent sound, so whole matches run headless and fast.
export const actor = s => Object.assign(new Mover(), { s, m: 1, x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, tx: 0, tz: 0, by: null, wait: 0, stroll: 0, max: 7, mood: 0, place(x, z) { this.x = this.tx = x; this.z = this.tz = z }, swing() {}, update(dt) { this.travel(dt) } })
export function play(slam, level, skill, mode = 'short', size = 1, form) {
  const q = [], log = { rallies: [], lines: [], challenges: 0, faults: 0, serves: 0 }, no = () => {}
  let done = null, game
  const sound = new Proxy({}, { get: (_, k) => k === 'say' ? (t, l, f) => { if (f) q.push(f) } : k === 'point' ? () => .5 : no })
  const hooks = new Proxy({}, { get: (_, k) => k === 'done' ? w => { done = w } : k === 'umpire' ? t => log.lines.push(t) : k === 'speed' ? (w, v, s) => { if (s) log.serves++ } : k === 'call' ? t => { if (/FAU/.test(t)) log.faults++ } : k === 'replay' ? c => { if (c) log.challenges++ } : no })
  game = new Game({ slam, me: Object.assign(actor(1), { size }), opp: Object.assign(actor(-1), { size }), names: [{ say: 'Sam', call: 'Ms Sam' }, { say: 'Nadal', call: 'Mr Nadal' }], level, mode, sound, hooks, camera: false, form })
  let swung = null, errAt = -1, errV = 0, i = 0
  for (; i < 60 * 60 * 45 && done === null; i++) {
    const dt = 1 / 60; for (const f of q.splice(0)) f()
    game.A.forEach(a => a.update(dt)); const r0 = game.rally; game.update(dt)
    if (game.phase === 'over' && r0) { if (log.last !== game.rally + ':' + game.hitT) log.rallies.push(game.rally); log.last = game.rally + ':' + game.hitT }
    if (game.phase === 'await') { swung = null; game.raise() }
    if (game.phase === 'query' && Math.random() < .02) game.both()
    const want = game.want(), err = game.hitT === errAt && !(want === 'serve') ? errV : (errAt = game.hitT, errV = (Math.random() + Math.random() - 1) * skill)
    if (want === 'serve' && game.tossT > game.tossAt - .02 + (swung ??= err * .5)) { swung = null; game.swing({ type: 'serve', power: .5 }); }
    if (want && want !== 'serve' && game.plan[0].t - game.t < .06 + err) { game.aim = Math.random() * 1.6 - .8; game.swing({ type: want, power: .3 + Math.random() * .4, shot: game.returning && !game.second ? 'chip' : ['drive', 'topspin', 'slice'][Math.random() * 3 | 0] }) }
  }
  if (done === null) console.log('STALL', { phase: game.phase, server: game.server, rally: game.rally, tossT: game.tossT, tossAt: game.tossAt, last: game.last, b: game.ball, pts: game.score.pts, games: game.score.games, faults: log.faults, serves: log.serves, bounces: game.bounces, timers: game.timers.length, tail: log.lines.slice(-4) })
  return { ...log, done, score: game.score, min: i / 3600 }
}

/** One camera stroke inside the real rules: where does the ball land? */
export function oneShot(slam, { side = 'fh', shot = 'drive', aim = 0, power = .5, x = 1.5, m = 1, z = 11.5, e = 0, sure = true }) {
  const no = () => {}, sound = new Proxy({}, { get: () => no }), hooks = new Proxy({}, { get: () => no })
  const g = new Game({ slam, me: Object.assign(actor(1), { m }), opp: actor(-1), names: [{ say: 'A', call: 'A' }, { say: 'B', call: 'B' }], level: 'easy', mode: 'short', sound, hooks, camera: true })
  g.plan = [null, null]; g.phase = 'rally'; g.last = 1; g.rally = 4; g.A[0].place(x - (side === 'fh' ? .8 : -.7) * m, z + .4); Object.assign(g.ball, { x, y: 1, z, vx: 0, vy: 0, vz: 12, wx: 0, wy: 0, wz: 0 })
  if (shot === 'lob') g.A[1].place(0, -4)
  g.pending = { ev: { type: side, shot, aim, sure, power, prep: 1, hands: .1 }, e, side }; g.show = !sure; g.playerHit(); for (let i = 0; i < 12 && !sure; i++) g.update(1 / 60); return { went: g.went, ball: { ...g.ball }, line: g.line, shot: g.shot }
}
