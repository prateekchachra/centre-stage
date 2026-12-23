import * as THREE from 'three'
// Grip at the origin, handle along +y, string face normal along z.
export function makeRacquet() {
  const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: '#c8102e', roughness: .28, clearcoat: 1, clearcoatRoughness: .12 })
  const dark = new THREE.MeshPhysicalMaterial({ color: '#111316', roughness: .3, clearcoat: 1, clearcoatRoughness: .15 })
  const A = .123, B = .165, cy = .46
  class Head extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 2; return o.set(Math.sin(a) * A, cy + Math.cos(a) * B, 0) } }
  const add = (geo, m) => { const k = new THREE.Mesh(geo, m); k.castShadow = true; g.add(k); return k }
  const head = add(new THREE.TubeGeometry(new Head(), 72, .0085, 10, true), paint); head.scale.z = 1.3
  const pv = (x, y) => new THREE.Vector3(x, y, 0)
  for (const s of [-1, 1]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([pv(.006 * s, .13), pv(.012 * s, .19), pv(.045 * s, .265), pv(.087 * s, .335)]), 18, .0085, 8), dark).scale.z = 1.3
  const grip = add(new THREE.CylinderGeometry(.0158, .0165, .21, 8), new THREE.MeshStandardMaterial({ color: '#efefec', roughness: .9 })); grip.position.y = .025
  add(new THREE.CylinderGeometry(.019, .019, .012, 8), dark).position.y = -.082
  // string bed: 16 mains, 19 crosses
  const n = 35, im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0009, .0009, 1, 4), new THREE.MeshStandardMaterial({ color: '#f1efe2', roughness: .4 }), n)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1); let i = 0
  for (let k = 0; k < 16; k++) { const x = (k - 7.5) * .0142, h = B * Math.sqrt(1 - (x / A) ** 2); im.setMatrixAt(i++, m.compose(pv(x, cy), q.identity(), new THREE.Vector3(1, h * 2, 1))) }
  for (let k = 0; k < 19; k++) { const y = (k - 9) * .0166, w = A * Math.sqrt(1 - (y / B) ** 2); im.setMatrixAt(i++, m.compose(pv(0, cy + y), q.setFromAxisAngle(z, Math.PI / 2), new THREE.Vector3(1, w * 2, 1))) }
  im.frustumCulled = false; g.add(im)
  g.userData.paint = c => paint.color.set(c)
  return g
}
