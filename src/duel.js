import { Game } from './game.js'
import { makeBall, speedOf } from './physics.js'
import { grade } from './practice.js'
const { abs, min, max, hypot, random, exp, round } = Math
const num = (v, a, b, d = 0) => Number.isFinite(v) ? min(b, max(a, v)) : d
const KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'wx', 'wy', 'wz'], LIM = { x: 12, y: 12, z: 22, vx: 80, vy: 80, vz: 80, wx: 900, wy: 900, wz: 900 }
/** Each of you sees yourself at the near end, so what crosses the wire is turned half way round the net post. */
export const turn = b => ({ x: -b.x, y: b.y, z: -b.z, vx: -b.vx, vy: b.vy, vz: -b.vz, wx: -b.wx, wy: b.wy, wz: -b.wz })
export const cleanBall = b => { const o = makeBall(); for (const k of KEYS) o[k] = num(b?.[k], k === 'y' ? 0 : -LIM[k], LIM[k]); return o }
const SHOTS = ['drive', 'topspin', 'slice', 'drop', 'lob', 'chip', 'basic', 'smash', 'volley', 'heavy'], TYPES = ['fh', 'bh', 'sv'], WHY = ['ace', 'winner', 'double', 'net', 'out', 'end'], LINES = ['mid', 'line', 'cross', 'wide', 'body', 'tee']
const one = (v, a) => a.includes(v) ? v : a[0]
/**
 * Two people, two browsers. Whoever is about to receive the ball is in charge of it: their game judges their swing and calls
 * the bounce, on their own clock, so the distance between the two never makes anybody late.
 * send(message) goes to the other browser; hear(message) is what comes back.
 */
