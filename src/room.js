// Two people in one room, one camera, one screen. Each plays the same game as two browsers do, from their own end and at their own near baseline; here the messages arrive at once, and both games move the same two bodies.
import { Duel, Rally } from './duel.js'
const MIRROR = new Set(['x', 'z', 'tx', 'tz', 'vx', 'vz', 's'])
const spin = p => p && { ...p, x: -p.x, z: -p.z }
/** A ball, a place or a camera as it is from the other end of the court. */
export const round = b => b && ({ ...b, x: -b.x, z: -b.z, ...(b.vx === undefined ? {} : { vx: -b.vx, vz: -b.vz }), ...(b.wx === undefined ? {} : { wx: -b.wx, wz: -b.wz }) })
const MOVES = {
  go: a => (x, z, ...r) => a.go(-x, -z, ...r), walk: a => (x, z) => a.walk(-x, -z), drift: a => (x, z) => a.drift(-x, -z), place: a => (x, z) => a.place(-x, -z),
  swing: a => (k, at, b, dir, ...r) => a.swing(k, at, spin(b), dir, ...r), loadServe: a => a.loadServe && ((at, b) => a.loadServe(at, spin(b))), hitServe: a => a.hitServe && ((at, b) => a.hitServe(at, spin(b))), tossHand: a => a.tossHand && (() => spin(a.tossHand())),
}
const ACTS = ['go', 'walk', 'drift', 'place', 'swing', 'loadServe', 'hitServe', 'soften', 'finish', 'split', 'skip', 'jumpUp', 'dribble']
/**
 * One of the two bodies, as one of the two games knows it. far: seen from the other end, so left is right and near is far.
 * own: this game moves it. The other game only watches, and whatever it tries to do to it has no effect.
 */
export function body(a, far, own) {
  const cache = {}, fns = k => cache[k] ??= !own && ACTS.includes(k) ? () => {} : far && MOVES[k] ? MOVES[k](a) : a[k].bind(a)
  return new Proxy(a, {
    get: (_, k) => { const v = a[k]; return typeof v === 'function' ? fns(k) : far && MIRROR.has(k) && typeof v === 'number' ? -v : v },
    set: (_, k, v) => { if (own) a[k] = far && MIRROR.has(k) && typeof v === 'number' ? -v : v; return true },
  })
}
export class Room {
  /** o: what a game needs, with names, levels and hooks for each of the two. */
  constructor({ kind, me, opp, names, levels, hooks, sound, first = Math.random() < .5 ? 0 : 1, ...o }) {
    this.queue = []; this.busy = this.count = 0; const Kind = kind === 'rally' ? Rally : Duel
    // One umpire speaks for both games. The second waits for the same words to end.
    const pan = i => i ? .45 : -.45, loud = { // both players are in the room, so neither sounds far away: one plays on the left, the other on the right
      say: (t, l, f) => { if (!f) return sound.say(t, l); const id = this.busy = ++this.count; sound.say(t, l, () => { if (this.busy === id) this.busy = 0; f(); if (!this.busy) this.flush() }) },
      hit: (p, far) => sound.hit(p, false, pan(far)), bounce: (k, far, _, v) => sound.bounce(k, false, pan(far), v), wall: (v, far) => sound.wall(v, false, pan(far)), whoosh: p => sound.whoosh(p),
    }, soft = { say: (t, l, f) => { if (f) this.queue.push(f); else sound.say(t, l) }, shout: (p, what) => what === 'fault' ? false : sound.shout(-p, what), whoosh: p => sound.whoosh(p), point: () => 0 }
    const A = [[body(me, false, true), body(opp, false, false)], [body(opp, true, true), body(me, true, false)]]
    this.g = [0, 1].map(i => {
      const g = new Kind({ ...o, me: A[i][0], opp: A[i][1], names: i ? [...names].reverse() : names, level: levels[i], hooks: hooks[i], first: i ? 1 - first : first, send: m => this.g?.[1 - i]?.hear({ ...m }),
        sound: new Proxy(sound, { get: (s, k) => (i ? soft : loud)[k] ?? (typeof s[k] === 'function' ? i ? () => {} : s[k].bind(s) : s[k]) }) })
      g.rtt = 0; return g
    })
  }
  flush() { for (const f of this.queue.splice(0)) f() }
  update(dt) { if (!this.busy && this.queue.length) this.flush(); for (const g of this.g) g.update(dt) }
  end() { for (const g of this.g) g.end() }
  /** The ball as player i should see it, where it really is on the court. */
  view(i) { const v = this.g[i].view; return i ? round(v) : v }
}
