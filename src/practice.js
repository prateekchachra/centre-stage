import { Game } from './game.js'
import { makeBall, solve } from './physics.js'
const { abs, min, max, round, random, hypot } = Math
export const PACE = [13, 15.5, 18, 21, 25] // metres a second, a gentle feed to a real rally ball
export const median = a => { const s = [...a].sort((p, q) => p - q), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2 }
/** How a swing's timing is described. ms: early is positive. */
export const grade = ms => abs(ms) <= 40 ? 'Perfect' : abs(ms) <= 85 ? (ms > 0 ? 'A touch early' : 'A touch late') : ms > 0 ? 'Early' : 'Late'
/**
 * Free practice. The other player feeds the same ball again and again, nobody keeps score, and every swing is timed.
 * drill: 'rally' | 'fh' | 'bh' | 'both' | 'volley' | 'smash' | 'serve'. In a rally the other player keeps the ball coming back to you. pace: 0 to 4, or 'auto' to grow with you.
 */
export class Practice extends Game {
  constructor(o) {
    super(o); this.training = true; this.drill = o.drill || 'fh'; this.pace = o.pace ?? 'auto'; this.gear = 0; this.run = 0
    this.opp0 = this.A[1].max; this.log = []; this.habitLog = []; this.count = { balls: 0, timed: 0, in: 0, best: 0, streak: 0 }; this.learn = o.learn !== false
  }
  speak(l, done) { done?.() } // no umpire out here
  ready() { this.phase = 'over'; this.server = 1; this.plan = [null, null]; this.sound.hush(true); this.after(1.3, () => this.next()) }
  set(k, v) { if (k === 'drill' && v !== this.drill && [v, this.drill].includes('rally')) this.count = { balls: 0, timed: 0, in: 0, best: 0, streak: 0 }; this[k] = v; if (k === 'pace') this.run = 0; if (k === 'drill' && ['await', 'toss'].includes(this.phase)) { this.over(); this.show = false; this.after(.5, () => this.next()) } }
  get speed() { return PACE[this.pace === 'auto' ? this.gear : this.pace] }
  feet() { this.A[0].max = this.run0 * 1.15 } // timing only: your legs are taken care of
  next() {
    if (this.dead || this.phase !== 'over') return
    const [me, op] = this.A; this.pending = null; this.high = null; this.closeCall = null; this.verdict = null; this.swungAt = null; this.plan = [null, null]; this.netTouch = false; this.last = null; this.toldAt = null
    for (const a of this.A) { a.mood = 0; a.stroke = null }
    if (this.drill === 'serve') {
      this.server = 0; this.second = false; this.rally = 0; this.dx = me.s; this.box = -this.dx; me.walk(.75 * me.s, 12.12 * me.s); op.walk(-3.1 * me.s, 13 * op.s)
      const at = this.t, go = () => { if (this.dead || this.drill !== 'serve') return this.next(); if (!me.there && this.t - at < 4) return this.after(.1, go); this.phase = 'await'; this.hand = 'held'; this.hooks.prompt('serve') }
      return this.after(.3, go)
    }
    this.L0 ??= this.L; this.L = this.drill === 'rally' ? { ...this.L0, assist: .9, window: max(.6, this.L0.window), reach: 1.75 } : this.L0
    if (this.drill === 'rally') { this.count.streak = 0; op.max = this.opp0 * 2.3 } else op.max = this.opp0
    this.server = 1; this.hooks.prompt(null); const net = this.drill === 'volley' || this.drill === 'smash'; this.up = [net, false]; me.go(0, (net ? this.drill === 'smash' ? 5 : 3.5 : 12.7) * me.s, 1); op.go(0, 12.6 * op.s, .6)
    const side = this.drill === 'both' || this.drill === 'rally' || net ? (random() < .5 ? 'fh' : 'bh') : this.drill
    this.after(.45, () => {
      if (this.dead || this.phase !== 'over') return
      const T = .6, c = { x: op.x + 1.1 * op.s * op.m, y: 1, z: op.z - .42 * op.s }; this.show = true; this.phase = 'feed'
      Object.assign(this.ball, makeBall(), { x: c.x, y: 1.2, z: c.z, vx: 0, vz: 0, vy: (c.y - 1.2 + .5 * 9.81 * T * T) / T }) // a little toss up, then the feed
      op.swing('fh', T, c, { x: 0 }, .4)
      this.after(T, () => {
        if (this.dead || this.phase !== 'feed') return
        this.rally = 2; this.count.balls++
        if (this.drill === 'smash') return this.strike(1, { x: .3 + (random() - .5) * 1.6, z: 7.6 + random() * .8 }, 17, 40, { from: c, margin: .5, lob: true, pow: .3 })
        if (net) return this.strike(1, { x: (side === 'fh' ? 1.5 : -1.5) * me.m + (random() - .5) * .4, z: 9.4 + random() }, this.speed, 120, { from: c, margin: .45, pow: .35 })
        this.strike(1, { x: (side === 'fh' ? 1.75 : -1.6) * me.m + (random() - .5) * .3, z: 7.4 + (random() - .5) * .5 }, this.speed, 190, { from: c, margin: .35, pow: .35 })
      })
    })
  }
  planFor(i) { if (i === 0 || this.drill === 'rally') super.planFor(i); else this.plan[1] = null } // a feeder never plays the ball back, a rally partner always tries to
  /** A partner, not a rival: deep enough, to either side of you, at a pace you can live with. */
  pick() { return { kind: 'rally', x: (random() < .5 ? -1 : 1) * (.7 + random() * .9), z: 8.8 + random() * 1.2, pace: 1, spin: 220, risk: 0 } }
  /** In a rally the timing meter tells you what was off, not the ball: whatever you touch goes over and in, so it can come back. */
  strike(who, to, speed, top, o = {}) {
    if (this.drill !== 'rally' || who !== 0) return super.strike(who, to, speed, top, o)
    const bad = o.margin === null || to.z < -11.5 || abs(to.x) > 3.9 || !(to.z < 0); if (bad) { to = { x: max(-2.6, min(2.6, to.x)), z: -(7.6 + random() * 1.6) }; speed = 23; top = 260 }
    to = { x: max(-3.4, min(3.4, to.x)), z: to.z }; const f = this.ball, from = { x: f.x, y: max(.25, f.y), z: f.z }, opt = { ...o, margin: max(.2, o.margin ?? .35) }
    if (!o.drop && !(solve(from, to, min(speed, 31), top, opt).clear > .05)) Object.assign(opt, { lob: true, margin: .3 }) // no flat way over from down there: lift it
    super.strike(who, to, min(speed, 31), top, opt)
  }
  oppHit() {
    const p = this.plan[1], b = this.ball; if (this.drill !== 'rally') return super.oppHit(); this.plan[1] = null
    if (!p?.ok || hypot(b.x - p.x, b.z - p.z) > 1.4) return
    const P = this.pick(); this.heat = 0; this.oppShot = 'rally'; this.up[1] = false; this.strike(1, { x: P.x, z: P.z }, this.speed, P.spin, { margin: .4, pow: .4 })
  }
  struck(who, serve, pow) {
    if (this.drill === 'rally') this.heat = 0 // nobody is trying to hit winners
    super.struck(who, serve, pow); if (this.drill !== 'rally') return
    if (who === 0) { this.up[0] = this.step > .14; return } // you stay back unless you walk in yourself
    const c = this.count, back = this.rally > 3; this.verdict = null; this.up[1] = false; if (back) this.kept(); c.balls++; this.hooks.drill?.({ kind: 'count' })
    if (back && this.pace === 'auto' && c.streak % 4 === 0 && this.gear < PACE.length - 1) { this.gear++; this.hooks.drill?.({ kind: 'gear', up: true }) }
    if (back && c.streak % 10 === 0) this.cheer = this.sound.point(0, .4)
  }
  kept() { const c = this.count; c.in++; c.streak++; c.best = max(c.best, c.streak) }
  swing(ev) {
    const p = this.plan[0], b = this.phase === 'rally' && this.last === 1 && !this.pending && p, toss = this.phase === 'toss' && this.server === 0 && !this.served
    if (toss) { const ms = round((this.tossAt - this.tossT + this.lat) * 1000); this.count.balls++; this.judge(ms, false); this.shotE = ms; return super.swing(ev) }
    if (!b) return super.swing(ev)
    const sm = ev.shot === 'smash' && this.high, seen = (sm || p).t - this.t - (sm && !sm.go ? 0 : this.early), off = seen + this.lat - .06, right = sm || ev.type === p.side && !ev.wrong // seconds before (+) or after (-) the perfect moment
    super.swing(ev)
    if (!right || this.verdict) return
    if (this.pending) this.judge(round(off * 1000), true)
    else if (off < 0) this.judge(round(off * 1000), true) // past them already
    else if (off < .7) this.hooks.drill?.({ kind: 'soon', ms: round(off * 1000) })
  }
  /** One verdict a ball. Your habit is the middle of your last dozen swings; the game leans that way for you. */
  judge(ms, learn) {
    const g = grade(ms); this.verdict = { ms, g }; this.log.push(ms); if (this.log.length > 10) this.log.shift()
    if (abs(ms) <= 85) this.count.timed++
    if (learn && this.learn && this.camera && abs(ms) < 420) {
      this.habitLog.push(ms / 1000 + (this.bias || 0)); if (this.habitLog.length > 12) this.habitLog.shift()
      if (this.habitLog.length >= 5) { this.bias = max(-.16, min(.16, median(this.habitLog))); this.hooks.learned?.(this.bias) }
    }
    this.hooks.drill?.({ kind: 'swing', ms, g })
  }
  fault() { this.hooks.call(this.tr('FAULT', 'FAUTE'), 'bad'); this.finish(1, 'fault') }
  finish(w, why) {
    if (this.phase === 'over') return
    const c = this.count, v = this.verdict, struck = this.last === 0, good = struck && w === 0; this.over()
    if (this.drill === 'rally') { // one long exchange: it ends when somebody misses, and the next ball starts a new one
      if (good) this.kept(); const n = c.streak; if (this.pace === 'auto' && n < 2 && this.gear) { this.gear--; this.hooks.drill?.({ kind: 'gear', up: false }) }
      this.hooks.drill?.({ kind: 'end', why: good ? 'in' : !v && !struck ? 'none' : struck ? why : 'missed', v, n }); this.hooks.score(); return this.after(1.3, () => this.next())
    }
    if (good) { c.in++; c.streak++; c.best = max(c.best, c.streak) } else c.streak = 0
    if (good && c.streak % 5 === 0) this.cheer = this.sound.point(0, .4)
    if (this.pace === 'auto' && this.drill !== 'serve') { // three good ones in a row: faster. Three misses: slower.
      const ok = good && v && abs(v.ms) <= 85; this.run = ok ? max(1, this.run + 1) : good ? 0 : min(-1, this.run - 1); const g = this.gear
      if (this.run >= 3) { this.gear = min(PACE.length - 1, g + 1); this.run = 0 } else if (this.run <= -3) { this.gear = max(0, g - 1); this.run = 0 }
      if (this.gear !== g) this.hooks.drill?.({ kind: 'gear', up: this.gear > g })
    }
    this.hooks.drill?.({ kind: 'end', why: good ? 'in' : !v ? 'none' : struck ? why : 'missed', v })
    this.hooks.score(); this.after(good ? .8 : 1.1, () => this.next())
  }
}
