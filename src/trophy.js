// The cup you lift at the end of a Slam, and the gold paper that comes down with it. Our own designs, one shape for each Slam.
import * as THREE from 'three'
const { sin, cos, PI, random, max } = Math
// silhouettes, [radius, height] in metres from the foot up
const SHAPE = {
  ao: { side: [[0, 0], [.085, 0], [.088, .018], [.05, .035], [.026, .06], [.024, .09], [.05, .115], [.105, .16], [.135, .22], [.142, .28], [.15, .3], [.142, .3], [.128, .22], [.09, .16], [0, .14]], metal: '#dfe3e8', ear: [.055, .22] },
  rg: { side: [[0, 0], [.09, 0], [.092, .02], [.062, .03], [.03, .055], [.03, .075], [.075, .1], [.12, .14], [.132, .2], [.118, .26], [.128, .295], [.12, .295], [.11, .25], [.1, .16], [0, .12]], metal: '#e6e4de', ear: [.06, .21] },
  wim: { side: [[0, 0], [.075, 0], [.078, .02], [.045, .035], [.024, .07], [.04, .1], [.085, .16], [.108, .24], [.1, .3], [.082, .325], [.09, .335], [.07, .355], [.03, .385], [.014, .4], [.022, .418], [.012, .435], [0, .44]], metal: '#e8b64c', ear: [.066, .25] },
  uso: { side: [[0, 0], [.08, 0], [.082, .022], [.04, .04], [.022, .075], [.03, .105], [.08, .15], [.115, .23], [.12, .33], [.128, .355], [.12, .355], [.11, .32], [.09, .2], [0, .13]], metal: '#dde2e9', ear: [.07, .26] },
}
export function makeTrophy(id) {
  const S = SHAPE[id] || SHAPE.ao, g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ color: S.metal, metalness: 1, roughness: .16, envMapIntensity: 1.7, clearcoat: .4, clearcoatRoughness: .1, side: THREE.DoubleSide })
  const curve = new THREE.SplineCurve(S.side.map(([r, y]) => new THREE.Vector2(max(0, r), y))), body = new THREE.Mesh(new THREE.LatheGeometry(curve.getPoints(90).map(p => new THREE.Vector2(max(0, p.x), p.y)), 72), mat); g.add(body)
  const [size, y] = S.ear, wide = S.side.reduce((m, p) => Math.abs(p[1] - y) < Math.abs(m[1] - y) ? p : m)[0]
  for (const s of [1, -1]) { // handles
    const pts = Array.from({ length: 13 }, (_, i) => { const a = -PI / 2 + PI * i / 12; return new THREE.Vector3(s * (wide - .012 + size * cos(a) * 1.05), y - .01 + size * 1.15 * sin(a), 0) })
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .0095, 12), mat))
  }
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(.1, .108, .05, 48), new THREE.MeshStandardMaterial({ color: '#17120e', roughness: .35 })); plinth.position.y = -.025; g.add(plinth)
  g.traverse(o => { if (o.isMesh) o.castShadow = true }); g.userData.grip = wide + size * .95; g.userData.gripY = y; return g
}
export class Confetti {
  constructor(n = 900) {
    this.q = Array.from({ length: n }, () => ({ x: (random() - .5) * 16, y: 3.4 + random() * 15, z: random() * 13 - .25, a: random() * 6.3, b: random() * 6.3, s: .7 + random() * .7, v: .9 + random() * .7 }))
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(.045, .075), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: .75, roughness: .32, envMapIntensity: 1.5 }), n); this.mesh.frustumCulled = false; const c = new THREE.Color(), C = ['#f0c14a', '#ffe9a8', '#f7f4ea', '#d8f24a']; for (let i = 0; i < n; i++) this.mesh.setColorAt(i, c.set(C[i % 4]))
    this.M = new THREE.Matrix4(); this.E = new THREE.Euler(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3()
  }
  step(dt, x, z) { this.q.forEach((p, i) => { if (p.y > .01) { p.y -= p.v * dt; p.a += dt * 3.1 * p.s; p.b += dt * 2.3; p.x += sin(p.a) * .35 * dt; p.z += cos(p.b) * .3 * dt } else { p.y = .008; p.a = PI / 2; } this.mesh.setMatrixAt(i, this.M.compose(this.P.set(x + p.x, p.y, z + p.z), this.Q.setFromEuler(this.E.set(p.a, p.y > .01 ? p.b : 0, p.y > .01 ? 0 : p.b)), this.S.setScalar(p.s))) }); this.mesh.instanceMatrix.needsUpdate = true }
  free() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose() }
}
