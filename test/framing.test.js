import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Framing } from '../src/framing.js'
import { SLAMS } from '../src/slams.js'
import { camMatch } from './live.js'
test('the ball stays in the picture, high ones and smashes too, and so does your player', () => {
  for (const aspect of [16 / 9, .5]) { const c = { ball: [0, 0], smash: [0, 0], me: [0, 0] }; let fast = 0
    for (let n = 0; n < 2; n++) { const F = new Framing(), cam = new THREE.PerspectiveCamera(47, aspect, .1, 900), cp = new THREE.Vector3(0, 3, 18), cl = new THREE.Vector3(0, .4, -3), v = new THREE.Vector3(), dt = 1 / 60; let was = null
      camMatch({ slam: SLAMS[n], seed: n + 1, minutes: 5, each: g => { const me = g.A[0], b = g.view, f = F.aim(dt, { me, ball: b, next: g.soon(.22), live: g.show && ['rally', 'toss'].includes(g.phase), aspect, back: SLAMS[n].hz - .4 }), k = 1 - Math.exp(-dt * (5 + 7 * f.quick))
        cp.lerp(v.copy(f.P), k); cl.lerp(v.copy(f.L), k); cam.position.copy(cp); cam.lookAt(cl); cam.fov += (f.fov - cam.fov) * k; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (was) fast = Math.max(fast, was.angleTo(cam.quaternion) * 60 * 57.3); was = cam.quaternion.clone()
        if (g.phase !== 'rally' || !g.show) return; const add = (key, x, y, z) => { v.set(x, y, z).project(cam); c[key][0]++; if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) c[key][1]++ }
        add('me', me.x, 1.7, me.z); const left = g.high?.go && g.last === 1 ? g.high.t - g.t - g.lead : 9; if (left > 0 && left < .6) add('smash', b.x, b.y, b.z); else if (b.z < cp.z - .5) add('ball', b.x, b.y, b.z) } }) }
    for (const k in c) assert.ok(c[k][1] / c[k][0] > .98, `${k} at ${aspect}: ${c[k]}`); assert.ok(fast < 110, `the camera whips round: ${fast}`) }
})
