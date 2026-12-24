import test from 'node:test'
import assert from 'node:assert/strict'
import { SwingReader } from '../src/swing.js'
import { Aim, Glide, Steady, retarget } from '../src/follow.js'
import { keyed, looped, pose, shoot, seeded } from './person.js'
test('drawing the racquet back is never a shot, on either side, even when the camera cannot judge depth', () => {
  let bad = 0, seen = 0, n = 0; const which = new Set()
  for (const depth of [.8, .35, .1]) for (const k of ['fh', 'fhSlice', 'bh', 'bhOne', 'takeback', 'takebackBh']) for (const want of ['fh', 'bh']) for (const fps of [15, 30, 60]) for (const tempo of [.8, 1.2, 1.7]) for (const lefty of [false, true]) {
    const r = new SwingReader({ lefty }), rnd = seeded(++n), hold = k.startsWith('take'), ready = hold ? 9 : -.17 / tempo - .02, mine = (/^bh|Bh/.test(k) ? 'bh' : 'fh') === want; let hit = false
    for (let t = -2.6; t < 1; t += 1 / fps) { const e = r.feed(t + 10, shoot(pose(k, t, { tempo }), { dist: 2.3, lefty, rnd, depth }), 4 / 3, want); if (e && !e.wrong && t < ready) { bad++; which.add([k, want, depth, fps].join(' ')) } if (e && !e.wrong && t >= ready && t < .15) hit = true }
    if (mine && !hold) { assert.ok(hit, `${k} not read at ${fps} pictures a second`); seen++ }
  }
  assert.equal(bad, 0, [...which].join(', ')); assert.ok(seen > 100)
})
// joints as a tracker reports them: they wobble, a hand jumps away for one picture, and pictures come late and unevenly
const world = (kind, t) => shoot(pose(kind, t), { dist: 2.3, shake: 0 }).map(l => ({ x: (l.x - .5) * 2.77, y: (l.y - .5) * 2.08, z: l.z * 3.46, visibility: 1 }))
function follow(kind, fps, seed) {
  const r = seeded(seed * 7919 + 11), g = () => (r() + r() + r() - 1.5) * 1.15, w = Array.from({ length: 33 }, () => [0, 0, 0]), pics = []
  for (let t = -3; t < 1.2; t += (.75 + r() * .5) / fps) { const pts = world(kind, t); pts.forEach((p, i) => { w[i] = w[i].map((v, c) => v * .72 + g() * [.006, .006, .018][c]); p.x += w[i][0]; p.y += w[i][1]; p.z += w[i][2]; if (i > 12 && i < 17 && r() < .02) { p.x += (r() - .5) * .5; p.visibility = .35 } }); pics.push({ t, at: t + .07 + r() * .03, pts }) }
  const st = new Steady(), gl = new Glide(), a = new Aim(retarget(pics[0].pts, false).faR), out = []; let i = 0, tr = null
  for (let t = -2.8; t < 1.2; t += 1 / 60) { while (pics[i]?.at <= t) { tr = retarget(st.feed(pics[i].t + 10, pics[i].pts), false); tr.t = pics[i++].t } out.push(tr ? a.to(gl.to(tr, t).faR.clone(), 30, 1 / 60).clone() : null) }
  return out
}
test('your player stands still when you do, and keeps up when you swing', () => {
  for (const fps of [15, 28]) {
    let sum = 0, n = 0; for (let s = 1; s < 5; s++) { const o = follow('still', fps, s); for (let k = 70; k < o.length; k++) { sum += o[k].clone().addScaledVector(o[k - 1], -2).add(o[k - 2]).multiplyScalar(3600).lengthSq(); n++ } }
    assert.ok(Math.sqrt(sum / n) < 32, `shakes at ${fps}: ${Math.sqrt(sum / n).toFixed(0)}`)
    const o = follow('fh', fps, 2), T = o.map((_, i) => retarget(world('fh', -2.8 + i / 60), false).faR); let best = [9, 0]; for (let L = 0; L < 20; L++) { let e = 0, m = 0; for (let k = 90; k < o.length; k++) { e += o[k].angleTo(T[k - L]) ** 2; m++ } e = Math.sqrt(e / m); if (e < best[0]) best = [e, L] }
    assert.ok(best[0] < .3, `off by ${best[0].toFixed(2)} at ${fps}`); assert.ok(best[1] <= 13, `behind by ${(best[1] * 16.7).toFixed(0)} ms at ${fps}`)
  }
})
test('a looping take-back, up, behind and down, is not a shot: only the swing forward is', () => {
  let early = 0, right = 0, n = 0
  for (let s = 1; s <= 60; s++) for (const side of ['fh', 'bh']) for (const fps of [15, 28]) for (const depth of [.8, .35]) {
    const r = seeded(s * 7919 + 13); for (let i = 0; i < 5; i++) r(); const K = looped(r, side), rd = new SwingReader({ lefty: s % 2 > 0 }), w = Array.from({ length: 33 }, () => [0, 0, 0]), g = () => (r() + r() + r() - 1.5) * 1.15; let first = null; n++
    for (let t = -2.6; t < .2 && first === null; t += (.8 + r() * .4) / fps) { const lm = shoot(keyed(K, t), { dist: 2.3, shake: .004, rnd: r, lefty: s % 2 > 0, depth }); lm.forEach((q, i) => { w[i] = w[i].map((v, c) => v * .72 + g() * [.006, .006, .02][c]); q.x += w[i][0] * .36; q.y += w[i][1] * .36; q.z += w[i][2] * .36 }); const e = rd.feed(t + 10, lm, 4 / 3, t > -1.4 ? side : null); if (e && !e.wrong) first = t }
    if (first !== null) first < -.18 ? early++ : right++
  }
  assert.ok(early <= n * .02, `${early} of ${n} fired while preparing`); assert.ok(right >= n * .97, `only ${right} of ${n} swings seen`)
})
