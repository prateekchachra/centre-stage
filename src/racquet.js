import * as THREE from 'three'
// Grip at the origin, handle along +y, string face normal along z. Sizes in metres.
// Three made-up frames: a rounded all-rounder, a thick aerodynamic one, a slim square-cut classic.
export const FRAMES = {
  apex: { name: 'Apex', note: 'Rounded, all court', color: '#e9ebec', second: '#15181c', A: .1235, B: .166, wide: .0062, deep: .0115, sides: 14, open: .045, strings: '#1d1f22', mark: '#e8501f', grip: '#17191c', mains: 16, crosses: 19, bands: [[.06, .2], [.8, .94]] },
  viento: { name: 'Viento', note: 'Deep beam, spin', color: '#f0e02a', second: '#191b1f', A: .1245, B: .167, wide: .0064, deep: .0135, sides: 14, open: .05, strings: '#e9e6d6', mark: '#16181b', grip: '#f2f2ee', mains: 16, crosses: 19, bands: [[.3, .43], [.57, .7]] },
  forge: { name: 'Forge', note: 'Slim, classic', color: '#1a1b1f', second: '#b3161f', A: .1195, B: .162, wide: .0072, deep: .0108, sides: 4, open: .04, strings: '#efe9d2', mark: '#b3161f', grip: '#5a3a26', mains: 16, crosses: 19, bands: [[.2, .3], [.7, .8]] },
}
const CY = .46, pv = (x, y) => new THREE.Vector3(x, y, 0), built = {}
class Arc extends THREE.Curve { constructor(f, a, b) { super(); Object.assign(this, { f, a, b }) } getPoint(t, o = new THREE.Vector3()) { const a = (this.a + (this.b - this.a) * t) * Math.PI * 2; return o.set(Math.sin(a) * this.f.A, CY + Math.cos(a) * this.f.B, 0) } }
/** The mark sprayed on the strings: only the strings themselves take the ink. */
function stencil(id, f, xs, ys) {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'), n = c.width = c.height = 1024, k = n / .27, x = c.getContext('2d'), P = (a, b) => [n / 2 + a * k, n / 2 - b * k]
  x.fillStyle = f.mark; for (const q of xs) x.fillRect(P(q - .0011)[0] , 0, .0022 * k, n); for (const q of ys) x.fillRect(0, P(0, q + .0011)[1], n, .0022 * k)
  x.globalCompositeOperation = 'destination-in'; x.beginPath()
  const shape = { apex: [[[-.055, -.045], [0, .05], [.055, -.045], [.027, -.045], [0, .004], [-.027, -.045]]], viento: [[[-.06, .02], [.02, .055], [-.01, .012], [.06, .012], [-.02, -.055], [.008, -.008], [-.06, -.008]]], forge: [[[0, .06], [.045, 0], [0, -.06], [-.045, 0]], [[0, .034], [-.025, 0], [0, -.034], [.025, 0]]] }[id]
  for (const s of shape) { s.forEach((q, i) => i ? x.lineTo(...P(...q)) : x.moveTo(...P(...q))); x.closePath() } x.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
function parts(id) {
  if (built[id]) return built[id]
  const f = FRAMES[id], z = f.deep / f.wide, flat = g => { g.scale(1, 1, z); if (f.sides < 6) { g = g.toNonIndexed(); g.computeVertexNormals() } return g }
  const tube = (c, n, r, closed) => flat(new THREE.TubeGeometry(c, n, r, f.sides, closed)), a = .75 * Math.PI, ex = Math.sin(a) * f.A, ey = CY + Math.cos(a) * f.B
  const arm = s => new THREE.CatmullRomCurve3([pv(.0065 * s, .125), pv(.0115 * s, .185), pv(f.open * s, .262), pv(ex * s, ey)])
  const xs = Array.from({ length: f.mains }, (_, k) => (k - (f.mains - 1) / 2) * f.A * .115), ys = Array.from({ length: f.crosses }, (_, k) => (k - (f.crosses - 1) / 2) * f.B * .1)
  // the handle: eight-sided, wound with an overlapping grip
  const grip = new THREE.CylinderGeometry(.0158, .0166, .196, 8, 60), p = grip.attributes.position; for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getX(i), p.getZ(i)) / 6.2832, q = ((p.getY(i) / .024 + an) % 1 + 1) % 1, s = 1 + .045 * Math.min(1, q * 5) - .045 * q; if (Math.abs(p.getX(i)) + Math.abs(p.getZ(i)) > 1e-4) { p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s) } } grip.computeVertexNormals(); grip.translate(0, .0265, 0)
  const collar = new THREE.CylinderGeometry(.0142, .0166, .016, 16); collar.translate(0, .13, 0); const butt = new THREE.CylinderGeometry(.0175, .0195, .014, 8); butt.translate(0, -.075, 0)
  return built[id] = { f, xs, ys, hoop: tube(new Arc(f, 0, 1), 96, f.wide, true), bands: f.bands.map(([u, v]) => tube(new Arc(f, u, v), 30, f.wide * 1.035)), guard: tube(new Arc(f, -.13, .13), 30, f.wide * 1.09), arms: [-1, 1].map(s => tube(arm(s), 24, f.wide * 1.05)), grip, collar, butt, map: stencil(id, f, xs, ys) }
}
const STRING = new THREE.CylinderGeometry(.00075, .00075, 1, 5)
export function makeRacquet() {
  const g = new THREE.Group(), gloss = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: 1, clearcoatRoughness: .12 }), paint = gloss('#fff'), second = gloss('#111'), rubber = new THREE.MeshStandardMaterial({ color: '#101113', roughness: .7 }), wrap = new THREE.MeshStandardMaterial({ roughness: .92 }), gut = new THREE.MeshStandardMaterial({ roughness: .4 })
  let now = null
  g.userData.paint = (c, id = 'apex') => {
    if (!FRAMES[id]) id = 'apex'
    if (id !== now) {
      now = id; for (const o of [...g.children]) { g.remove(o); if (o.isInstancedMesh) o.dispose() }
      const P = parts(id), f = P.f, add = (geo, m) => { const k = new THREE.Mesh(geo, m); k.castShadow = true; g.add(k); return k }
      add(P.hoop, paint); P.bands.forEach(b => add(b, second)); add(P.guard, rubber); P.arms.forEach(b => add(b, id === 'viento' ? paint : second)); add(P.grip, wrap); add(P.collar, rubber); add(P.butt, second)
      second.color.set(f.second); wrap.color.set(f.grip); gut.color.set(f.strings)
      const im = new THREE.InstancedMesh(STRING, gut, f.mains + f.crosses), m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1); let i = 0
      for (const x of P.xs) im.setMatrixAt(i++, m.compose(pv(x, CY), q.identity(), new THREE.Vector3(1, f.B * Math.sqrt(Math.max(0, 1 - (x / f.A) ** 2)) * 2, 1)))
      for (const y of P.ys) im.setMatrixAt(i++, m.compose(pv(0, CY + y), q.setFromAxisAngle(z, Math.PI / 2), new THREE.Vector3(1, f.A * Math.sqrt(Math.max(0, 1 - (y / f.B) ** 2)) * 2, 1)))
      im.frustumCulled = false; g.add(im)
      if (P.map) for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.PlaneGeometry(.27, .27), new THREE.MeshStandardMaterial({ map: P.map, transparent: true, depthWrite: false, roughness: .6, side: THREE.DoubleSide })); k.position.set(0, CY, .0011 * s); g.add(k) }
    }
    paint.color.set(c)
  }
  return g
}
