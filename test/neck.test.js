import test from 'node:test'
import assert from 'node:assert/strict'
import { Neck, Glance, LIMIT } from '../src/neck.js'
import { facing } from '../src/follow.js'
import { pose, shoot } from './person.js'
const dt = 1 / 60, run = (f, sec = 4) => { const n = new Neck(), out = []; for (let t = 0; t < sec; t += dt) { const g = { yaw: 0, pitch: 0, roll: 0, ...f(t) }, c = n.chest(dt, g), r = n.look(dt, c.y.x, 0, 0, 0, 0, g); out.push({ t, g, chest: c.y.x, neck: r.neck.yaw, head: r.head.yaw, up: r.head.pitch }) } return out }
const when = (o, k, part) => o.find(x => Math.abs(x[k]) > part * Math.abs(o.at(-1)[k])).t
test('a look goes through the body in order: head, neck, chest, each by its own amount', () => {
  const o = run(t => ({ yaw: t > .2 ? .7 : 0 })), e = o.at(-1); assert.ok(e.head > .6 && e.neck > .25 && e.neck < e.head * .7 && e.chest > .05 && e.chest < e.neck * .6, JSON.stringify(e))
  const [h, n, c] = ['head', 'neck', 'chest'].map(k => when(o, k, .5)); assert.ok(h + .02 < n && n + .02 < c, [h, n, c].join())
})
test('no snap, no jolt, no overshoot, however fast you turn', () => {
  const o = run(t => ({ yaw: t % 1 > .5 ? 1.2 : -1.2, pitch: t % .7 > .35 ? .8 : -.8 })), v = o.slice(1).map((x, i) => (x.head - o[i].head) / dt); assert.ok(Math.max(...v.map(Math.abs)) < 8.6, 'speed ' + Math.max(...v.map(Math.abs))); assert.ok(Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i]))) < 2.6, 'jolt')
  const s = run(t => ({ yaw: t > .2 ? .7 : 0 })); assert.ok(Math.max(...s.map(x => x.head)) < s.at(-1).head + .02)
})
test('far round it stops where a neck stops', () => { for (const s of [1, -1]) { const e = run(() => ({ yaw: 3 * s, pitch: 2 * s })).at(-1); assert.ok(Math.abs(e.head - e.chest) <= 1.3 && Math.abs(e.neck - e.chest) <= LIMIT.neck && Math.abs(e.up) <= LIMIT.up + .01 && Math.abs(e.chest) <= LIMIT.chest + .01) } })
test('the camera sees which way your face points, either hand, and a tremble is not a look', () => {
  for (const lefty of [false, true]) for (const [k, a] of [['hy', 'yaw'], ['hp', 'pitch'], ['hr', 'roll']]) for (const v of [.4, -.4]) { const w = shoot({ ...pose('still', 0), [k]: v }, { dist: 2.3, shake: 0, lefty }).map(l => ({ x: (l.x - .5) * 2.77, y: (l.y - .5) * 2.08, z: l.z * 3.46, visibility: 1 })), at0 = facing(shoot({ ...pose('still', 0) }, { dist: 2.3, shake: 0, lefty }).map(l => ({ x: (l.x - .5) * 2.77, y: (l.y - .5) * 2.08, z: l.z * 3.46, visibility: 1 })), lefty), r = facing(w, lefty); assert.ok((r[a] - at0[a]) * Math.sign(v) > .22, `${lefty} ${k} ${v}: ${r[a] - at0[a]}`) }
  const g = new Glance(); let top = 0; for (let i = 0; i < 300; i++) { const o = g.to(dt, { yaw: .2 + .02 * Math.sin(i), pitch: -.1, roll: 0 }); if (i > 120) top = Math.max(top, Math.abs(o.yaw)) } assert.ok(top < .02, String(top))
})
