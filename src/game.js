import * as THREE from 'three'
import { step, predict, solve, solveDrop, makeBall, speedOf, netHeight, COURT, R } from './physics.js'
import { Score, announce } from './score.js'
import { lane } from './swing.js'
const { abs, min, max, hypot, sign, random, exp } = Math
const gauss = () => (random() + random() + random() + random() - 2) * 1.0
const clamp = (v, a, b) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t
export const LEVELS = {
  easy: { label: 'Club', pace: [17, 22], serve: 31, run: 5.1, err: .8, miss: .15, window: .52, reach: 1.45, assist: .42, iq: .4 },
  normal: { label: 'Tour', pace: [22, 29], serve: 42, run: 6.1, err: .55, miss: .09, window: .34, reach: 1.2, assist: .18, iq: .75 },
  hard: { label: 'Champion', pace: [26, 35], serve: 53, run: 7.1, err: .36, miss: .05, window: .25, reach: 1, assist: 0, iq: .97 },
}
const WIDE = 3.05 // how far from the middle the left and right lanes run
const LATENCY = .09 // camera exposure + pose inference, until the real delay has been measured

/** Signed distance of a bounce inside the lines (metres); negative is out. The ball only has to touch. */
export function margin(x, z, side, box) {
  const zz = z * side, pad = .02
  if (box) { // box = sign of x the serve must land on
    const a = [[COURT.single - x * box, 'sideline'], [x * box + .025, 'centre line'], [COURT.service - zz, 'service line']]
    const m = a.reduce((p, q) => q[0] < p[0] ? q : p); return { m: m[0] + pad, line: m[1] }
  }
  const a = [[COURT.single - abs(x), 'sideline'], [COURT.half - zz, 'baseline']], m = a.reduce((p, q) => q[0] < p[0] ? q : p)
  return { m: m[0] + pad, line: m[1] }
}
/** How much a stroke is brushed, 0 flat to 1 everything: read off your arm, or what the key you pressed stands for. */
/** How fast a drive leaves, in metres a second, for how hard you swung: a lazy arm floats it back, a full one rips it. */
export const paceOf = p => p < .55 ? max(15, lerp(12, 31, p / .55)) : lerp(31, 45, (p - .55) / .45)
export const spinOf = (ev, shot) => ev.spin !== undefined && ev.steep !== undefined ? ev.shot === 'heavy' ? max(.85, ev.spin) : ev.spin : { heavy: 1, topspin: .6, lob: .6 }[shot] ?? .12
export class Game {
  constructor({ slam, me, opp, names, level, mode, sound, hooks, camera, first, form }) {
    Object.assign(this, { slam, names, sound, hooks, camera, L: { ...LEVELS[level], ...form }, surf: slam.surf })
    this.A = [me, opp]; this.score = new Score({ mode, first: first ?? (random() < .5 ? 0 : 1) })
    this.ball = makeBall(); this.show = false; this.t = 0; this.acc = 0; this.scale = 1; this.challenges = [3, 3]; this.tally = { fh: [0, 0], bh: [0, 0] }; this.habit = 0
    this.stats = [{ aces: 0, df: 0, win: 0, fast: 0, pts: 0 }, { aces: 0, df: 0, win: 0, fast: 0, pts: 0 }]
    this.plan = [null, null]; this.trail = []; this.timers = []; this.aim = 0; this.lean = 0; this.phase = 'intro'; this.early = this.lead = 0; this.drag = 1; this.step = 0; this.up = [false, false]; this.side = 0; this.wait = [{ t: 0, d: 0, on: false }, { t: .6, d: 0, on: false }]; this.spots = null
    this.A[0].max = level === 'easy' ? 8.5 : level === 'normal' ? 7.5 : 6.8; this.A[1].max = this.L.run; this.run0 = this.A[0].max
    this.A[0].place(0, 12.6); this.A[1].place(0, -12.6)
    const srv = names[this.score.server], fr = slam.lang === 'fr'
    this.sound.hush(false)
    this.speak([fr ? `Mesdames et messieurs, bienvenue sur le ${slam.arena}.` : `Ladies and gentlemen, welcome to ${slam.arena}.`,
      fr ? `${srv.call} au service. Jouez.` : `${srv.call} won the toss, and chose to serve. ${fr ? '' : 'Ready? Play.'}`], () => this.ready())
  }
  after(s, f) { this.timers.push({ t: this.t + s, f }) }
  speak(lines, done) {
    const l = Array.isArray(lines) ? [...lines] : [lines], id = this.sid = (this.sid || 0) + 1
    const next = () => { if (id !== this.sid || this.dead) return; const x = l.shift(); if (!x) return done?.(); this.hooks.umpire(x); this.sound.say(x, this.slam.lang, next) }
    next()
  }
  tr(en, fr) { return this.slam.lang === 'fr' ? fr : en }
  end() { this.dead = true; this.sid = -1; this.sound.silence?.() }