export class Duel extends Game {
  constructor(o) { super(o); this.duel = true; this.send = o.send; this.rtt = .08; this.sent = 0; this.off = null; this.inbox = [] }
  get n() { return this._n ?? 0 } set n(v) { this._n = v }
  ready(second = false) {
    const s = this.server = this.score.server, d = this.score.deuceSide, A = this.A, me = A[s]
    this.n++; this.phase = 'ready'; this.second = second; this.last = null; this.plan = [null, null]; this.pending = null; this.high = null; this.rally = 0; this.closeCall = null; this.show = false; this.off = null; this.drag = 1; this.hand = 'held'; this.up = [false, false]
    this.dx = (d ? 1 : -1) * me.s; this.box = -this.dx; A.forEach(a => { a.mood = 0; a.stroke = null }); this.toMarks()
    this.sound.hush(true); this.hooks.score(); this.hooks.prompt(null)
    if (this.score.matchPoint(0) || this.score.matchPoint(1)) this.hooks.banner(this.tr('Match point', 'Balle de match'))
    const at = this.t, n = this.n, go = () => { if (this.n !== n) return; if (!A[0].there && !this.wait[0].on && this.t - at < 6) return this.after(.1, go); this.set = n; this.send({ k: 'set', n }); this.meet() }
    this.after(second ? 1.2 : 1.6, go)
  }
  /** The point can start once both of you are in place. */
  meet() {
    if (this.phase !== 'ready' || this.set !== this.n || (this.theirs || 0) < this.n) return
    this.phase = 'await'; this.hand = 'held'; this.begin()
  }
  begin() { if (this.server === 0) this.hooks.prompt('serve') }
  dribble(push) { const h = this.hand; super.dribble(push); if (this.server === 0 && this.hand === 'down' && h !== 'down') this.send({ k: 'bounce', n: this.n, p: push }) }
  toss(wind) { const was = this.phase; super.toss(this.server === 1 ? 0 : wind); if (this.server === 0 && this.phase === 'toss' && was !== 'toss') this.send({ k: 'toss', n: this.n }) }
  oppServe() {} oppHit() {}
  swing(ev) {
    const had = this.pending, st = this.A[0].stroke, up = this.served; super.swing(ev)
    if (this.pending && this.pending !== had) { const p = this.pending, b = this.plan[0] || this.ball; this.send({ k: 'swing', y: p.smash ? 'sv' : p.side, w: p.t - this.t, c: { x: -b.x, y: b.y, z: -b.z }, p: ev.power, s: p.volley ? 'volley' : ev.shot }) }
    else if (this.server === 0 && this.camera && (this.A[0].stroke !== st || this.served && !up) && this.A[0].stroke?.type === 'sv') this.send({ k: 'swing', y: 'sv', w: 0, c: null, p: ev.power, s: 'drive' })
  }
  struck(who, serve, pow) {
    if (who === 0) this.send({ k: 'hit', n: this.n, b: turn(this.ball), v: serve ? 1 : 0, p: pow, s: this.shot, l: this.line, g: this.plan0, r: this.rally + 1 })
    super.struck(who, serve, pow); this.drag = 1
    if (who === 0) { this.stretch() } // nobody reads your habits here: they can see you
  }
  turned() { this.send({ k: 'bend', n: this.n, b: turn(this.ball), l: this.line, r: this.rally }); super.turned(); this.stretch() }
  /** Your ball takes a moment longer on the far side: exactly as long as the news takes to get there and back. */
  stretch() { const D = max(.45, abs(this.ball.z - (this.A[1].z > -8 ? this.A[1].z : -12.6)) / max(8, abs(this.ball.vz)) * 1.15); this.drag = max(.72, D / (D + this.rtt)) }
  planFor(i) { if (i === 0) super.planFor(0); else this.plan[1] = null } // their own game moves them, and tells us
  get mine() { return this.last === 1 } // is the ball ours to judge?
  bounceAt(x, z, v) {
    if (this.phase === 'rally' && !this.mine) { this.bounces++; if (v > 1.6) this.hooks.mark(x, z); this.sound.bounce(this.slam.kind, z < 0, num(x / 6, -1, 1), v); return }
    super.bounceAt(x, z, v)
  }
  // the lines are called by machine: no challenges between friends
  fault() { this.tell('fault'); this.calledFault() }
  let() { this.tell('let'); this.calledLet() }
  calledFault() {
    this.over(); this.hooks.call(this.tr('FAULT', 'FAUTE'), 'bad'); const shout = this.sound.shout(num(this.ball.x / 6, -1, 1), 'fault') === true
    if (!this.second) { const say = this.tr('Fault. Second service.', 'Faute. Deuxième service.'), go = () => this.ready(true); if (!shout) return this.speak(say, go); this.hooks.umpire(say); return this.after(1.5, go) } // the line judge has said it all
    this.stats[this.server].df++; this.why = 'double'; this.award(1 - this.server, 'double')
  }
  calledLet() { this.over(); this.hooks.call('LET', 'soft'); const s = this.second; this.speak(s ? this.tr('Let. Second service.', 'Let. Deuxième service.') : this.tr('Let. First service.', 'Let. Premier service.'), () => this.ready(s)) }
  finish(w, why) { this.tell('end', { w: 1 - w, y: why }); this.over(); this.why = why; this.award(w, why) }
  tell(k, o) { const c = this.closeCall; this.send({ k, n: this.n, out: c && !c.called ? 1 : 0, own: c?.own ? 1 : 0, ...o }) }
  hear(m) {
    if (this.dead || !m || typeof m !== 'object') return
    const b = this.A[1], live = m.n === this.n
    switch (m.k) {
      case 'set': this.theirs = max(this.theirs || 0, num(m.n, 0, 1e6)); return this.meet()
      case 'bounce': if (live && this.server === 1) this.dribble(num(m.p, 0, 1, .4)); return
      case 'toss': if (live && this.server === 1 && this.phase === 'await') { this.hand = 'held'; this.toss(0); this.hooks.prompt(this.second ? 'attack' : 'chip') } return
      case 'swing': { const y = one(m.y, TYPES), c = m.c ? { x: num(m.c.x, -12, 12), y: num(m.c.y, 0, 4, 1), z: num(m.c.z, -22, 0, -12) } : this.ball; b.swing(y, num(m.w, 0, .5), c, { x: 0 }, num(m.p, 0, 1, .5), one(m.s, SHOTS)); return }
      case 'hit': {
        if (!live || this.last === 1 || !['rally', 'toss', 'await', 'feed'].includes(this.phase)) return
        const serve = !!m.v, was = { ...this.ball }, shown = this.show; this.show = true
        if (serve && !b.stroke) b.swing('sv', 0, m.b && cleanBall(m.b), null, num(m.p, 0, 1, .5))
        this.ball = Object.assign(this.ball, cleanBall(m.b)); this.acc = 0; this.pending = null; this.shot1 = one(m.s, SHOTS); this.oppShot = this.shot1; this.plan0 = one(m.g, TYPES); this.line = one(m.l, LINES); this.heat = 0
        const o = { x: was.x - this.ball.x, y: was.y - this.ball.y, z: was.z - this.ball.z }; this.off = shown && hypot(o.x, o.y, o.z) < 6 ? o : null // slide from where it was seen, never jump
        this.rally = num(m.r, 1, 1e4, 1) - 1; return this.struck(1, serve, num(m.p, 0, 1, .5))
      }
      case 'bend': { // the arm has shown its lane: the same ball, turned a little, just after it was hit
        if (!live || this.last !== 1 || this.phase !== 'rally' || this.pending || this.bounces || num(m.r, 1, 1e4, 0) !== this.rally) return
        const was = { ...this.ball }; Object.assign(this.ball, cleanBall(m.b)); this.line = one(m.l, LINES); this.off = { x: was.x - this.ball.x, y: was.y - this.ball.y, z: was.z - this.ball.z }; return this.planFor(0)
      }
      case 'fault': case 'let': case 'end': {
        if (!live || !['rally', 'toss'].includes(this.phase)) return
        if (m.k === 'fault') return this.calledFault(); if (m.k === 'let') return this.calledLet()
        if (m.out || m.own) this.hooks.call(m.own ? this.tr('NET', 'FILET') : 'OUT', 'bad')
        const w = m.w ? 1 : 0, y = one(m.y, WHY); this.over(); this.why = y; return this.award(w, y)
      }
      case 'pos': this.follow(m); return
    }
  }
  /** Where they are and where they are heading, twenty times a second. */
  follow(m) {
    const a = this.A[1], x = -num(m.x, -11, 11), z = -num(m.z, .5, 19, 12.6), tx = -num(m.tx, -11, 11), tz = -num(m.tz, .5, 19, 12.6)
    this.real = { x: x - num(m.vx, -9, 9) * this.rtt / 2, z: z - num(m.vz, -9, 9) * this.rtt / 2 }
    if (hypot(tx - a.tx, tz - a.tz) > .05 || !!a.stroll !== !!m.w) { if (m.w) a.walk(tx, tz); else a.go(tx, tz, m.by == null ? null : num(m.by, 0, 4, 1)) }
  }
  get where() { const a = this.A[0]; return { k: 'pos', x: a.x, z: a.z, tx: a.tx, tz: a.tz, vx: a.vx, vz: a.vz, w: a.stroll ? 1 : 0, by: a.by } }
  get view() {
    const b = super.view, o = this.off; return o ? { ...b, x: b.x + o.x, y: max(.033, b.y + o.y), z: b.z + o.z } : b
  }
  update(dt) {
    if (this.off) { const k = exp(-dt * 16); this.off.x *= k; this.off.y *= k; this.off.z *= k; if (hypot(this.off.x, this.off.y, this.off.z) < .01) this.off = null }
    const r = this.real, a = this.A[1]; if (r) { const k = 1 - exp(-dt * 4); a.x += (r.x - a.x) * k; a.z += (r.z - a.z) * k; r.x += a.vx * dt; r.z += a.vz * dt }
    if (this.last !== 0 || this.phase !== 'rally') this.drag = 1
    super.update(dt)
    if (this.phase === 'toss' && this.server === 1 && this.ball.y < 1.05 && this.ball.vy < 0) { this.phase = 'await'; this.hand = 'up'; this.bn = 0; a.stroke = null }
  }
}
/** Practice for two: no score and no umpire. One of you feeds, and you see how long you can keep it going. */
export class Rally extends Duel {
  constructor(o) { super(o); this.training = true; this.shared = true; this.log = []; this.count = { balls: 0, timed: 0, in: 0, streak: 0, best: 0 }; this.drill = 'both'; this.pace = 0 }
  get speed() { return 14.5 }
  feet() { this.A[0].max = this.run0 * 1.12 }
  speak(l, done) { done?.() }
  ready() {
    const A = this.A; this.n++; this.phase = 'ready'; this.server = this.turn ??= this.score.server; this.second = true; this.last = null; this.plan = [null, null]; this.pending = null; this.high = null; this.closeCall = null; this.off = null; this.drag = 1; this.rally = 0; this.verdict = null; this.show = false; this.up = [false, false]
    A.forEach(a => { a.mood = 0; a.stroke = null }); A[0].go(0, 12.6); this.sound.hush(true); this.hooks.prompt(null)
    const n = this.n; this.after(.9, () => { if (this.n !== n) return; this.set = n; this.send({ k: 'set', n }); this.meet() })
  }
  meet() { if (this.phase !== 'ready' || this.set !== this.n || (this.theirs || 0) < this.n) return; this.phase = 'over'; this.begin() }
  begin() {
    if (this.server !== 0) { this.phase = 'feed'; return }
    const a = this.A[0], n = this.n; this.after(.4, () => {
      if (this.n !== n) return; const T = .6, c = { x: a.x + 1.1 * a.m, y: 1, z: a.z - .42 }; this.show = true; this.phase = 'feed'; this.send({ k: 'feed', n })
      Object.assign(this.ball, makeBall(), { x: c.x, y: 1.2, z: c.z, vy: (c.y - 1.2 + .5 * 9.81 * T * T) / T }); a.swing('fh', T, c, { x: 0 }, .4)
      this.after(T, () => { if (this.n !== n || this.phase !== 'feed') return; this.shot = 'drive'; this.plan0 = 'fh'; this.strike(0, { x: (random() - .5) * 4, z: -7.6 }, this.speed, 190, { from: c, margin: .35, pow: .35 }) })
    })
  }
  hear(m) {
    if (m?.k === 'feed' && m.n === this.n && this.server === 1 && this.phase === 'feed') { const a = this.A[1], T = .6, c = { x: a.x - 1.1 * a.m, y: 1, z: a.z + .42 }; this.show = true; Object.assign(this.ball, makeBall(), { x: c.x, y: 1.2, z: c.z, vy: (c.y - 1.2 + .5 * 9.81 * T * T) / T }); return a.swing('fh', T, c, { x: 0 }, .4) }
    super.hear(m)
  }
  struck(who, serve, pow) { super.struck(who, serve, pow); this.verdict = null; const c = this.count; c.streak = this.rally; c.best = max(c.best, c.streak); if (who === 0) c.in++; this.hooks.drill?.({ kind: 'count' }); if (this.rally % 10 === 0) this.cheer = this.sound.point(0, .4) }
  swing(ev) {
    const p = this.plan[0], ok = this.phase === 'rally' && this.last === 1 && !this.pending && p, ms = ok && round((p.t - this.t - this.early + this.lat - .06) * 1000), right = ok && ev.type === p.side && !ev.wrong
    super.swing(ev); if (!right || this.verdict || !this.pending && ms > 0) return
    this.verdict = { ms, g: grade(ms) }; this.count.balls++; if (abs(ms) <= 85) this.count.timed++; this.log.push(ms); if (this.log.length > 10) this.log.shift(); this.hooks.drill?.({ kind: 'swing', ms, g: this.verdict.g })
  }
  calledFault() { this.award(0, 'out') } calledLet() { this.award(0, 'out') }
  award(w, why) { this.over(); this.turn = 1 - this.server; this.hooks.drill?.({ kind: 'end', why: 'rally', n: this.rally }); this.hooks.score(); this.after(1.2, () => this.ready()) }
}