  // ---- serving -----------------------------------------------------------------------------
  ready(second = false) {
    const s = this.server = this.score.server, d = this.score.deuceSide, A = this.A, me = A[s], re = A[1 - s]
    this.phase = 'ready'; this.second = second; this.last = null; this.plan = [null, null]; this.pending = null; this.high = null; this.rally = 0; this.closeCall = null; this.show = false; this.up = [false, false]
    this.dx = (d ? 1 : -1) * me.s; this.box = -this.dx
    A.forEach(a => { a.mood = 0; a.stroke = null })
    this.toMarks()
    this.sound.hush(true); this.hooks.score(); this.hooks.prompt(null)
    if (!second && random() < .22) this.after(.3, () => { if (this.phase === 'ready') this.speak(random() < .6 ? this.tr('Quiet, please. Thank you.', "Silence, s'il vous plaît. Merci.") : this.tr('Ladies and gentlemen, please. The players are ready.', "Mesdames et messieurs, s'il vous plaît, les joueurs sont prêts.")) })
    if (this.score.matchPoint(0) || this.score.matchPoint(1)) this.hooks.banner(this.tr('Match point', 'Balle de match'))
    const settle = () => {
      if (!A.every((a, i) => a.there || this.wait[i].on) && this.t - at < 6) return this.after(.1, settle)
      this.phase = 'await'; this.hand = 'held'; if (s === 0) return this.hooks.prompt('serve')
      // the other player has a routine too: a few bounces, a look up, then the toss
      const n = second ? 1 : 2 + (random() * 3 | 0); for (let i = 0; i < n; i++) this.after(.5 + i * .8, () => this.dribble(.35))
      this.after(.5 + n * .8 + .55 + random() * .4, () => this.toss())
    }, at = this.t
    this.after(second ? 1.2 : 1.6, settle)
  }
  /** Stroll to where the next point starts. */
  toMarks() {
    if (this.score.winner !== null) return
    const s = this.score.server, d = this.score.deuceSide, me = this.A[s], re = this.A[1 - s], x = (d ? 1 : -1) * me.s
    const to = []; to[s] = { x: x * .75, z: 12.12 * me.s }; to[1 - s] = { x: -x * 3.1, z: 13.0 * re.s }
    this.A.forEach((a, i) => { const o = this.spots?.[i], p = to[i]; if (this.wait[i].on && o && abs(o.x - p.x) + abs(o.z - p.z) < .05) return; this.wait[i].on = false; a.walk(p.x, p.z) }) // already there and moving about: no need to walk back
    this.spots = to
  }
  /** Between points nobody stands still. Your player goes where you go, and when you do not move, both shift from side to side with small hops. */
  loiter(dt) {
    const calm = this.phase === 'over' || this.phase === 'ready' || this.phase === 'await' || this.phase === 'toss' && this.server === 1
    this.A.forEach((a, i) => {
      const w = this.wait[i], p = this.spots?.[i]; if (i && this.duel) return
      if (!calm || !p || this.server === i && this.phase === 'toss') { w.on = false; return }
      if (!w.on) { if (a.stroke || abs(a.tx - p.x) + abs(a.tz - p.z) > .05 || !a.there) return; w.on = true; w.m = 0; w.d = 0; w.t = .5; w.was = this.side; w.still = 1 }
      const serves = this.server === i && this.phase !== 'over', mine = i ? 0 : w.m += (clamp(this.side * 1.8, -1.7, 1.7) - w.m) * (1 - exp(-dt * 11))
      w.still = !i && abs(this.side - w.was) > .02 + .25 * dt ? 0 : w.still + dt; w.was = (w.was ?? 0) + (this.side - w.was) * (1 - exp(-dt * 8))
      if (!serves && (w.t -= dt) < 0 && !(this.phase === 'toss' && this.tossT > .35)) { // the last hop is over before the ball is struck
        w.t = 1.05 + .35 * abs(Math.sin(this.t * 1.7 + i * 2)); if (w.still > .7) { w.d = w.d > 0 ? -.17 : .17; a.skip?.() } }
      if (serves || w.still < .1) w.d = 0
      const lo = serves ? sign(p.x) * .2 : null; let x = p.x + mine + w.d; if (lo !== null) x = sign(p.x) * clamp(x * sign(p.x), .2, 3.7) // a server stays on the right side of the mark
      a.drift(x, p.z)
    })
  }
  /** Bounce the ball before serving. push: how hard the hand sends it down, 0 to 1. */
  dribble(push = .4) {
    const b = this.ball; if (this.phase !== 'await') return
    const h = this.A[this.server].tossHand?.(); if (this.hand !== 'held' && !(h && b.vy > -1 && abs(b.y - h.y) < .3)) return
    this.hand = 'down'; b.vy = -(2.4 + push * 3.2); b.vx = b.vz = 0; this.bn = 0; this.A[this.server].dribble?.()
  }
  hold(dt) { // the ball lives in the free hand; pushed down it bounces, and comes back when it meets the hand
    const a = this.A[this.server], b = this.ball, h = a.tossHand?.(); if (!h) return
    this.show = true
    if (this.hand === 'held') { b.wx = b.wz = 0; Object.assign(b, h, { vx: 0, vy: 0, vz: 0 }); return }
    b.vy -= 9.81 * dt; b.y += b.vy * dt; const k = 1 - exp(-dt * 9); b.x += (h.x - b.x) * k; b.z += (h.z - b.z) * k; b.wx = 9 * a.s
    if (b.y < R) { b.y = R; b.vy = abs(b.vy) * .78; this.bn++; this.sound.bounce(this.slam.kind, a.s < 0, 0, abs(b.vy) / .78); this.hand = 'up' }
    if (this.hand === 'up' && (abs(b.y - h.y) < .06 + abs(b.vy) * dt || this.bn > 3 || b.vy < 0 && b.y > .25 && h.y - b.y < .5)) { this.hand = 'back'; this.from = { x: b.x, y: b.y, z: b.z }; this.bk = 0 }
    if (this.hand === 'back') { this.bk = min(1, this.bk + dt * 12); for (const c of 'xyz') b[c] = lerp(this.from[c], h[c], this.bk); if (this.bk >= 1) this.hand = 'held' }
  }
  toss(wind = this.camera && this.server === 0 ? .16 : .66) {
    if (this.phase !== 'await' || this.server === 0 && this.hand && this.hand !== 'held') return
    const a = this.A[this.server]; a.go(a.x, a.z)
    this.phase = 'toss'; this.tossT = -wind; this.show = true
    const T = .98, y0 = 1.75, yc = .46 + 2.3 * (a.size ?? 1) // contact on the way down, at full stretch for this player
    Object.assign(this.ball, makeBall(), { x: a.x - .12 * a.s * a.m, y: y0, z: a.z - .38 * a.s, vx: .14 * a.s * a.m / T, vz: -.04 * a.s / T, vy: (yc - y0 + .5 * 9.81 * T * T) / T })
    this.served = false; this.held0 = false; if (!wind && a.tossHand) { Object.assign(this.ball, a.tossHand()); this.held0 = true }
    this.tossAt = T; this.sc = { x: this.ball.x + .14 * a.s * a.m, y: yc, z: this.ball.z - .04 * a.s }; if (this.held0) Object.assign(this.sc, { x: a.x + .02 * a.s * a.m, z: a.z - .42 * a.s })
    if (this.server === 0 && this.camera && a.loadServe) a.loadServe(T + wind, this.sc); else if (this.server === 1 || !this.camera) a.swing('sv', T + wind, this.sc)
    if (this.server === 1) this.hooks.prompt(this.second ? 'attack' : 'chip')
    if (this.server === 1) this.after(T + wind, () => this.phase === 'toss' && this.oppServe())
    else this.hooks.prompt('swing-serve')
  }
  oppServe() {
    const L = this.L, sp = this.second ? L.serve * .74 : L.serve * (.9 + random() * .16), wide = random()
    const bhAt = -this.A[0].m * this.box > 0 ? 3.4 : .6, x = this.box * (wide < .3 + this.L.iq * .3 ? bhAt : wide < .85 ? 4 - bhAt : 2), e = this.second ? .45 : 1.05
    this.strike(1, { x: x + gauss() * e, z: (this.second ? 5.2 : 5.75) + gauss() * e }, sp, this.second ? 330 : 130, { from: this.sc, margin: .05, pow: .8 })
  }
  // ---- the camera's delay ------------------------------------------------------------------
  /** Seconds between a movement and the game hearing of it, less your own habit of swinging early (+) or late (-). */
  get lat() { return this.camera ? clamp(this.lag ?? LATENCY, .04, .34) - (this.bias || 0) : 0 }
  /** What you see runs a touch ahead of what is true, by the camera's delay, so a swing that looks on time is on time. */
  leadAt(left) {
    const L = this.early, D = this.flight; if (!L || left > D) return 0
    if (left > L) { const u = (D - left) / (D - L); return L * u * u * (3 - 2 * u) }
    return L * max(0, (left + L / 4) / (L * 1.25)) // it slows through the hitting zone while the swing arrives
  }
  /** The ball as it should be drawn. */
  get view() {
    const b = this.ball, k = this.lead || 0, P = this.path; if (k < .002 || !P || this.phase !== 'rally' || this.last !== 1 || this.netTouch) return b
    const f = (this.t - this.hitT + k) * 120 - 1, i = Math.floor(f), p = P[i], q = P[i + 1]; if (!p || !q) return b
    return { ...b, x: lerp(p.x, q.x, f - i), y: lerp(p.y, q.y, f - i), z: lerp(p.z, q.z, f - i) }
  }
  /** Where the ball will be drawn a moment from now, for a camera that has to be there in time. */
  soon(s) {
    const P = this.path; if (P && this.phase === 'rally' && this.last === 1 && !this.netTouch) return P[clamp(Math.round((this.t - this.hitT + (this.lead || 0) + s) * 120 - 1), 0, P.length - 1)] || null
    const b = this.ball; return { x: b.x + b.vx * s, y: max(0, b.y + b.vy * s - 4.9 * s * s), z: b.z + b.vz * s }
  }
  // ---- input -------------------------------------------------------------------------------
  want() {
    if (this.phase === 'toss' && this.server === 0 && this.tossT > .42) return 'serve'
    if (this.phase === 'rally' && this.last === 1 && !this.pending) { const p = this.plan[0]; if (p && p.t - this.t < this.L.window + .25) return p.side }
    return null
  }
  /** A ball is about to pass at smashing height. */
  get overhead() { return this.phase === 'rally' && this.last === 1 && !this.pending && !!this.high && abs(this.high.t - this.t) < this.L.window + .2 }
  /** Racquet up under a high ball: move to meet it in the air. */
  under() { const h = this.high; if (this.phase === 'rally' && this.last === 1 && !this.pending && h && h.t > this.t && !h.go) { h.go = true; const T = h.t - this.t; this.A[0].go(h.ax, h.az, T); if (this.camera) { this.flight = T; this.early = clamp(.02 + this.lat, 0, min(.22, T * .3)) } } }
  /** What you are about to hit, on the bounce, in the air or above your head. */
  /** What the closing ring closes on: the ball you are about to meet, or your own toss at full stretch. */
  get cue() { return this.phase === 'toss' && this.server === 0 && !this.served ? { x: this.sc.x, y: this.sc.y, z: this.sc.z, t: this.t + this.tossAt - this.tossT, serve: true } : this.target }
  get target() { return this.phase === 'rally' && this.last === 1 ? this.high?.go && this.high.t > this.t - .05 ? this.high : this.plan[0] : null }
  raise() { if (this.phase === 'await' && this.server === 0) this.toss() }
  swing(ev) {
    const cam = this.camera, lat = this.lat + (ev.ago || 0), slow = cam ? lat - LATENCY : 0 // slow: how much further behind this camera is than a quick one
    this.sound.whoosh(ev.power); this.hooks.swing(ev.power)
    if (this.phase === 'toss' && this.server === 0) {
      if (this.served) return // the racquet is already on its way up
      const lead = cam ? .06 : 0 // the camera sees the arm go a moment before the racquet meets the ball
      this.hooks.timed?.((this.tossAt - this.tossT + lat - lead) * 1000)
      const e = (this.tossT - lat + lead - this.tossAt) / .3, q = max(0, 1 - e * e), b = this.ball
      if (b.y < 1.75 - clamp(slow, 0, .2) * 3 || abs(e) > 1.35) { this.hooks.call(this.tr('Mistimed', 'Raté'), 'soft'); return }
      const a = this.A[0], up = cam && a.hitServe ? .15 : 0, c = { x: b.x + b.vx * up, y: clamp(b.y + b.vy * up - 4.9 * up * up, 2.05, 2.85), z: b.z + b.vz * up }; this.served = true
      if (cam) a.hitServe ? a.hitServe(up, c) : a.swing('sv', 0, c) // out of the trophy pose and up to the ball
      const p = ev.power * (this.second ? .72 : 1), sp = lerp(27, 58, p) * (.82 + .18 * q), miss = (1 - q) * 1.9 + p * p * .55 * (1 - this.L.assist * .6)
      const m = this.A[0].m, ax = () => { const w = cam ? lane(ev.aim) : null; return w === null ? this.box * clamp(2.1 + (this.aim + this.lean * 1.6) * this.box * 1.5, .5, 3.6) : this.box * clamp(2.1 - w * m * this.box * 1.45, .65, 3.55) } // your arm picks wide, the body or the T
      // late contact drops into the net, early contact sails long
      const drift = e < 0 ? -1.5 * max(0, -e - .45) : 1.6 * max(0, e - .45)
      const go = () => { this.served = false; this.strike(0, { x: ax() + gauss() * miss * .8, z: -(5.2 - drift + gauss() * miss) }, sp, 120 + (1 - p) * 170, { from: c, margin: e > .85 ? null : .04, pow: p }) }
      if (up) this.after(up, () => { if (this.phase === 'toss' && this.served) go() }); else go()
      return
    }
    if (this.phase !== 'rally' || this.last !== 1 || this.pending) return
    if (ev.shot === 'smash') {
      const h = this.high, a = this.A[0], b = this.ball, left = h ? h.t - this.t : 9
      if (h && left < this.L.window + .2 && left > -.12 - (ev.ago || 0) - max(0, slow) && hypot(b.x + b.vx * max(0, left) - a.x, (b.z + b.vz * max(0, left) - a.z) * .8) < this.L.reach + .5) {
        const wait = clamp(left, cam ? .055 : 0, .3); this.pending = { t: this.t + wait, ev, e: clamp((left - (h.go ? this.early : 0) + lat - .06) / (this.L.window * .75), -1, 1), side: h.side, smash: true }; this.hooks.timed?.((left - (h.go ? this.early : 0) + lat - .06) * 1000)
        return a.swing('sv', wait, left > .02 ? h : b, null, ev.power)
      }
      ev = { ...ev, shot: 'drive', low: true } // nothing up there: chopping down at a low ball
    }
    const p = this.plan[0]; if (!p) return
    if (ev.low && p.t - this.t < this.L.window) ev.type = p.side
    const left = p.t - this.t, w = this.L.window, seen = left - this.early, begun = seen + slow // seen: before the ball looked to arrive. begun: when the arm really started
    const a = this.A[0], b = this.ball
    if (ev.type !== p.side) { // moving the wrong way: early on it is a take-back, at the ball it is the wrong stroke
      if (begun > .16) return
      ev = { ...ev, wrong: true }
    } else if (begun > w) { // a full stroke at nothing. Club players may recover from it, nobody else does
      if (this.L.assist < .3 && begun < w + .14 && ev.power > .3) { this.plan[0] = null; this.shot = null; this.hooks.timed?.(begun * 1000); this.hooks.call(this.tr('Too early', 'Trop tôt'), 'soft'); this.note(p.side, 1); a.swing(p.side, 0, null, null, ev.power) }
      return
    }
    const wait = left < -.02 ? 0 : clamp(left, cam ? .08 : 0, .3) // a late one is met at once, before the ball is gone; the camera gets a last look at where the swing is going before contact
    if (left < -.02) { // late: only if the ball is still in reach
      const dz = (b.z - a.z) * a.s, dx = abs(b.x - a.x)
      if (dz > .55 + this.L.assist + (ev.ago ? .8 : cam ? .6 : 0) || dx > this.L.reach + .3 || b.y > 2.6) { if (cam && !ev.wrong && this.toldAt !== this.hitT) { this.toldAt = this.hitT; this.hooks.timed?.((seen + lat - .06) * 1000); this.hooks.call(this.tr('Too late', 'Trop tard'), 'soft') } return }
    }
    const e = clamp((seen + lat - .06) / (w * .75), -1, 1)
    if (!ev.wrong) this.hooks.timed?.((seen + lat - .06) * 1000)
    this.pending = { t: this.t + wait, ev, e, side: p.side, volley: p.volley }
    const c = left > .02 ? p : b; a.swing(p.side, wait, c, { x: 0 }, ev.power, p.volley ? 'volley' : this.camera && (ev.prep ?? 1) < .34 ? 'basic' : ev.shot === 'lob' && !this.atNet(1) ? 'topspin' : ev.shot)
  }
  /** A lob only makes sense over somebody who is at the net, or on the way in. */
  atNet(i) { const a = this.A[i]; return min(abs(a.z), abs(a.tz)) < 8.6 }
  /** A first serve is coming and it is yours to return. */
  get returning() { return this.phase === 'rally' && this.last === 1 && this.rally === 1 }
  hop() { this.hopT = this.t; this.A[0].split?.() }
  /** Real footwork: a split step as they strike and a step toward the ball make your player quick. Flat feet make them late. */
  feet() {
    if (!this.camera) return
    const a = this.A[0], L = this.L, cost = 1 - L.assist, d = a.tx - a.x, live = this.phase === 'rally' && this.last === 1
    const split = abs((this.hopT ?? -9) - (this.oppT ?? 0)) < .38, step = abs(this.lean) > .1 && sign(this.lean) === sign(d) || abs(d) < .5
    a.max = this.run0 * (live ? (split ? 1.08 : 1 - .16 * cost) * (step ? 1.05 : 1 - .26 * cost) : 1)
    if (live && split && !this.splitSaid) { this.splitSaid = true; this.hooks.split?.() }
  }
  /** What the other side of the net has learned about each wing. */
  note(side, bad) { const t = this.tally[side]; t[0] = t[0] * .9 + 1; t[1] = t[1] * .9 + bad }
  playerHit() {
    this.plan0 = this.pending.side; const { ev, e, side, smash, volley } = this.pending, a = this.A[0], b = this.ball, As = this.L.assist; this.pending = null
    if (hypot(b.x - a.x, (b.z - a.z) * .8) > this.L.reach + .55 || b.y > (smash ? 3.1 : 2.7)) return
    if (smash) return this.smash(ev, e)
    if (ev.low) { this.shot = 'drive'; this.heat = 0; this.note(side, 1); return this.strike(0, { x: gauss() * 2, z: -8 }, 24, 0, { margin: null, pow: ev.power }) }
    if (ev.wrong) { // forehand swing at a backhand ball: air, or the frame
      this.note(side, 1); this.hooks.call(side === 'bh' ? this.tr('That was a backhand', "C'était un revers") : this.tr('That was a forehand', "C'était un coup droit"), 'soft')
      if (random() < .5) return
      this.shot = null; this.heat = 0; return random() < .5 ? this.strike(0, { x: gauss() * 3, z: -9 }, 13, 0, { margin: null, pow: .2 }) : this.strike(0, { x: sign(gauss()) * (6 + random() * 3), z: -(8 + random() * 5) }, 25, -60, { margin: .2, pow: .2 })
    }
    if (volley) return this.volley(ev, e, side)
    // No shoulder turn, no free hand, no take-back: the ball just goes back, soft and down the middle.
    const prep = this.camera && !(this.returning && !this.second) ? clamp(ev.prep ?? 1, 0, 1) : 1, plain = prep < .34 && ev.shot !== 'drop' // a drop shot is meant to be short: disguise, not a wind-up
    this.spun = 0; let fly = null; const q = 1 - abs(e) ** 1.6, pull = side === 'fh' ? -1 : 1, full = lerp(.45, 1, clamp((prep - .2) / .5, 0, 1)), pw = ev.power * full
    const shot = plain ? 'basic' : ev.shot === 'lob' && !this.atNet(1) ? 'topspin' : ev.shot || 'drive', hardOf = p => clamp((p - .62) / .3, 0, 1) * (shot === 'slice' || shot === 'drop' || shot === 'lob' ? 0 : 1), hard = hardOf(pw)
    const swung = this.camera && ev.aim != null, way = this.way(ev) // your own swing says where: left, middle or right. Timing only nudges it.
    const free = swung ? clamp((way * WIDE + e * .35) * pull * a.m, -3.7, 3.7) : this.camera ? clamp(e * pull * a.m * 2.6 + this.lean * 5, -3.7, 3.7) : clamp(this.aim * 3.8, -3.8, 3.8)
    // The harder the swing, the smaller the timing window. Outside it, early flies out and late finds the net.
    // Attacking the wrong ball costs more: low, stretched, off a heavy shot, or from well behind the baseline.
    const tough = clamp((.75 - b.y) * 1.1, 0, .4) + clamp((abs(b.x - a.x) - .95) * .6, 0, .35) + clamp((speedOf(b) - 15) * .035, 0, .35) + clamp((a.z * a.s - 13) * .12, 0, .3) - clamp((10.5 - b.z * a.s) * .09, 0, .3)
    const loose = side === 'bh' && this.camera && !a.one && ev.hands > .5 ? .22 : 0 // a two-hander needs both hands on it
    const ret = this.returning, first = ret && !this.second, compact = shot === 'chip' || shot === 'slice' || shot === 'drop' || pw < .4
    // First serve: block it back with a short chip. A full swing has no time to arrive. Second serve: step in.
    const kR = first ? (compact ? 1.3 : lerp(.3, .62, As * 2)) : ret ? 1.15 : 1, limitOf = h => kR * clamp((lerp(.8, .26, h) + As * lerp(.3, .14, h)) * (1 - tough * lerp(.35, .75, h)) - loose, .1, 1), limit = limitOf(hard), miss = abs(e) > limit && random() < .72 + hard * .28
    this.note(side, miss ? 1 : 0); this.habit = this.habit * .7 + sign(free) * .3
    this.shot = shot; this.heat = miss ? 0 : hard * q
    if (miss) {
      const late = e < 0, wide = !late && random() < .4
      if (late) this.strike(0, { x: free, z: -9 }, shot === 'drop' ? 12 : lerp(20, 34, pw), 60, { margin: null, pow: pw })
      else this.strike(0, wide ? { x: sign(free || pull) * (4.35 + random() * (.5 + hard)), z: -9.4 } : { x: free, z: -(12.15 + random() * (.7 + hard * 1.6)) }, max(25, lerp(20, 44, pw)), 90, { margin: .12, pow: pw })
    } else if (shot === 'drop') this.strike(0, { x: free + gauss() * .3, z: -(1.9 + (1 - q) * 2.2 + random() * .6) }, 0, -(300 - 90 * (1 - q)), { drop: true, margin: .12 + (1 - q) * .45, pow: .12 }) // clean: low over the tape and dead. Loose: it floats and sits up
    else if (shot === 'basic') this.strike(0, { x: free * .35 + gauss() * .7, z: -clamp(6.9 + gauss() * 1.1, 4.6, 10.5) }, 15.5 + pw * 6, 60, { margin: .35, pow: .22 })
    else if (shot === 'chip' || first && compact) this.strike(0, { x: free * .8 + gauss() * (.3 + (1 - q) * .9), z: -clamp(9 + gauss() * (.6 + (1 - q)), 6.6, 11.7) }, clamp(speedOf(b) * .85 + 7, 17, 25), -170, { margin: .12, pow: .35 })
    else if (shot === 'slice') this.strike(0, { x: free + gauss() * (.25 + (1 - q) * .8), z: -clamp(8.4 + pw * 1.6 + gauss() * (.5 + (1 - q)), 6.5, 11.7) }, lerp(16, 25, pw), -230, { margin: .1, pow: pw * .7 })
    else if (shot === 'lob') this.strike(0, { x: free * .7 + gauss() * .5, z: -(10.4 + gauss() * (.4 + (1 - q))) }, 17, 160, { margin: .16, lob: true, pow: pw })
    else {
      const sd = (1 - q) * 1.2 * (1.15 - As) + .16, heat = this.heat
      // a clean, full-blooded hit is pushed out toward the line and leaves the other player standing
      const x = lerp(free, sign(free || pull) * max(abs(free), 3.1), hard * q * .8 * (swung ? abs(way) : 1))
      // Flat skims the tape, fast. The more the ball is brushed the higher it goes over, the harder it dips and the more it kicks.
      fly = (sp, p = pw) => ({ speed: paceOf(p) * (.8 + .2 * q) + max(heat, clamp((p - .72) / .28, 0, 1) * q * .75) * 11 + (1 - sp) * 4 * p - sp * 7 * p, top: lerp(110, 430, sp) + 130 * p, margin: lerp(.08, 1.75, sp ** 1.6) })
      this.spun = spinOf(ev, shot); const f = fly(this.spun)
      this.strike(0, { x: clamp(x + gauss() * sd, -3.98 - (1 - q), 3.98 + (1 - q)), z: -clamp((pw < .5 ? lerp(5.2, 9.15, pw * 2) : 7.8 + pw * 2.7) + gauss() * sd, 5.4, 11.6 + (1 - q) * .7) }, f.speed, f.top, { margin: f.margin, pow: pw })
    }
    if (swung || fly && this.camera) this.steer(ev, swung ? pull * a.m * (shot === 'basic' ? .35 : shot === 'chip' || first && compact ? .8 : shot === 'lob' ? .7 : 1) : 0, fly, { full, e, wild: p => abs(e) > limitOf(hardOf(p)) && random() < .72 + hardOf(p) * .28 })
    this.hooks.timing(e)
  }
  /** The lane read so far: until the arm has shown where it goes, the middle. */
  way(ev) { return ev.sure ? lane(ev.aim) || 0 : 0 }
  /**
   * The arm only shows where it is going as it reaches through the ball, a few hundredths of a second after the racquet meets it.
   * So the ball leaves toward the middle and is turned into its lane before it has gone two or three metres.
   */
  steer(ev, k, fly, more) { this.turning = ev.sure || !this.aimed || this.aimed.margin === null ? null : { ev, k, fly, hit: this.hitT, pw: ev.power, ...more } }
  settle() {
    const s = this.turning; if (s.hit !== this.hitT || this.last !== 0 || this.phase !== 'rally' || this.bounces) return this.turning = null
    if (s.fly) this.A[0].finish?.(s.ev.shot); if (!s.ev.sure && this.t < s.hit + .15) return
    this.turning = null; const w = lane(s.ev.aim) || 0, b = this.ball, q = this.aimed, kind = s.ev.shot === 'lob' ? 'topspin' : s.ev.shot, sp = s.fly ? spinOf(s.ev, kind) : 0, up = s.fly ? s.ev.power - s.pw : 0, more = s.fly && (up > .06 || abs(sp - this.spun) > .08 || kind !== this.shot); if (!(w && s.k) && !more || b.z < .7) return
    // The racquet was still speeding up at the ball: only now is it known how hard you really went for it. A full swing with the timing off goes wrong like any other.
    if (up > .06 && s.wild(s.ev.power * s.full)) { const p = s.ev.power * s.full, f = { x: b.x, y: max(.25, b.y), z: b.z }, late = s.e < 0; this.heat = 0; this.note(this.plan0 || 'fh', 1)
      const to = { x: q.to.x + w * s.k * WIDE, z: late ? -9 : -(12.3 + random() * (.7 + p * 1.6)) }, v = lerp(24, 42, p); Object.assign(b, solve(f, to, v, late ? 60 : 90, { margin: late ? -9 : .12 })); if (late) b.vy -= v * .075; this.lined(0, q.from, to); return this.turned() }
    if (more) { const f = s.fly(sp, up > .06 ? s.ev.power * s.full : undefined); this.spun = sp; this.shot = this.lastShot = kind; q.top = f.top; q.margin = f.margin; q.speed = f.speed }
    const to = { x: clamp(q.to.x + w * s.k * WIDE, -max(3.98, abs(q.to.x)), max(3.98, abs(q.to.x))), z: q.to.z }, f = { x: b.x, y: max(.25, b.y), z: b.z }
    Object.assign(b, q.drop ? solveDrop(f, to, q.top, q.margin, this.surf) : solve(f, to, more ? min(q.speed, speedOf(b) + 3 + 9 * clamp(up / .3, 0, 1)) : speedOf(b), q.top, { margin: more ? min(q.margin, .3 + f.z * .14) : q.margin, lob: q.lob }))
    this.lined(0, q.from, to); this.turned()
  }
  turned() { this.planFor(1); this.hooks.speed(0, this.lastKmh, false, this.shot, this.line) }
  /** Out of the air: a short punch does it. The bigger the swing, the more of them you miss. */
  volley(ev, e, side) {
    const a = this.A[0], b = this.ball, As = this.L.assist, q = 1 - abs(e) ** 1.6, pw = ev.power, pull = side === 'fh' ? -1 : 1, v = speedOf(b), soft = ev.shot === 'drop', lob = ev.shot === 'lob' && this.atNet(1), big = soft ? 0 : clamp((pw - .45) / .4, 0, 1)
    const swung = this.camera && ev.aim != null, free = swung ? clamp((this.way(ev) * WIDE + e * .3) * pull * a.m, -3.7, 3.7) : this.camera ? clamp(e * pull * a.m * 1.6 + this.lean * 5, -3.7, 3.7) : clamp(this.aim * 3.8, -3.8, 3.8)
    const tough = clamp((.8 - b.y) * .8, 0, .35) + clamp((abs(b.x - a.x) - .9) * .5, 0, .3) + clamp((v - 16) * .025, 0, .3), miss = abs(e) > clamp((lerp(1.05, .5, big) + As * .3) * (1 - tough * .8), .15, 1) && random() < .7 + big * .25
    this.note(side, miss ? 1 : 0); this.shot = soft ? 'drop' : lob ? 'lob' : 'volley'; this.heat = miss || soft ? 0 : clamp((b.y - .8) * .9, 0, 1) * q * min(1, pw * 1.5)
    if (miss) e < 0 || random() < .4 ? this.strike(0, { x: free, z: -7 }, lerp(14, 24, pw), 0, { margin: null, pow: pw * .6 }) : this.strike(0, { x: free, z: -(12.2 + random() * 1.8) }, 25, 0, { margin: .12, pow: pw * .6 })
    else if (soft) this.strike(0, { x: free + gauss() * .3, z: -(1.8 + (1 - q) * 2 + random() * .5) }, 0, -(220 - 80 * (1 - q)), { drop: true, margin: .1 + (1 - q) * .4, pow: .1 })
    else if (lob) this.strike(0, { x: free * .7 + gauss() * .5, z: -(10.2 + gauss() * (.4 + (1 - q))) }, 14, 60, { margin: .16, lob: true, pow: .25 })
    else this.strike(0, { x: clamp(free + gauss() * (.2 + (1 - q) * .7), -3.98, 3.98), z: -clamp(8 + pw * 2.4 + gauss() * (.35 + (1 - q)), 5.2, 11.5) }, 14 + pw * 12 + v * .2, -90, { margin: .1, pow: .25 + pw * .4 })
    if (swung) this.steer(ev, pull * a.m * (lob ? .7 : 1))
    this.hooks.timing(e)
  }
  smash(ev, e) {
    const q = 1 - abs(e) ** 1.6, pw = max(.35, ev.power), miss = abs(e) > lerp(.72, .5, pw) + this.L.assist * .3 && random() < .85, free = this.camera && ev.aim != null ? clamp((lane(ev.aim) * WIDE + e * .3) * -this.A[0].m, -3.6, 3.6) : this.camera ? clamp(e * -this.A[0].m * 2 + this.lean * 6, -3.6, 3.6) : clamp(this.aim * 3.8, -3.8, 3.8)
    this.shot = 'smash'; this.heat = miss ? 0 : (.6 + .4 * pw) * q
    if (miss) e < 0 ? this.strike(0, { x: free, z: -8 }, 30, 0, { margin: null, pow: pw }) : this.strike(0, { x: free, z: -(12.3 + random() * 2) }, 38, 0, { margin: .1, pow: pw })
    else this.strike(0, { x: clamp(free + gauss() * .5, -3.9, 3.9), z: -clamp(8 + gauss() * (.7 + (1 - q)), 5.5, 11.6) }, lerp(30, 52, pw) * (.85 + .15 * q), 60, { margin: .1, pow: min(1, pw + .15) })
    this.hooks.timing(e)
  }
  // ---- ball --------------------------------------------------------------------------------
  strike(who, to, speed, top, { from, margin = .12, lob, drop, pow = .5 } = {}) {
    const f = from || { x: this.ball.x, y: max(.25, this.ball.y), z: this.ball.z }
    const serve = this.phase === 'toss'
    if (drop) speed = 12; Object.assign(this.ball, drop ? solveDrop(f, to, top, margin ?? 0, this.surf) : solve(f, to, speed, top, { margin: margin ?? -9, lob }))
    this.turning = null; this.aimed = { to, top, margin, lob, drop, from: f.x }; this.lined(who, f.x, to, serve)
    if (margin === null) this.ball.vy -= speed * .075 // into the tape
    this.struck(who, serve, pow)
  }
  /** In words and as left (-1), middle (0) or right (1), as you see it from behind your player. */
  lined(who, x, to, serve) {
    const hs = this.A[who].m * (who ? -1 : 1) * (this.plan0 === 'bh' ? -1 : 1), from = abs(x) < .5 ? hs : sign(x)
    if (serve) { const d = to.x * this.box; this.line = d > 2.8 ? 'wide' : d < 1.4 ? 'tee' : 'body'; this.went = this.line === 'body' ? 0 : this.line === 'wide' ? this.box : -this.box }
    else { this.went = abs(to.x) < 1.25 ? 0 : sign(to.x); this.line = !this.went ? 'mid' : this.went === from ? 'line' : 'cross' }
  }
  /** The ball has just left a racquet, with its flight already decided. */
  struck(who, serve, pow) {
    this.phase = 'rally'; this.last = who; this.bounces = 0; if (who || serve) this.spun = 0; this.serveLive = serve; this.netTouch = false; this.rally++; this.hitT = this.t
    this.trail = []; this.hooks.prompt(null)
    const kmh = Math.round(speedOf(this.ball) * 3.6); this.lastKmh = kmh; this.lastShot = serve ? 'serve' : who === 0 ? this.shot : this.oppShot; this.hooks.speed(who, kmh, serve, who === 0 && !serve ? this.shot : null, this.line); if (serve) this.serveKmh = kmh; this.stats[who].fast = max(this.stats[who].fast, kmh)
    this.sound.hit(pow, who === 1, clamp(this.ball.x / 6, -1, 1))
    this.sound.grunt(who, serve ? .55 + pow * .45 : pow * (1 + (this.A[who].lunge || 0) * .5) + this.rally * .015, clamp(this.ball.x / 6, -1, 1)); if (who === 1) { this.oppT = this.t; this.splitSaid = false } if (who === 0 || !this.camera) this.A[1 - who].split?.()
    // On camera only you decide to go in: after any ball, short or not, you go back unless you have walked closer. With a mouse a truly short ball takes you in.
    const h = this.A[who], deep = this.ball.z * h.s; this.up[who] = who ? !serve && (deep < 7 || !!this.charge) : this.camera ? this.came : !serve && deep < 6.4; this.charge = false
    this.recover = this.t + (serve ? .55 : .3); this.rec = () => this.home(who); h.go(h.x + (h.vx || 0) * .16, h.z + (serve ? -.42 * h.s : (h.vz || 0) * .16)); this.planFor(1 - who)
    if (this.rally > 9 && this.rally % 5 === 0) this.sound.ooh(.25)
  }
  /** Have you really walked in? A clear step closer that you stay with, not a wobble of the picture; and until you step back again, you are in. */
  walkIn(dt) { this.inFor = this.step > (this.came ? .08 : .19) ? (this.inFor || 0) + dt : 0; this.came = this.inFor > (this.came ? 0 : .5) }
  /** Back to where the next ball is best met from: behind the baseline, or up at the net. */
  home(i) { const h = this.A[i]; if (this.up[i]) h.go(clamp(this.ball.x * .3, -1.3, 1.3), 3.5 * h.s); else h.go(i ? h.x * .3 + this.habit * this.L.iq * .9 : h.x * .35, 12.7 * h.s) }
  planFor(i) {
    const a = this.A[i], s = a.s, S = predict(this.ball, this.surf); let best = null
    const first = S.find(p => p.n === 1), short = first && first.z * s < 5.6 && first.z * s > 0, long = first && margin(first.x, first.z, s, this.serveLive ? this.box : 0).m < -.25
    for (const p of S) {
      if (p.n !== 1 || p.y < (short ? .22 : .4) || p.y > 1.9 || p.z * s < (short ? .9 : 5) || p.z * s > 17.5) continue
      const right = p.x * s * a.m, side = right > a.x * s * a.m - .2 ? 'fh' : 'bh', ax = p.x - (side === 'fh' ? 1.1 : a.one ? -.92 : -.86) * s * a.m, az = p.z + (side === 'bh' && a.one ? .62 : .42) * s
      const need = hypot(ax - a.x, az - a.z), can = a.max * max(0, p.t - (i ? .22 + (this.heat || 0) * .3 : .05)) * .93
      const c = abs(p.y - 1) * 1.1 + max(0, need - can) * 4 + (short ? 0 : abs(p.z * s - 12.4) * .12) + p.t * .25 + (p.vy > 0 ? .25 : 0)
      if (!best || c < best.c) best = { c, x: p.x, y: p.y, z: p.z, dt: p.t, t: this.t + p.t, side, ax, az, short: need - can }
    }
    // up at the net: take it before it lands, if it can be reached
    if ((this.up[i] || a.z * s < 8) && !this.serveLive && this.rally > 1) {
      let air = null; for (const p of S) {
        if (p.n || p.z * s < .9 || p.z * s > 8.5) continue
        const over = i === 1 && p.vy < 0 && p.y > 2 && p.y < 2.65; if (!over && (p.y < .28 || p.y > 2)) continue
        const side = p.x * s * a.m > a.x * s * a.m - .1 ? 'fh' : 'bh', ax = p.x - (over ? .22 : side === 'fh' ? .78 : -.66) * s * a.m, az = p.z + (over ? .3 : .56) * s, need = hypot(ax - a.x, az - a.z), can = a.max * max(0, p.t - (i ? .2 + (this.heat || 0) * .2 : .04)) * .93 + .3
        const c = abs(p.y - (over ? 2.35 : 1.25)) * .9 + max(0, need - can) * 4 + need * .25 + p.z * s * .06 + max(0, .45 - p.t) * 3 - (over ? .4 : 0)
        if (!air || c < air.c) air = { c, x: p.x, y: p.y, z: p.z, dt: p.t, t: this.t + p.t, side, ax, az, short: need - can, volley: true, over }
      }
      if (air && air.short < .45) best = air
    }
    this.plan[i] = best
    if (i === 0) { this.path = S; this.lead = 0; this.flight = best?.dt || 0; this.early = best && this.camera ? clamp(.02 + this.lat, 0, min(.22, best.dt * .3)) : 0 }
    if (i === 0) { // is there a moment when it hangs at overhead height within reach?
      this.high = null; let hc = 9; if (this.rally > 1) for (const p of S) {
        if (p.n > 1 || p.vy > 0 || p.y < 1.95 || p.y > 2.7 || p.z < .8 || p.z > 15.5 || p.t < .25) continue
        const ax = p.x - .22 * a.m, az = p.z + .3, need = hypot(ax - a.x, az - a.z), c = abs(p.y - 2.35) * 2 + max(0, need - a.max * (p.t - .1) * .93) * 4 + need * .05
        if (c < hc && c < 1.2) { hc = c; this.high = { t: this.t + p.t, n: p.n, x: p.x, y: p.y, z: p.z, ax, az, side: best?.side || 'fh' } }
      }
    }
    if (i === 0 && this.high && (this.up[0] || a.z < 8) && !best?.volley) return this.under() // a high one at the net is there to be put away
    if (!best) return
    a.go(best.ax, best.az, best.dt, i ? .16 : .04)
    if (i === 0) this.hooks.incoming(best)
    if (i === 1) {
      best.leave = long && random() < .85; best.ok = best.short < .55 && !best.leave
      if (best.ok) a.swing(best.over ? 'sv' : best.side, best.dt, best, { x: 0 }, .45 + random() * .4, best.volley ? 'volley' : this.rally === 1 && !this.second && this.serveKmh > 125 || best.short > .1 && random() < .5 ? 'slice' : undefined)
    } else if (!this.camera) a.swing(best.side, max(.55, best.dt + .3), null, null, .55, best.volley ? 'volley' : undefined)
  }
  oppHit() {
    const p = this.plan[1], a = this.A[1], me = this.A[0], L = this.L, b = this.ball; this.plan[1] = null
    if (!p.ok || hypot(b.x - p.x, b.z - p.z) > 1.2) return
    const st = clamp(hypot(a.vx, a.vz) / a.max, 0, 1), ret = this.rally === 1, weakX = -me.m * 2.6
    // their returns follow the same rule: chip the first serve deep, step into the second
    const away = sign(-me.x || gauss()), P = p.over ? { kind: 'smash', x: away * 3, z: 8, pace: 1.5, spin: 60, risk: .2 } : p.volley ? { kind: me.z > 12.4 && random() < .3 * L.iq ? 'drop' : 'volley', x: random() < .35 + L.iq * .6 ? away * 2.9 : gauss() * 2.5, z: p.y < .7 ? 9.6 : 8.6, pace: p.y < .7 ? .68 : .88, spin: -90, risk: .5 + clamp((.8 - p.y) * 3, 0, 1.6) } : ret && !this.second && this.serveKmh > 125 ? { kind: 'chip', x: random() < L.iq ? weakX : gauss() * 2.5, z: 9.9, pace: .78, spin: -170, risk: clamp((this.serveKmh - 140) * .03, 0, 3) } : ret && this.second && random() < L.iq ? { kind: 'attack', x: weakX * 1.25, z: 9.5, pace: 1.18, spin: 220, risk: .7 } : p.P || this.pick(st, b)
    // unforced errors: more when stretched, late in a rally, or facing a heavy ball
    const err = random() < L.miss * (.6 + st * 1.6 + P.risk) + min(.1, this.rally * .003) * (1.1 - L.iq) + max(0, speedOf(b) - 17) * .009 * (1.3 - L.iq * .6) + this.spun ** 2 * .09 * (1.3 - L.iq * .6), how = random(), sd = L.err * (.45 + st * .7)
    const to = { x: clamp(P.x, -3.75, 3.75) + gauss() * sd, z: P.z + gauss() * sd * (P.kind === 'drop' ? .4 : .8) }
    if (err && how < .4) to.z = 11.9 + random() ** 1.5 * 1.3; else if (err && how < .7) to.x = sign(P.x || 1) * (4.13 + random() ** 1.5 * .9)
    this.heat = 0; this.oppShot = P.kind; this.charge = P.kind === 'attack' && random() < .5 * L.iq * (L.net ?? 1) // a good approach shot is followed in
    if (P.kind === 'drop') this.strike(1, p.volley ? { x: to.x, z: 1.9 + random() * .8 } : to, 0, -280, { drop: true, margin: err ? null : .15, pow: .12 })
    else if (P.kind === 'lob') this.strike(1, to, 17, 150, { margin: .2, lob: true, pow: .4 })
    else this.strike(1, to, max(err ? 25 : 0, lerp(...L.pace, random()) * P.pace * (1 - .1 * this.spun)), P.spin, { margin: err && how >= .7 ? null : .16, pow: clamp(.55 * P.pace, .3, .9) })
  }
  /** Shot selection. Every option is scored against where you are, which way you are moving and what has been breaking down. */
  pick(st, b) {
    const me = this.A[0], a = this.A[1], L = this.L, mx = me.x, t = this.tally, rate = k => (t[k][1] + .3) / (t[k][0] + 1.5), wing = -me.m // x sign of the player's backhand side
    const weak = clamp((rate('bh') - rate('fh')) * 1.6 + .12, -1, 1) * wing, inside = 11 - abs(b.z), o = []
    const add = (kind, x, z, v, pace = 1, spin = 230, risk = 0) => o.push({ kind, x, z, pace, spin, risk, v })
    for (const x of [-3.5, -1.8, 1.8, 3.5]) {
      const wide = abs(x) > 3 ? 1 : 0, away = abs(x - mx) / 6, behind = me.vx * (x - mx) < -1.2 ? .22 : 0
      add('rally', x, 9.7, .4 + away * .75 + behind + sign(x) * weak * .4 - wide * .1 - st * .35 * wide, 1, 240, wide * .5)
      if (inside > 1.5 && st < .6) add('attack', x, 9.4, .45 + away * 1.05 + behind + inside * .06 + sign(x) * weak * .25, 1.22, 200, .8 + wide * .5)
    }
    if (st > .72) add('defend', sign(-mx || 1) * 1.2, 10.3, .95 + st * .3, .74, st > .88 ? -170 : 300)
    if (me.z > 13 && inside > 0 && st < .55) add('drop', sign(-mx || 1) * 2.6, 2.3, .5 + (L.touch || 0) + (me.z - 13) * .28 + inside * .07 + abs(mx) * .06, 1, 0, 1)
    if (this.atNet(0)) add('lob', wing * 2, 10.2, 1.15 + max(0, 8.6 - me.z) * .1 + st * .2); if (me.z < 8.6) add('pass', sign(-mx || 1) * 3.5, 7.8, 1.2 + abs(mx) * .1, 1.15, 330, .8)
    // lesser players see less of this, and nobody plays the same pattern every time
    for (const q of o) q.v = q.v * L.iq + random() * (1.15 - L.iq) + random() * .22
    return o.reduce((p, q) => q.v > p.v ? q : p)
  }
  bounceAt(x, z, v = 6) {
    this.bounces++; if (v > 1.6) this.hooks.mark(x, z); this.sound.bounce(this.slam.kind, z < 0, clamp(x / 6, -1, 1), v)
    if (this.phase !== 'rally') return
    const w = this.last, side = this.A[1 - w].s
    if (this.bounces === 1) {
      const own = z * side < 0, m = margin(x, z, side, this.serveLive ? this.box : 0), truth = !own && m.m >= 0
      // officials are human: a call inside three centimetres can be wrong
      const called = !this.duel && abs(m.m) < .03 && random() < .4 ? !truth : truth
      this.closeCall = { x, z, m: m.m, line: m.line, truth, called, by: w, serve: this.serveLive, own, path: this.trail.slice() }
      if (this.serveLive) {
        if (called && this.netTouch) { if (this.duel) return this.let(); this.over(); this.hooks.call('LET', 'soft'); return this.speak(this.second ? this.tr('Let. Second service.', 'Let. Deuxième service.') : this.tr('Let. First service.', 'Let. Premier service.'), () => this.ready(this.second)) }
        if (!called) return this.fault()
        this.serveLive = false; this.wasServe = true
      } else this.wasServe = false
      if (!called) { this.hooks.call(own || this.netTouch ? this.tr('NET', 'FILET') : 'OUT', 'bad'); if (!own && !this.sound.shout(clamp(x / 6, -1, 1))) this.sound.say(this.tr('Out!', 'Faute !'), this.slam.lang); this.finish(1 - w, own ? 'net' : 'out') }
      else if (m.m < .12 && this.rally > 1) this.sound.ooh(.4)
    } else this.finish(w, this.rally === 1 ? 'ace' : 'winner')
  }
  over() { this.phase = 'over'; this.rec = null; this.pending = null; this.plan = [null, null]; this.A.forEach(a => a.go(a.x + a.vx * .3, a.z + a.vz * .3)) }
  fault() {
    this.over(); this.hooks.call(this.tr('FAULT', 'FAUTE'), 'bad'); const shout = this.sound.shout(clamp(this.ball.x / 6, -1, 1), 'fault') === true
    if (!this.second) { const say = this.tr('Fault. Second service.', 'Faute. Deuxième service.'), go = () => this.ready(true); if (!shout) return this.speak(say, go); this.hooks.umpire(say); return this.after(1.5, go) } // the line judge has said it all
    this.stats[this.server].df++; this.finish(1 - this.server, 'double')
  }
  finish(w, why) {
    this.over(); this.why = why
    const c = this.closeCall, loser = 1 - w
    if (c && !c.own && !c.serve && abs(c.m) < (loser ? .3 : .16) && this.challenges[loser] > 0) {
      // the loser may query a close call that went against them
      const unsure = c.called ? why !== 'net' && c.by === w : c.by === loser
      if (unsure) {
        if (loser === 1 && random() < (abs(c.m) < .12 ? .85 : .4)) return this.after(1, () => this.challenge(1))
        if (loser === 0) { this.phase = 'query'; this.queryEnd = this.t + 4; this.held = [w, why]; this.hooks.prompt('challenge'); return }
      }
    }
    this.award(w, why)
  }
  both() { if (this.phase === 'query') this.challenge(0) }
  challenge(i) {
    const c = this.closeCall, n = this.names[i], w = 1 - i; this.phase = 'challenge'; this.hooks.prompt(null)
    const side = c.line === 'baseline' ? 'baseline' : `${c.x > 0 ? 'right' : 'left'} ${c.line}`, frs = c.line === 'baseline' ? 'la ligne de fond' : `la ligne de ${c.x > 0 ? 'droite' : 'gauche'}`
    this.sound.hush(false)
    this.speak(this.tr(`${n.call} is challenging the call on the ${side}. The ball was called ${c.called ? 'in' : 'out'}.`, `${n.call} conteste la balle sur ${frs}. La balle a été annoncée ${c.called ? 'bonne' : 'faute'}.`), () => {
      this.phase = 'replay'; this.rt = 0; this.sound.build(3.4); this.hooks.replay(c)
      this.after(4.1, () => this.hooks.verdict(c))
      this.after(5.6, () => {
        const wrong = c.truth !== c.called; if (!wrong) this.challenges[i]--
        this.hooks.replay(null); this.phase = 'over'
        const left = this.challenges[i], mm = Math.round(abs(c.m) * 1000), who = wrong ? i : w
        this.sound.point(who, .7)
        this.speak(this.tr(`The ball was ${c.truth ? 'in' : 'out'}, by ${mm} millimetres. ${wrong ? 'The call is overturned.' : 'The call stands.'} ${n.call} has ${left} challenge${left === 1 ? '' : 's'} remaining.`,
          `La balle était ${c.truth ? 'bonne' : 'faute'}, de ${mm} millimètres. ${wrong ? 'Correction.' : 'La décision est maintenue.'} ${n.call} a encore ${left} contestation${left > 1 ? 's' : ''}.`), () => this.award(who, wrong ? 'overturned' : this.why))
      })
    })
  }
  award(w, why) {
    this.phase = 'over'; this.hooks.prompt(null)
    const big = this.score.matchPoint(w), st = this.stats[w]; st.pts++; if (why === 'ace') st.aces++; if (why === 'winner') st.win++
    const res = this.score.point(w), size = clamp(.35 + this.rally * .05 + (why === 'ace' || why === 'winner' ? .25 : 0) + (res.game ? .3 : 0) + (big ? 1 : 0), 0, 1)
    this.sound.hush(false); this.cheer = this.sound.point(w, size, why === 'double' || why === 'net' || why === 'out'); if (size > .55 && why !== 'double' && random() < .6) this.after(.35, () => this.sound.joy(w))
    this.A[w].mood = size; this.A[1 - w].mood = -size; if (!res.match) this.hooks.habit?.(w, size, this.score.server)
    const T = { ace: 'ACE', winner: this.tr('WINNER', 'GAGNANT'), double: this.tr('DOUBLE FAULT', 'DOUBLE FAUTE') }[why]; if (T) this.hooks.call(T, w ? 'bad' : 'good')
    const wait = this.hooks.point?.({ w, why, shot: this.lastShot, rally: this.rally, kmh: this.lastKmh || 0, big, match: res.match, game: res.game }) || 0 // the umpire lets the commentator finish
    this.hooks.score()
    if (res.match) { this.hooks.banner(announce(this.score, res, w, this.names.map(n => n.say), this.slam.lang)); return this.after(.9 + wait, () => this.speak(announce(this.score, res, w, this.names.map(n => n.say), this.slam.lang), () => this.hooks.done(w))) }
    if (res.game) this.hooks.banner(announce(this.score, res, w, this.names.map(n => n.say), this.slam.lang))
    this.after(1 + size * .9, () => this.toMarks())
    this.after(.8 + size * .7 + wait, () => this.speak([announce(this.score, res, w, this.names.map(n => n.say), this.slam.lang), res.game && this.score.tb ? this.tr('Tie-break.', 'Jeu décisif.') : null].filter(Boolean), () => this.after(.4 + (res.game && this.slam.lang === 'en' ? this.sound.seats?.() || 0 : 0), () => this.ready())))
  }
  // ---- frame -------------------------------------------------------------------------------
  update(dt) {
    dt *= this.scale; this.t += dt; this.walkIn(dt); this.feet(); this.loiter(dt)
    { const p = this.plan?.[0], tg = this.target, k = p && this.last === 1 && tg ? this.leadAt(tg.t - this.t) : 0; this.lead = this.last === 1 ? max(k, (this.lead || 0) - dt * 1.3) : 0 }
    for (const q of this.timers.filter(q => q.t <= this.t)) { this.timers.splice(this.timers.indexOf(q), 1); if (!this.dead) q.f() }
    const b = this.ball
    if (this.phase === 'query' && this.t > this.queryEnd) this.award(...this.held)
    this.A.forEach((a, i) => { a.holding = this.server === i && (this.phase === 'await' || this.phase === 'ready' && a.there); a.tossing = this.server === i && this.phase === 'toss' && this.tossT < 0; a.serving = this.server === i && (this.phase === 'await' || this.phase === 'toss') })
    if (this.phase === 'await') return this.hold(dt)
    if (this.phase === 'toss') {
      this.tossT += dt
      if (this.tossT < 0) { // still in the tossing hand
        const a = this.A[this.server]; if (a.tossHand) Object.assign(b, a.tossHand()); this.held0 = true; return
      }
      if (this.held0) { // let go: from wherever the hand is to the contact point
        this.held0 = false; const T = this.tossAt, c = this.sc; b.vx = (c.x - b.x) / T; b.vz = (c.z - b.z) / T; b.vy = (c.y - b.y + .5 * 9.81 * T * T) / T
      }
      b.vy -= 9.81 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt
      if (this.server === 0 && !this.served && b.y < 1.05 && b.vy < 0) { this.phase = 'await'; this.hand = 'up'; this.bn = 0; this.A[0].stroke = null; this.hooks.prompt('serve') } // let it drop and toss again
      return
    }
    if (this.phase === 'replay') {
      this.rt += dt; const p = this.closeCall.path, k = clamp(this.rt / 3, 0, 1), i = min(p.length - 1, Math.floor((1 - (1 - k) ** 1.7) * p.length)), q = p[i]
      if (q) { b.x = q[0]; b.y = q[1]; b.z = q[2] } return
    }
    if (this.phase === 'challenge' || !this.show) return
    if (this.rec && this.t > this.recover) { this.rec(); this.rec = null }
    if (this.phase === 'rally' && this.last === 0 && !this.rec && !this.up[0] && this.came && !this.serveLive) { this.up[0] = true; this.home(0) } // you came forward after your shot
    if (this.pending?.ev.shot === 'drop' && !this.pending.volley) this.A[0].soften?.('d')
    if (this.pending?.ev.off) { this.pending = null; this.A[0].stroke = null } // that was only the take-back: the real swing is still to come
    if (this.pending && this.t >= this.pending.t) this.playerHit()
    if (this.turning) this.settle()
    const o = this.plan[1]; if (o?.ok && !o.P && !o.volley && this.last === 0 && this.rally > 1 && o.t - this.t < .3) { const v = this.A[1]; o.P = this.pick(clamp(hypot(v.vx, v.vz) / v.max, 0, 1), this.ball); if (o.P.kind === 'drop' || o.P.kind === 'lob') v.soften?.(o.P.kind === 'lob' ? 'o' : 'd') } // decided late, so the take-back gives nothing away
    if (o && this.t >= o.t && this.last === 0) this.oppHit()
    this.acc += dt; const h = 1 / 240
    this.acc -= dt * (1 - this.drag) // the far half of a friend's court runs a hair slow, to hide the distance between you
    while (this.acc >= h) {
      this.acc -= h; const z0 = b.z
      const vy = b.vy, hit = step(b, h, this.surf)
      if (z0 * b.z < 0 && abs(b.x) < 6.4) {
        const n = netHeight(b.x)
        if (b.y < n - .02) { b.z = z0; b.vz *= -.07; b.vx *= .3; b.vy *= .3; b.wx *= .2; this.hooks.net(b.x); this.sound.net(); this.netTouch = true }
        else if (b.y < n + R) { b.vz *= .72; b.vy = abs(b.vy) * .3 + .8; this.netTouch = true; this.sound.net(); this.hooks.net(b.x) }
      }
      if (abs(b.z) > this.slam.hz - .1) { this.sound.wall(abs(b.vz), b.z < 0, clamp(b.x / 6, -1, 1)); b.z = sign(b.z) * (this.slam.hz - .1); b.vz *= -.35; b.vx *= .6 }
      if (abs(b.x) > this.slam.hx - .1) { this.sound.wall(abs(b.vx), b.z < 0, sign(b.x)); b.x = sign(b.x) * (this.slam.hx - .1); b.vx *= -.35 }
      if (this.phase === 'rally') { this.trail.push([b.x, b.y, b.z]); if (this.trail.length > 170) this.trail.shift() }
      if (hit) this.bounceAt(b.x, b.z, -vy)
    }
  }
}
